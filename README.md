# mega-dl-webui

[![CI](https://github.com/forbish/mega-dl-webui/actions/workflows/ci.yml/badge.svg)](https://github.com/forbish/mega-dl-webui/actions/workflows/ci.yml)
[![CodeQL](https://github.com/forbish/mega-dl-webui/actions/workflows/codeql.yml/badge.svg)](https://github.com/forbish/mega-dl-webui/actions/workflows/codeql.yml)
[![Release](https://github.com/forbish/mega-dl-webui/actions/workflows/release.yml/badge.svg)](https://github.com/forbish/mega-dl-webui/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/github/license/forbish/mega-dl-webui)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/container-distroless-blue)](https://github.com/GoogleContainerTools/distroless)

A lightweight, self-hosted web UI for downloading shared files and folders from MEGA.

![mega-dl-webui screenshot](assets/screenshot.png)

## Features

- **Clean, responsive UI** with light/dark mode and system preference auto-detection
- **Folder browsing** — explore shared MEGA links and select individual files
- **Resume support** — partial downloads resume where they left off
- **Skip completed** — already-downloaded files are detected and skipped
- **Concurrent downloads** — configurable parallel download limit
- **Real-time progress** — live speed, ETA, and progress via WebSocket
- **Hardened container** — distroless image with read-only filesystem, no shell, dropped capabilities

## Quick Start

```yaml
services:
  mega-dl-webui:
    image: ghcr.io/forbish/mega-dl-webui:latest
    user: ${PUID:-1000}:${PGID:-1000}
    read_only: true
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      DOWNLOAD_DIR: /data
    volumes:
      - ${DOWNLOAD_PATH:-./downloads}:/data
    tmpfs:
      - /tmp:noexec,nosuid,size=64m
    restart: unless-stopped
```

```bash
docker compose up -d
```

Open [http://localhost:8080](http://localhost:8080) and paste a MEGA link.

## Configuration

| Variable           | Default | Description                                                     |
| ------------------ | ------- | --------------------------------------------------------------- |
| `DOWNLOAD_DIR`     | `/data` | Download directory inside the container                         |
| `PORT`             | `8080`  | HTTP server port                                                |
| `MAX_CONCURRENT`   | `4`     | Maximum parallel downloads                                      |
| `RETRY_COUNT`      | `12`    | Retry limit for chunk errors and short transfers                |
| `VERIFY_DOWNLOADS` | `true`  | Verify downloaded files and existing files before skipping them |

Set `user: "UID:GID"` in your compose file to control file ownership.
You can toggle integrity verification in the web UI.

When a response ends early, the downloader requests the remaining bytes. It
stops if a retry adds no bytes or reaches the retry limit. A failed integrity
check waits for you to choose **Retry**, which starts that file from byte zero.
If an existing file fails verification, it stays in place and the task reports
a conflict.

Keep a partial download's `.part` and `.part.owner` files together. The downloader
resumes a partial only when it can confirm it belongs to the selected MEGA file.
If an older or unrelated partial causes a conflict, move the partial and any
ownership marker aside before starting a fresh download.

> **Note:** MEGA does not publicly document a concurrent download limit, but the upstream [megajs](https://github.com/qgustavor/mega) library defaults to 4 connections per file. Aggressive concurrency may trigger temporary rate limiting from MEGA's servers.

## Building Locally

```bash
git clone https://github.com/forbish/mega-dl-webui.git
cd mega-dl-webui
docker compose -f compose.dev.yaml up -d --build
```

## Development

```bash
npm install
npm run dev
```

The dev server starts with `--watch` for auto-restart on file changes.

## Updates and releases

Renovate can merge dependency minor, patch, and image digest updates after the
required tests, container smoke test, and CodeQL checks pass. Major dependency
upgrades require review.

When Renovate auto-merges a dependency-only PR, CI publishes the tested commit
on protected `main` as the next patch release, including earlier unreleased
changes. The automatic path covers changes to the Node version, Dockerfile, and
npm manifest or lockfile. An explicit version newer than the next patch waits
for manual dispatch.

Run the CI workflow manually on `main` to publish a GitHub release and signed
container images for Linux amd64 and arm64 once the checks pass. The Forbish
Release Publisher App creates the protected tag using the `release-tag`
environment. GitHub Actions publishes the release and images. A release
increments the patch version by default.
For a minor or major release, bump the version in `package.json` and the lockfile
and add the matching section to `CHANGELOG.md` in the same pull request.

Run `docker compose pull && docker compose up -d` to deploy an updated image.
Use a versioned tag or digest in Compose to keep a deployment on a specific release.

Release images include signed SLSA provenance and an SPDX SBOM for each platform.
The Docker Hub mirror copies the signed GHCR image by digest and locks full
version tags. The `latest`, major, and minor tags track releases. Pin a digest
to select an exact image on either registry.

Configure `DOCKERHUB_NAMESPACE` and, if the login differs from the
namespace, `DOCKERHUB_USERNAME` as repository variables. Store the write token
as `DOCKERHUB_TOKEN` in the `docker-hub` deployment environment. The Docker Hub
mirror workflow can also be run manually from `main`. Supply a published full
version tag to backfill it, or leave the tag blank to mirror the latest release.
Only mirroring the latest release advances the rolling tags.

## License

[MIT](LICENSE)
