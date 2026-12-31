# Developer guide

## Run locally

Clone the repository. Use Node.js 22 or newer (`.node-version` matches CI).

```bash
npm ci
npm test
DOWNLOAD_DIR=./downloads npm run dev
```

To build and run with Docker Compose, use
`docker compose -f compose.dev.yaml up -d --build`.

## GlassKitPreset

Serve only `public/vendor/glasskit-preset.css`. It includes GlassKit 1.52.1
and both MIT licences. Mega owns the tint, wallpaper and control layout.

To reproduce the file, build [GlassKitPreset at 16600a2](https://github.com/forbish/GlassKitPreset/tree/16600a219621a7df3ee74e3a8dab38ffaee1c229)
with LF checkouts and Node 24. Run `npm run build -- /path/to/GlassKit`
in the preset checkout and copy `dist/glasskit-preset.css` unchanged.
Its SHA-256 is `290dc4169f4e61f8144eca8496c5e3ebadce45aec16febc07f1cdfbedd4c014d`.

For rollback, revert the integration as a unit, including the theme script,
tests, queue markup, stylesheet and vendored file. No data migration is needed.

## Releases

- [Renovate](.github/renovate.json5) can auto-merge eligible minor, patch, and
  digest updates after required checks. Major upgrades and publishing workflow
  updates require review. Renovate rebases manual PRs on conflicts. When ready
  for review, tick the PR's rebase checkbox once or apply `keep-updated` to
  follow `main` until merge. Required checks must pass on the refreshed branch.
- Trunk minor and patch updates for Hadolint and Prettier can auto-merge after CI.
  Review other Trunk changes manually. For CLI upgrades, verify the Linux x86_64
  archive checksum and add it to the version list in the CI test job.
- Use SemVer and put the version bump and a numbered [changelog](CHANGELOG.md)
  entry in the same PR. Run `npm version VERSION --no-git-tag-version --ignore-scripts`
  to keep the npm metadata and lockfile in sync.
- The required `test` job checks the proposed version and changelog on every
  PR. A version bump and its new numbered changelog section must land together.
- With `RELEASE_AUTOMATION_ENABLED` on, a release-ready merge to protected
  `main` publishes automatically after `test`, `build` and `analyze` pass on
  that commit. The release gate reuses those results.
- Use [Release](.github/workflows/release.yml) with an explicit tag to recover
  a release or publish a prepared commit after turning the switch on.
- After installing the repository's Release PR Bot in the main-only
  `release-pr` environment, set `RELEASE_PR_AUTOMATION_ENABLED` to `true`
  to prepare and queue a version-and-changelog PR for eligible Renovate merges.
  Its merge follows the same gate as a human release PR.
- If publication fails after reserving the tag, rerun the original release
  workflow. The existing tag must still match the original tested commit.
- The dedicated Mega Publisher App creates the tag through `release-tag`.
  GitHub Actions publishes the release and signs the GHCR image index with
  Cosign. The amd64 and arm64 images each include provenance and an SPDX SBOM.
- Releases record the signed GHCR digest. The workflows verify registry tags
  against that digest before completing promotion.
- Update the vendored release gate via a reviewed library pin. Renovate skips
  the managed workflow so it remains an exact copy.
- The numbered changelog entry precedes GitHub-generated PR notes, including dependency updates.
  Use `skip-changelog` to omit a PR.

### Docker Hub mirror

Set `DOCKERHUB_NAMESPACE` as a repository variable. Also set
`DOCKERHUB_USERNAME` if the login differs. Store `DOCKERHUB_TOKEN` in the
`docker-hub` environment.
The [mirror workflow](.github/workflows/docker-hub.yml) verifies the GHCR
signature, copies by digest, and signs the Docker Hub image. Full version tags
are immutable. To backfill, run the workflow on `main` with a published release
tag. Leave it blank for the latest release, which also updates the rolling tags.
