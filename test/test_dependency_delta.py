import unittest
from unittest.mock import patch

from scripts.dependency_delta import dependency_delta, git


def revisions(commit):
    return git("rev-parse", commit + "^", commit).splitlines()


class Delta(unittest.TestCase):
    def test_real_shipping_pins(self):
        for ref, package in [("88f6f11", "ws"), ("0b1f666", "qs"),
                             ("455d166", "node"), ("548807a", "distroless")]:
            with self.subTest(ref=ref):
                row, = dependency_delta(*revisions(ref))
                self.assertEqual(row[1], package)
                self.assertNotEqual(row[2], row[3])

    def test_real_tooling_and_unsupported_changes(self):
        for ref in ("c43a3c8", "dafa788"):
            self.assertEqual(dependency_delta(*revisions(ref)), [])
        for ref in ("b39522e", "76e398b", "7102440"):
            with self.assertRaises(ValueError):
                dependency_delta(*revisions(ref))
        with self.assertRaises(ValueError):
            dependency_delta(*git("rev-parse", "7102440", "dafa788").splitlines())

    def test_named_files_are_not_sufficient(self):
        for ref, old, new in [("88f6f11", "node server/index.js", "node other.js"),
                              ("0b1f666", "registry.npmjs.org", "other.invalid"),
                              ("455d166", "USER 65532", "USER 0"),
                              ("dafa788", "git-diff-check", "other")]:
            start, end = revisions(ref)

            def altered(*args):
                text = git(*args)
                return text.replace(old, new) if args[-1].startswith(end + ":") else text

            with self.subTest(ref=ref), patch("scripts.dependency_delta.git", altered), self.assertRaises(ValueError):
                dependency_delta(start, end)
