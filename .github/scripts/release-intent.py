"""Decide whether the exact checkout contains a release-ready Node change."""

import argparse
import json
import re
import runpy
import subprocess
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args], encoding="utf-8")


def previous_changelog(base):
    if not git("ls-tree", base, "--", "CHANGELOG.md"):
        return ""
    return git("show", f"{base}:CHANGELOG.md")


def release_tag(previous, current, old_changelog, changelog, tags, contract):
    parse = contract["version_from_tag"]

    def stable(value):
        return tuple(map(int, parse(f"v{value}").split(".")))

    def latest_entry(text):
        return next((heading[1] for heading in contract["sections"](text) if heading[1] != "Unreleased"), None)

    old_entry = latest_entry(old_changelog)
    entry = latest_entry(changelog)
    if old_changelog and not changelog:
        raise ValueError("the existing changelog must remain present")
    if previous == current and old_entry == entry:
        return None
    if old_entry == entry or entry != current:
        raise ValueError("a release requires the version and a new matching numbered changelog entry together")
    existing = [stable(tag[1:]) for tag in tags if contract["STABLE_TAG"].fullmatch(tag) and tag.startswith("v")]
    if stable(current) < stable(previous) or (current == previous and (existing or old_entry)):
        raise ValueError("the release version must advance")
    if existing and stable(current) <= max(existing):
        raise ValueError("the release version must be newer than existing tags on the base")
    if old_entry is not None and stable(current) <= stable(old_entry):
        raise ValueError("the release version must be newer than the previous changelog entry")
    contract["check"](changelog, current)
    return f"v{current}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True)
    parser.add_argument("--profile", choices=("node",), required=True)
    parser.add_argument("--github-output", type=Path)
    args = parser.parse_args()
    neighboring = Path(__file__).parent
    contract = runpy.run_path(str(neighboring / "release-changelog.py"))
    node = runpy.run_path(str(neighboring / "release-gate.py"))["check_node_version"]
    try:
        if not re.fullmatch("[0-9a-f]{40}", args.base):
            raise ValueError("expected the full base commit SHA")
        subprocess.run(["git", "merge-base", "--is-ancestor", args.base, "HEAD"], check=True)
        before = json.loads(git("show", f"{args.base}:package.json"))["version"]
        after = json.loads(Path("package.json").read_text(encoding="utf-8"))["version"]
        contract["version_from_tag"](f"v{after}")
        node(after)
        path = Path("CHANGELOG.md")
        changelog = path.read_text(encoding="utf-8") if path.is_file() else ""
        tags = git("tag", "--merged", args.base, "--list", "v*").splitlines()
        tag = release_tag(before, after, previous_changelog(args.base), changelog, tags, contract)
        if tag and args.github_output:
            with args.github_output.open("a", encoding="utf-8") as output:
                print(f"tag={tag}", file=output)
        print(f"Release-ready: {tag}" if tag else "No new release declared.")
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"release intent: {error}\n")


if __name__ == "__main__":
    main()
