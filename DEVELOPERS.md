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
- On protected `main`, CI publishes the next patch after eligible Renovate
  automerges that touch only `.node-version`, `Dockerfile`, `package.json`, or
  `package-lock.json`. For other releases, run [CI](.github/workflows/ci.yml)
  manually on `main`. For a minor or major release, update both npm version files
  and add a matching [changelog](CHANGELOG.md) heading first.
- The Forbish Release Publisher App creates the tag through `release-tag`.
  GitHub Actions publishes the release and signs the GHCR image index with
  Cosign. The amd64 and arm64 images each include provenance and an SPDX SBOM.
- GitHub generates release notes from merged PRs, including dependency updates.
  Use `skip-changelog` to omit a PR.

### Docker Hub mirror

Set `DOCKERHUB_NAMESPACE` as a repository variable. Also set
`DOCKERHUB_USERNAME` if the login differs. Store `DOCKERHUB_TOKEN` in the
`docker-hub` environment.
The [mirror workflow](.github/workflows/docker-hub.yml) verifies the GHCR
signature, copies by digest, and signs the Docker Hub image. Full version tags
are immutable. To backfill, run the workflow on `main` with a published release
tag. Leave it blank for the latest release, which also updates the rolling tags.
