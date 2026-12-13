# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Add a glass interface with light and dark backgrounds that follow the system theme.
- Resume partial downloads only when the ownership marker matches the MEGA source and the local file.
- Publish a tested patch release after eligible Renovate automerges on protected `main`.
- Move Renovate configuration to `.github/renovate.json5` and update the social preview.

See [GitHub Releases](https://github.com/forbish/mega-dl-webui/releases) for published patch release notes.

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

[unreleased]: https://github.com/forbish/mega-dl-webui/compare/v1.1.24...HEAD
[1.1.0]: https://github.com/forbish/mega-dl-webui/releases/tag/v1.1.0
[1.0.0]: https://github.com/forbish/mega-dl-webui/releases/tag/v1.0.0
