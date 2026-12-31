"""Read-only Mega adapter for dependency-evidence. Deliberately limited to pin changes."""

import json
import re
import subprocess


VERSION = r"[0-9]+\.[0-9]+\.[0-9]+"
DIGEST = r"sha256:[0-9a-f]{64}"
IMAGES = {
    "node": rf"FROM node:({VERSION}-trixie-slim@{DIGEST}) AS build",
    "distroless": rf"FROM gcr.io/distroless/nodejs24-debian13:(nonroot@{DIGEST})",
}
LINTER = rf"(    - (?:actionlint|hadolint|markdownlint|prettier|yamllint)@){VERSION}( # renovate: .+)"


def git(*args):
    return subprocess.check_output(["git", "--no-replace-objects", *args]).decode("utf-8")


def require(condition):
    if not condition:
        raise ValueError("Unsupported dependency change")


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs))
    return result


def npm_snapshot(revision):
    package, lock = [json.loads(git("show", f"{revision}:{path}"), object_pairs_hook=unique)
                     for path in ("package.json", "package-lock.json")]
    entries = lock["packages"]
    direct = package.pop("dependencies")
    require(lock["lockfileVersion"] == 3 and entries[""].pop("dependencies") == direct)
    for name, version in direct.items():
        require(entries["node_modules/" + name]["version"] == version)
    return (package, lock, set(direct))


def npm_delta(start, end):
    before, after = npm_snapshot(start), npm_snapshot(end)
    old, new = [snapshot[1]["packages"] for snapshot in (before, after)]
    require(old.keys() == new.keys())
    rows = []
    for path, entry in old.items():
        if entry == new[path]:
            continue
        require(re.fullmatch(r"node_modules/[\w.-]+", path))
        name = path.removeprefix("node_modules/")
        pins = []
        for item in (entry, new[path]):
            version, integrity = item.pop("version"), item.pop("integrity")
            require(re.fullmatch(VERSION, version) and re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", integrity))
            require(item.pop("resolved") == f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz")
            require(not item.get("dev") and not item.get("optional"))
            # Include integrity so a repair cannot substitute bytes at the same version.
            pins.append((version, integrity))
        require(pins[0][0] != pins[1][0] and pins[0][1] != pins[1][1])
        rows.append(["npm", name, *[f"{v}#{i}" for v, i in pins]])
    require(before == after and rows)
    return rows


def dependency_delta(start, end, *, interval=False):
    require(all(re.fullmatch("[0-9a-f]{40}", sha) for sha in (start, end)))
    diff = git("diff-tree", "-r", "--no-renames", "--no-commit-id", "--raw", "-z", start, end)
    fields = diff.split("\0")
    require(len(fields) > 1 and len(fields) % 2 == 1)
    paths = set()
    for info, path in zip(fields[::2], fields[1::2]):
        # Only the wider interval can include unrelated maintenance. Never ignore
        # project files mixed into the candidate PR or its original update.
        if interval and (path.startswith((".github/", ".trunk/", "test/", "scripts/", "docs/", "assets/"))
                         or path in ("DEVELOPERS.md", "README.md", ".node-version")):
            continue
        require(info.startswith(":100644 100644 ") and info.endswith(" M"))
        paths.add(path)
    rows = []
    if paths.intersection({"package.json", "package-lock.json"}):
        rows.extend(npm_delta(start, end))
        paths.difference_update({"package.json", "package-lock.json"})
    for path in sorted(paths):
        require(path in {".node-version", ".trunk/trunk.yaml", "Dockerfile"})
        old, new = [git("show", f"{sha}:{path}") for sha in (start, end)]
        if path == ".node-version":
            require(all(re.fullmatch(VERSION + r"\n?", text) for text in (old, new)))
            continue
        for a, b in zip(old.split("\n"), new.split("\n"), strict=True):
            if a == b:
                continue
            if path == ".trunk/trunk.yaml":
                left, right = re.fullmatch(LINTER, a), re.fullmatch(LINTER, b)
                require(left and right and left.groups() == right.groups())
                continue
            for name, pattern in IMAGES.items():
                left, right = re.fullmatch(pattern, a), re.fullmatch(pattern, b)
                if left and right:
                    rows.append(["docker", name, left[1], right[1]])
                    break
            else:
                raise ValueError("Unrecognized Dockerfile change")
    return rows
