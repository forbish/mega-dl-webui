"""Decide whether a protected Mega push may use the existing Node release writer."""

import json
import os
from pathlib import Path
import re
import runpy
from time import sleep

from scripts.dependency_delta import dependency_delta, git, require


LIB = Path(__file__).resolve().parents[1] / ".github/scripts"
reader = runpy.run_path(str(LIB / "dependency-evidence.py"))
writer = runpy.run_path(str(LIB / "open-pages-pin-pr.py"))
REPO = "forbish/mega-dl-webui"
RELEASE_BOT = 368571447
FLOW = ".github/workflows/ci.yml"


def api(path):
    return writer["api"](f"repos/{REPO}/{path}")


def assess(source, previous, repo_id, repair_authors=()):
    parent = git("rev-parse", source + "^").strip()

    def delta(start, end):
        # The reader checks the landed PR separately, before the entire interval.
        return dependency_delta(start, end, interval=start == previous and end == source
                                and parent != previous)

    return reader["assess"](api=api, repo_id=repo_id, branch="main", source=source,
                            previous=previous, workflow=FLOW, job="build", delta=delta,
                            repair_authors=repair_authors)


def metadata(source, head, tag, latest):
    version = tag.removeprefix("v")
    contract = runpy.run_path(str(LIB / "release-changelog.py"))
    patch = runpy.run_path(str(LIB / "prepare-node-release-pr.py"))["patch_tag"]
    files = {}
    for path in ("package.json", "package-lock.json"):
        old = json.loads(git("show", f"{source}:{path}"))
        require("v" + old["version"] == latest)
        require(patch(old["version"], latest, contract["version_from_tag"]) == tag)
        old["version"] = version
        if path == "package-lock.json":
            old["packages"][""]["version"] = version
        files[path] = json.dumps(old, ensure_ascii=False, indent=2) + "\n"
        require(files[path] == git("show", f"{head}:{path}"))
    path = "CHANGELOG.md"
    before = git("show", f"{source}:{path}")
    files[path] = git("show", f"{head}:{path}")
    notes = contract["release_notes"](files[path], version)
    require(notes.startswith(f"- Include the reviewed dependency update at [{source[:7]}](https://github.com/{REPO}/commit/{source})."))
    require(contract["prepare"](before, tag, latest, REPO, notes) == files[path])
    return files


def decision(head, tag, repo_id, authors):
    # The push event can precede GitHub's merge association.
    for delay in (0, 2, 4, 8):
        if delay:
            sleep(delay)
        prs = api(f"commits/{head}/pulls?per_page=100")
        matches = [p for p in prs if p["merged_at"] and p["merge_commit_sha"] == head]
        require(len(prs) < 100 and len(matches) <= 1)
        if matches:
            break
    else:
        reason = f"Missing merged PR association for {head}. Reconcile the merge and rerun CI."
        if tag:
            raise ValueError(reason)
        return "blocked", reason
    pr, = matches
    bot = pr["user"]["id"] == RELEASE_BOT
    if tag and not bot:
        require(pr["user"]["id"] != reader["RENOVATE"] and not pr["head"]["ref"].startswith("pr-repair/"))
        return "manual", "Reviewed product release"
    if not bot and pr["user"]["id"] != reader["RENOVATE"] and not pr["head"]["ref"].startswith("pr-repair/"):
        return "ordinary", "No dependency release requested"
    latest = api("releases/latest")
    require(latest["immutable"] and re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", latest["tag_name"]))
    previous = git("rev-parse", latest["tag_name"] + "^{commit}").strip()
    if bot and latest["tag_name"] == tag and previous == head:
        return "published", "Already published at this exact revision"
    source = head
    if bot:
        require(tag and pr["head"]["ref"] == "release/" + tag)
        merged = api("commits/" + head)
        require(merged["author"]["id"] == RELEASE_BOT and merged["commit"]["verification"]["verified"]
                and len(merged["parents"]) == 1)
        source = git("rev-parse", head + "^").strip()
        tip = reader["same_project"](pr, repo_id, "main")
        require(pr["base"]["sha"] == source and api("commits/" + tip)["commit"]["tree"]["sha"]
                == git("rev-parse", head + "^{tree}").strip())
        files = metadata(source, head, tag, latest["tag_name"])
        writer["check_generated_commit"]("repos/" + REPO, tip, source, "mega-dl-webui-release[bot]", files)
        reader["verified_job"](api, repo_id, pr, FLOW, "build")
    result = assess(source, previous, repo_id, authors)
    if bot:
        require(result["verdict"] == "qualified")
        return "verified", "Requalified the generated release and its source"
    return result["verdict"], result["reason"]


if __name__ == "__main__":
    require(os.environ["GITHUB_REPOSITORY"] == REPO and os.environ["GITHUB_REF"] == "refs/heads/main")
    authors = json.loads(os.getenv("REPAIR_AUTHORS") or "[]")
    require(isinstance(authors, list) and all(type(i) is int and i > 0 for i in authors))
    verdict, reason = decision(os.environ["GITHUB_SHA"], os.environ["TAG"],
                               int(os.environ["GITHUB_REPOSITORY_ID"]), authors)
    prefix = "::warning::" if verdict == "blocked" else ""
    print(f"{prefix}Dependency release {verdict}: {reason}")
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print(f"Dependency release **{verdict}** - {reason}", file=summary)
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print("eligible=" + str(verdict == "qualified").lower(), file=output)
