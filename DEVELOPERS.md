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

## Releases

- [Renovate](.github/renovate.json5) can auto-merge eligible minor, patch, and
  digest updates after required checks. Major upgrades and publishing workflow
  updates require review.
- Use SemVer and put the version bump and a numbered [changelog](CHANGELOG.md)
  entry in the same PR. Run `npm version VERSION --no-git-tag-version --ignore-scripts`
  to keep the npm metadata and lockfile in sync.
- After the exact protected `main` commit passes `test`, `build` and `analyze`,
  an owner can enable `RELEASE_AUTOMATION_ENABLED` and dispatch
  [Release](.github/workflows/release.yml) with the approved tag. The release
  gate reads those existing results. For the pilot, Renovate merges accumulate
  for the next release until the release PR bot path is installed.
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
