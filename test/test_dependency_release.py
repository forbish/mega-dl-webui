"""Exercise the project policy against historical Git objects and controlled PR evidence."""

from pathlib import Path
import unittest
from unittest.mock import patch

from scripts import dependency_release as release
from scripts.dependency_delta import git, dependency_delta


def ref(revision):
    return git("rev-parse", revision).strip()


class ReleasePolicy(unittest.TestCase):
    def test_only_interval_may_include_unrelated_maintenance(self):
        base, source = ref("v1.2.4"), ref("88f6f11")
        with self.assertRaises(ValueError):
            dependency_delta(base, source)
        self.assertEqual(dependency_delta(base, source, interval=True),
                         dependency_delta(ref("88f6f11^"), source))
        with self.assertRaises(ValueError):
            dependency_delta(ref("7102440"), ref("dafa788"), interval=True)

    def test_generated_metadata_and_previous_version(self):
        source, head = ref("88f6f11"), ref("7102440")
        files = release.metadata(source, head, "v1.2.5", "v1.2.4")
        self.assertEqual(set(files), {"CHANGELOG.md", "package.json", "package-lock.json"})
        for tag, latest in [("v1.2.5", "v1.2.3"), ("v1.2.6", "v1.2.4")]:
            with self.assertRaises(ValueError):
                release.metadata(source, head, tag, latest)

    def test_decision_ignores_merger_and_requires_unique_association(self):
        head = ref("88f6f11")
        pr = dict(merged_at="merged", merge_commit_sha=head, user=dict(id=29139614),
                  head=dict(ref="renovate/ws"), merged_by=dict(id=123))
        response = {f"commits/{head}/pulls?per_page=100": [pr],
                    "releases/latest": dict(tag_name="v1.2.4", immutable=True)}
        with patch.object(release, "api", response.__getitem__), patch.object(release, "assess") as assess:
            assess.return_value = dict(verdict="qualified", reason="passed")
            self.assertEqual(release.decision(head, "", 1, [])[0], "qualified")
            assess.assert_called_once_with(head, ref("v1.2.4"), 1, [])
            pr["user"]["id"] = 123
            self.assertEqual(release.decision(head, "", 1, [])[0], "ordinary")
            pr["head"]["ref"] = "pr-repair/12"
            assess.return_value = dict(verdict="blocked", reason="unknown author")
            self.assertEqual(release.decision(head, "", 1, [])[0], "blocked")
            response[f"commits/{head}/pulls?per_page=100"].append(pr)
            with self.assertRaises(ValueError):
                release.decision(head, "", 1, [])

    @patch("scripts.dependency_release.sleep")
    @patch("scripts.dependency_release.api")
    def test_delayed_merge_association(self, api, sleep):
        head = "a" * 40
        pr = dict(merged_at="merged", merge_commit_sha=head, user=dict(id=29139614),
                  head=dict(ref="renovate/ws"))
        api.side_effect = [[], [pr], dict(tag_name="v1.2.4", immutable=True)]
        with patch.object(release, "assess", return_value=dict(verdict="qualified", reason="ok")):
            self.assertEqual(release.decision(head, "", 1, [])[0], "qualified")
        sleep.assert_called_once_with(2)

    @patch("scripts.dependency_release.sleep")
    @patch("scripts.dependency_release.api", return_value=[])
    def test_missing_association_holds_both_paths(self, api, sleep):
        head = "a" * 40
        self.assertEqual(release.decision(head, "", 1, [])[0], "blocked")
        self.assertEqual(api.call_count, 4)
        self.assertEqual(sleep.call_count, 3)
        with self.assertRaisesRegex(ValueError, "association"):
            release.decision(head, "v1.2.8", 1, [])

    def test_automation_requires_qualified_source(self):
        workflow = Path(".github/workflows/ci.yml").read_text()
        self.assertIn("needs.assessment.outputs.prepare_patch == 'true'", workflow)
        self.assertIn("needs: [test, container, build, assessment]", workflow)
        self.assertEqual(workflow.count("uses: ./.github/workflows/prepare-node-release-pr.yml"), 1)
