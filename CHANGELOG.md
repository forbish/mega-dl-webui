# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.10]

- Refresh the header, download controls and wallpapers with GlassKitPreset 2. The footer now links to the repository and shows the app version.
- Use the new versioned stylesheet URL in any restrictive proxy policy. Panels and controls remain usable when the CDN is unavailable.

## [1.2.9]

- Load GlassKitPreset from jsDelivr with integrity verification. Panels use solid colours if the stylesheet is blocked or unavailable.
- Fix automatic Docker Hub mirroring after a successful GHCR publication when the release reuses tested images.

## [1.2.8]

- Refresh the download controls with crimson primary buttons, a green verification switch and blue progress bars.
- Soften the glass effect on download cards and show the app version in the footer.

## [1.2.7]

- Refresh the light and dark themes with GlassKitPreset. Panels use less blur on small screens and stay opaque when Reduce Transparency or forced colours are active. [#211](https://github.com/forbish/mega-dl-webui/pull/211)

## [1.2.6]

- Use the crimson download tray in the header and browser tab. Restore the README banner and refresh the screenshot. [#207](https://github.com/forbish/mega-dl-webui/pull/207)
- Fix background blur in Safari versions that require the WebKit prefix. Panels stay opaque when Reduce Transparency is enabled. [#202](https://github.com/forbish/mega-dl-webui/pull/202)

## [1.2.5]

- Include the reviewed dependency update at [88f6f11](https://github.com/forbish/mega-dl-webui/commit/88f6f116fddee63675581bfc99efac5a5209743e).




### 📦 Dependencies
* chore(deps): update compatible trunk linters by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/179
* chore(deps): update actions/create-github-app-token action to v3.5.0 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/169
* chore(deps): update dependency forbish/contractor to v1.0.9 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/180
* chore(deps): update dependency forbish/contractor to v1.0.10 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/181
* chore(deps): update dependency forbish/contractor to v1.0.11 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/184
* chore(deps): update trunk tooling by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/159
* chore(deps): update dependency forbish/contractor to v1.0.12 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/185
* fix(deps): update dependency ws to v8.23.4 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/186
### Other Changes
* Keep the Contractor workflow exclusion last and sorted by @forbish in https://github.com/forbish/mega-dl-webui/pull/177
* Exercise Trunk updates in required CI before compatible automerge by @forbish in https://github.com/forbish/mega-dl-webui/pull/178
* Skip Docker build record uploads for CI smoke images by @forbish in https://github.com/forbish/mega-dl-webui/pull/182
* Defer routine Renovate rebases until manual review by @forbish in https://github.com/forbish/mega-dl-webui/pull/183
* Refresh release checks and changelog validation from library 44c125812923 by @forbish-contractor-sync[bot] in https://github.com/forbish/mega-dl-webui/pull/168

## [1.2.4]

- Include the reviewed dependency update at [4e09fef](https://github.com/forbish/mega-dl-webui/commit/4e09feff1d48c1b0e03bd55d19d318b7e2e80696).




### 📦 Dependencies
* chore(deps): update dependency forbish/contractor to v1.0.8 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/173
* fix(deps): update dependency ws to v8.23.3 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/175

## [1.2.3]

- Include the reviewed dependency update at [455d166](https://github.com/forbish/mega-dl-webui/commit/455d16688005f80ec4605a9a188d639280d19323).




### 📦 Dependencies
* chore(deps): update node.js to fc3d17e by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/172

## [1.2.2]

- Include the reviewed dependency update at [57305c9](https://github.com/forbish/mega-dl-webui/commit/57305c960961f1d3696f266923528b26f57819b6).




### 📦 Dependencies
* chore(deps): update github/codeql-action action to v4.39.7 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/154
* chore(deps): update forbish/contractor action to v1.0.4 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/157
* chore(deps): update dependency forbish/contractor to v1.0.5 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/165
* chore(deps): update dependency forbish/contractor to v1.0.6 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/166
* chore(deps): update dependency forbish/contractor to v1.0.7 by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/167
* chore(deps): update node.js to 696012c by @renovate[bot] in https://github.com/forbish/mega-dl-webui/pull/170
### Other Changes
* Wait for Docker Hub to expose new Cosign signatures by @forbish in https://github.com/forbish/mega-dl-webui/pull/153
* Migrate the vendor manifest to Contractor by @forbish in https://github.com/forbish/mega-dl-webui/pull/155
* Use contractor.json5 with the verified Contractor v1.0.1 release by @forbish in https://github.com/forbish/mega-dl-webui/pull/156
* Move the Contractor manifest to .github/contractor.json5 by @forbish in https://github.com/forbish/mega-dl-webui/pull/158
* Adopt the shared Docker Hub signature retry with Contractor by @forbish in https://github.com/forbish/mega-dl-webui/pull/160
* Test hosted Renovate discovery of the private release library by @forbish in https://github.com/forbish/mega-dl-webui/pull/161
* Disable the failed hosted private-library lookup by @forbish in https://github.com/forbish/mega-dl-webui/pull/162
* chore: refresh release-contract from library b77febea5007 by @forbish-contractor-sync[bot] in https://github.com/forbish/mega-dl-webui/pull/163
* chore: refresh release-contract from library db87328e16f0 by @forbish-contractor-sync[bot] in https://github.com/forbish/mega-dl-webui/pull/164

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

[Unreleased]: https://github.com/forbish/mega-dl-webui/compare/v1.2.5...HEAD
[1.2.5]: https://github.com/forbish/mega-dl-webui/compare/v1.2.4...v1.2.5
[1.2.4]: https://github.com/forbish/mega-dl-webui/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/forbish/mega-dl-webui/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/forbish/mega-dl-webui/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/forbish/mega-dl-webui/compare/v1.2.0...v1.2.1
