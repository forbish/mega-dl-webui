import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from copy import deepcopy

from scripts.native_images import assemble, digest, encode, verify_index


class NativeImages(unittest.TestCase):
    def setUp(self):
        self.ci = dict(repository="forbish/mega-dl-webui", source="a" * 40, run=100, attempt=2)
        self.blobs = {}
        self.receipts = []
        self.index = dict(schemaVersion=2, mediaType="application/vnd.oci.image.index.v1+json", manifests=[])
        for arch in ("amd64", "arm64"):
            platform = dict(os="linux", architecture=arch)
            config = self.store(dict(**platform, config={"Labels": {
                "org.opencontainers.image.revision": self.ci["source"]}}), "config")
            image = self.store(dict(config=config), platform=platform)
            proof = self.store(dict(layers=[{"annotations": {"in-toto.io/predicate-type": url}}
                                            for url in ("https://spdx.dev/Document",
                                                        "https://slsa.dev/provenance/v1")], arch=arch),
                               platform=dict(os="unknown", architecture="unknown"),
                               annotations={"vnd.docker.reference.type": "attestation-manifest",
                                            "vnd.docker.reference.digest": image["digest"]})
            self.receipts.append(dict(**self.ci, arch=arch, smoke="success", tested_config=config["digest"],
                                      image=image, attestation=proof))
            self.index["manifests"].extend(deepcopy([image, proof]))

    def store(self, obj, kind="manifest", **fields):
        raw = json.dumps(obj).encode()
        self.blobs[digest(raw)] = raw
        return dict(mediaType=f"application/vnd.oci.image.{kind}.v1+json", digest=digest(raw),
                    size=len(raw), **fields)

    def test_transfer_binds_original_archives(self):
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder)
            for i, receipt in enumerate(self.receipts):
                archive = base / (receipt["arch"] + ".tar")
                index = dict(self.index, manifests=self.index["manifests"][2*i:2*i+2])
                entries = {"index.json": encode(index)}
                entries.update({"blobs/sha256/" + key[7:]: data for key, data in self.blobs.items()})
                with tarfile.open(archive, "w") as tar:
                    for name, data in entries.items():
                        entry = tarfile.TarInfo(name)
                        entry.size = len(data)
                        tar.addfile(entry, io.BytesIO(data))
                receipt.update(id=i+1, archive=digest(archive.read_bytes()))
            result = assemble(base, base / "layout", self.receipts, **self.ci)
            self.assertEqual(result["platforms"], self.check()["platforms"])
            archive.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Wrong image archive"):
                assemble(base, base / "layout", self.receipts, **self.ci)

    def check(self, published=None):
        return verify_index(json.dumps(self.index).encode(), self.blobs, self.receipts,
                            **self.ci, published=published)

    def test_recovery_binds_original_attempt_and_exact_bytes(self):
        result = self.check()
        self.assertEqual(result["platforms"], {r["arch"]: r["image"]["digest"] for r in self.receipts})
        self.assertEqual(self.check(result["digest"]), result)
        self.index["manifests"].reverse()
        with self.assertRaises(ValueError):
            self.check(result["digest"])

    def test_wrong_or_unsuccessful_receipt(self):
        original = self.receipts[1]
        published = self.check()["digest"]
        for key, value in dict(run=99, attempt=1, source="b" * 40, repository="other/app",
                               arch="amd64", smoke="skipped", tested_config="other").items():
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.receipts[1] = {**original, key: value}
                self.check(published)

    def test_substitution_or_missing_platform(self):
        entries = self.index["manifests"]
        for i in range(4):
            with self.subTest(i=i), self.assertRaises(ValueError):
                entries[i]["size"] += 1
                self.check()
            entries[i]["size"] -= 1
        entries.pop()
        with self.assertRaises(ValueError):
            self.check()

    def test_corrupt_blob(self):
        self.blobs[self.receipts[0]["tested_config"]] = b"{}"
        with self.assertRaises(ValueError):
            self.check()

    def test_missing_provenance_or_sbom(self):
        proof = self.receipts[0]["attestation"]
        layers = json.loads(self.blobs[proof["digest"]])["layers"]
        for layer in layers:
            replacement = self.store(dict(layers=[layer]), platform=proof["platform"],
                                     annotations=proof["annotations"])
            self.index["manifests"][1] = self.receipts[0]["attestation"] = replacement
            with self.assertRaises(ValueError):
                self.check()
