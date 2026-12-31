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

Download [@forbish/glasskit-preset 1.0.0](https://github.com/forbish/GlassKitPreset/releases/download/v1.0.0/forbish-glasskit-preset-1.0.0.tgz).
Verify the archive SHA-256 is `f0d75f4054c8907832068f06e0ef7beaef5a4cce9666cbe94bf3dd4936d093b3`
before extracting `package/dist/glasskit-preset.css` unchanged into `public/vendor/`.
Run `node --test test/theme.test.js` to verify the stylesheet checksum and load order.

To roll back this update, revert the vendored CSS, local tint rules, test checksum and these
instructions together. No data migration is needed.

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
- With `RELEASE_PR_AUTOMATION_ENABLED` on, the existing Node writer prepares
  a patch PR for a verified shipping pin change. The original Renovate PR can
  be repaired before merge. Replacement branches named `pr-repair/<number>`
  require an explicitly approved numeric author ID in the JSON array
  `DEPENDENCY_REPAIR_AUTHORS` (default empty) and the same original pin changes.
  Neither the merger nor a label proves authorship.
- Check the CI assessment summary for held changes. Unreleased product changes,
  unsupported lockfile changes and incomplete evidence need review. Prepare a
  normal release PR for mixed changes. Generated releases recheck the source
  and signed metadata on main before publication.
- If publication fails after reserving the tag, rerun the original release
  workflow. The existing tag must still match the original tested commit.
- The dedicated Mega Publisher App creates the tag through `release-tag`.
  GitHub Actions publishes the release and signs the GHCR image index with
  Cosign. The amd64 and arm64 images each include provenance and an SPDX SBOM.
- For a release, each native runner loads and smoke-tests its OCI export.
  CI passes the artifact ID, archive hash and tested config ID to the publisher
  as job outputs. The publisher assembles those same images without rebuilding.
  PRs that change this path rehearse a push and anonymous pull on loopback. Exports expire
  after seven days. Rerun all jobs to refresh expired or mixed attempts.
  A manual release requalifies both platforms if publication is incomplete.
- The publisher passes the verified GHCR index digest to the mirror. It must
  match the release notes and the version tag. Both registries must serve the
  same image anonymously before rolling tags move. Recovery of a published release
  requires the original image. Standalone backfills of older releases without
  a recorded digest still require a valid GHCR signature.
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
