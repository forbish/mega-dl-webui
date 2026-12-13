"""Prepare a patch release PR using the npm release metadata profile."""

import argparse
import json
import re
import runpy
import subprocess
from pathlib import Path


def patch_tag(version, latest, parse):
    current = tuple(map(int, parse(f"v{version}").split(".")))
    published = tuple(map(int, parse(latest).split(".")))
    if current > published:
        raise ValueError("the checkout already declares an unpublished version")
    major, minor, patch = published
    return f"v{major}.{minor}.{patch + 1}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--branch", required=True)
    parser.add_argument("--base", required=True)
    parser.add_argument("--app-slug", required=True)
    parser.add_argument("--automerge", action="store_true")
    args = parser.parse_args()
    here = Path(__file__).parent
    contract = runpy.run_path(str(here / "release-changelog.py"))
    writer = runpy.run_path(str(here / "open-pages-pin-pr.py"))
    api = writer["api"]
    try:
        if (
            not contract["REPOSITORY"].fullmatch(args.repo)
            or not re.fullmatch("[0-9a-f]{40}", args.base)
            or not re.fullmatch("[a-z0-9-]+", args.app_slug)
        ):
            raise ValueError("expected repository, exact commit SHA, and PR Bot slug")
        subprocess.run(["git", "check-ref-format", "--branch", args.branch], check=True, stdout=subprocess.DEVNULL)
        if subprocess.check_output(["git", "rev-parse", "HEAD"], encoding="utf-8").strip() != args.base:
            raise ValueError("checkout does not match the verified dependency merge")
        changelog = Path("CHANGELOG.md")
        before = changelog.read_text(encoding="utf-8")
        package = Path("package.json")
        root_version = json.loads(package.read_text(encoding="utf-8"))["version"]
        repo = f"repos/{args.repo}"
        latest = api(f"{repo}/releases/latest")["tag_name"]
        tag = patch_tag(root_version, latest, contract["version_from_tag"])
        if subprocess.check_output(["git", "tag", "--list", tag], encoding="utf-8").strip():
            raise ValueError(f"{tag} already exists; complete that release before preparing another")
        notes = api(f"{repo}/releases/generate-notes", {
            "tag_name": tag,
            "target_commitish": args.base,
            "previous_tag_name": latest,
            "configuration_file_path": ".github/release.yml",
        })["body"]
        revision = f"https://github.com/{args.repo}/commit/{args.base}"
        notes = f"- Include the reviewed dependency update at [{args.base[:7]}]({revision}).\n\n{notes}"
        prepared = contract["prepare"](before, tag, latest, args.repo, notes)
        version = contract["version_from_tag"](tag)
        subprocess.run(["npm", "version", version, "--no-git-tag-version", "--ignore-scripts"], check=True)
        runpy.run_path(str(here / "release-gate.py"))["check_node_version"](version)
        files = {
            "CHANGELOG.md": prepared,
            "package.json": package.read_text(encoding="utf-8"),
            "package-lock.json": Path("package-lock.json").read_text(encoding="utf-8"),
        }
        if api(f"{repo}/releases/latest")["tag_name"] != latest:
            raise ValueError("another release finished while this PR was being prepared")
        writer["open_generated_pr"](
            args.repo, args.branch, args.base, args.app_slug, f"release/{tag}",
            f"Prepare {tag} for reviewed dependency updates",
            f"Update the npm version and changelog after the reviewed dependency update at {revision}.",
            files, args.automerge,
        )
    except (KeyError, ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"prepare Node release: {error}\n")


if __name__ == "__main__":
    main()
