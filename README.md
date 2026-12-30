<p align="center">
  <img src="assets/social-preview.jpg" width="640" alt="">
</p>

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

Save the following as `compose.yaml`. Create the download directory on the host
and make it writable by the container's configured user (`1000:1000` by default).
Set `DOWNLOAD_PATH`, `PUID`, and `PGID` in a Compose `.env` file to override the
directory and user defaults.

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

To update, run `docker compose pull && docker compose up -d`. Pin a version tag
or digest in Compose to stay on a specific release.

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
After recreating the container, reuse the same download mount, load the same
MEGA link, and queue the file again. The queue is held in memory. If the partial
has no matching marker or was copied to a different filesystem, move the partial
and any marker aside before starting a fresh download.

> **Note:** MEGA does not publicly document a concurrent download limit, but the upstream [megajs](https://github.com/qgustavor/mega) library defaults to 4 connections per file. Aggressive concurrency may trigger temporary rate limiting from MEGA's servers.

## License

[MIT](LICENSE) · [Developer guide](DEVELOPERS.md)
