# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.1]

- Include the reviewed dependency update at [0b1f666](https://github.com/forbish/mega-dl-webui/commit/0b1f666037bdba20ac24487042fa0564dd35fab6).




### 📦 Dependencies
* chore(deps): lock file maintenance by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/151
### Other Changes
* fix: forward the release PR bot environment key by @forbish in https://github.com/forbish/mega-dl-webui/pull/150

## [1.2.0]

- Add a glass interface with light and dark backgrounds that follow the system theme. Manual choices persist.
- Bundle the background images locally and use the same dark image across viewport sizes.
- Refresh the documentation and preview, move Renovate configuration to `.github/renovate.json5`, and include dependency PRs in generated release notes.

## [1.1.25] - 2026-12-13

- Resume partial downloads only when the ownership marker matches the MEGA source and the local file.
- Preserve downloads that complete while **Clear Finished** is running.
- Update the WebSocket dependency, Node.js build version, and distroless runtime image.
- Publish tested patches after eligible Renovate merges.

## [1.1.21] - 2026-12-08

- Verify existing files before skipping them, resume short transfers, and wait for a manual retry after an integrity failure.
- Bind the quick-start Compose port to localhost and smoke-test both container architectures.

See [GitHub Releases](https://github.com/forbish/mega-dl-webui/releases) for the remaining published patch releases.

## [1.1.0]

- Add pause and resume, retry all failed downloads, and a development demo.
- Make cancellation work during verification and resume complete partial downloads without downloading them again.
- Improve download list updates and remove stale WebSocket connections.
- Align the container build and runtime on Node.js 24 and Debian 13.
- Publish signed Docker images and GitHub releases after CI passes on the default branch.

## [1.0.0] - 2026-02-13

### Added

- Web UI for browsing and downloading shared MEGA links
- Folder tree with checkbox selection for individual files
- Resume support via `.part` files for interrupted downloads
- Skip already-downloaded files with integrity verification (MAC)
- Configurable concurrent download limit
- Real-time progress, speed, and ETA via WebSocket
- Light/dark theme with system preference auto-detection
- Distroless container image with read-only filesystem, no shell, dropped capabilities
- Multi-arch Docker builds (amd64/arm64) via GitHub Actions
- CI workflow with tests and Docker build validation
- CodeQL security analysis
- Trunk linting with Prettier, hadolint, actionlint, markdownlint, yamllint, osv-scanner, trufflehog

[unreleased]: https://github.com/forbish/mega-dl-webui/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/forbish/mega-dl-webui/compare/v1.1.25...v1.2.0
[1.1.25]: https://github.com/forbish/mega-dl-webui/compare/v1.1.24...v1.1.25
[1.1.21]: https://github.com/forbish/mega-dl-webui/compare/v1.1.20...v1.1.21
[1.1.0]: https://github.com/forbish/mega-dl-webui/releases/tag/v1.1.0
[1.0.0]: https://github.com/forbish/mega-dl-webui/releases/tag/v1.0.0

[Unreleased]: https://github.com/forbish/mega-dl-webui/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/forbish/mega-dl-webui/compare/v1.2.0...v1.2.1
