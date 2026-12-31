"""Bind an OCI index to native smoke job outputs, independently of the downloaded files."""

import hashlib
import json
import re
import os
from pathlib import Path
import sys
import tarfile


def digest(raw):
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def verify_index(raw, blobs, receipts, *, repository, source, run, attempt, published=None):
    """Check raw index bytes against the original successful CI attempt, even on recovery.

    The caller authenticates the run and receipts outside the image artifacts, verifies
    the original signed digest for recovery and retains the SPDX and provenance checks.
    """
    require(repository == "forbish/mega-dl-webui" and re.fullmatch("[a-f0-9]{40}", source)
            and all(type(n) is int and n > 0 for n in (run, attempt)), "Invalid CI identity")
    index_digest = digest(raw)
    if published is not None:
        require(published == index_digest, "Published index changed")

    def read(descriptor):
        data = blobs[descriptor["digest"]]
        require(digest(data) == descriptor["digest"] and len(data) == descriptor["size"],
                "Descriptor differs from blob")
        return json.loads(data)

    index = json.loads(raw)
    require(index["schemaVersion"] == 2 and index["mediaType"] == "application/vnd.oci.image.index.v1+json",
            "Expected OCI index")
    require(len(receipts) == 2 and len(index["manifests"]) == 4, "Incomplete or extra manifests")
    remaining = list(index["manifests"])
    platforms = {}
    for receipt in receipts:
        arch = receipt["arch"]
        require(arch in ("amd64", "arm64") and arch not in platforms, "Unexpected platform")
        require(receipt["repository"] == repository and receipt["source"] == source
                and type(receipt["run"]) is type(receipt["attempt"]) is int
                and receipt["run"] == run and receipt["attempt"] == attempt
                and receipt["smoke"] == "success", "Wrong smoke evidence")
        image, proof = receipt["image"], receipt["attestation"]
        for descriptor in (image, proof):
            require(descriptor["mediaType"] == "application/vnd.oci.image.manifest.v1+json"
                    and descriptor in remaining, "Manifest changed")
            remaining.remove(descriptor)
        require(image["platform"] == {"os": "linux", "architecture": arch}, "Wrong platform")
        manifest = read(image)
        require(manifest["config"]["digest"] == receipt["tested_config"], "Untested image")
        config = read(manifest["config"])
        require(config["architecture"] == arch and config["os"] == "linux"
                and config["config"]["Labels"]["org.opencontainers.image.revision"] == source,
                "Image source or architecture mismatch")
        annotations = proof["annotations"]
        require(annotations["vnd.docker.reference.type"] == "attestation-manifest"
                and annotations["vnd.docker.reference.digest"] == image["digest"]
                and proof["platform"] == {"os": "unknown", "architecture": "unknown"},
                "Wrong attestation subject")
        predicates = {layer["annotations"]["in-toto.io/predicate-type"] for layer in read(proof)["layers"]}
        require("https://spdx.dev/Document" in predicates and
                predicates.intersection({"https://slsa.dev/provenance/v0.2", "https://slsa.dev/provenance/v1"}),
                "Missing SPDX or provenance")
        platforms[arch] = image["digest"]
    return {"digest": index_digest, "platforms": platforms}


INDEX = "application/vnd.oci.image.index.v1+json"


def encode(value):
    return json.dumps(value, separators=(",", ":")).encode()


def blob(root, key):
    require(re.fullmatch("sha256:[0-9a-f]{64}", key), "Invalid blob digest")
    return root / "blobs" / "sha256" / key[7:]


def layout(root, descriptor):
    (root / "oci-layout").write_text('{"imageLayoutVersion":"1.0.0"}')
    (root / "index.json").write_bytes(encode(dict(schemaVersion=2, manifests=[descriptor])))


def unpack(archive, root):
    """Only materialize content-addressed blobs. Never extract archive paths."""
    (root / "blobs" / "sha256").mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:") as tar:
        for entry in tar:
            if entry.isfile() and re.fullmatch("blobs/sha256/[0-9a-f]{64}", entry.name):
                data = tar.extractfile(entry).read()
                require(digest(data)[7:] == entry.name.split("/")[-1], "Corrupt OCI blob")
                blob(root, digest(data)).write_bytes(data)
        index = json.load(tar.extractfile("index.json"))
    if len(index["manifests"]) == 1 and index["manifests"][0]["mediaType"] == INDEX:
        index = json.loads(blob(root, index["manifests"][0]["digest"]).read_bytes())
    require(len(index["manifests"]) == 2, "Expected a native image and its proof")
    image, = [m for m in index["manifests"] if m["platform"]["os"] == "linux"]
    proof, = [m for m in index["manifests"] if m != image]
    return image, proof


def assemble(directory, root, receipts, **ci):
    manifests = []
    blobs = {}
    for arch, receipt in zip(("amd64", "arm64"), receipts, strict=True):
        require(receipt["arch"] == arch and type(receipt["id"]) is int and receipt["id"] > 0,
                "Invalid artifact receipt")
        archive = directory / (arch + ".tar")
        require(digest(archive.read_bytes()) == receipt["archive"], "Wrong image archive")
        image, proof = unpack(archive, root)
        receipt.update(image=image, attestation=proof)
        manifests.extend([image, proof])
        for entry in (image, proof):
            key = entry["digest"]
            blobs[key] = blob(root, key).read_bytes()
        config = json.loads(blobs[image["digest"]])["config"]["digest"]
        blobs[config] = blob(root, config).read_bytes()
    raw = encode(dict(schemaVersion=2, mediaType=INDEX, manifests=manifests))
    result = verify_index(raw, blobs, receipts, **ci)
    blob(root, result["digest"]).write_bytes(raw)
    layout(root, dict(mediaType=INDEX, digest=result["digest"], size=len(raw)))
    return result


if __name__ == "__main__":
    root = Path(os.environ["RUNNER_TEMP"]) / "native"
    identity = dict(repository=os.environ["GITHUB_REPOSITORY"], source=os.environ["GITHUB_SHA"],
                    run=int(os.environ["GITHUB_RUN_ID"]), attempt=int(os.environ["GITHUB_RUN_ATTEMPT"]))
    if sys.argv[1] == "load":
        image, _ = unpack(sys.argv[2], root)
        layout(root, image)
        print(json.loads(blob(root, image["digest"]).read_bytes())["config"]["digest"])
    elif sys.argv[1] == "assemble":
        receipts = [json.loads(os.environ[key]) for key in ("AMD64", "ARM64")]
        # Rerunning failed jobs can reuse both successful producers from the original attempt.
        original = receipts[0]["attempt"]
        require(0 < original <= identity["attempt"], "Invalid original attempt")
        identity["attempt"] = original
        result = assemble(Path(sys.argv[2]), root, receipts, **identity)
        print("Verified platforms:", result["platforms"], file=sys.stderr)
        print(result["digest"])
    else:
        sys.exit("Expected load or assemble")
