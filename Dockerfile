# syntax=docker/dockerfile:1@sha256:b6afd42430b15f2d2a4c5a02b919e98a525b785b1aaff16747d2f623364e39b6

# -- Build stage --
FROM node:24.22.1-trixie-slim@sha256:89c5244bc22a9bc3287d89ebc7e49b9cb5bb84cd40e6175ac3421d5a9f68b95a AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server/ server/
COPY public/ public/
COPY healthcheck.js ./

# -- Runtime stage --
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:8beef58914f2d015cc01f24e8b004761363b7613163049cb7b751eb475cfe5a7

LABEL org.opencontainers.image.title="mega-dl-webui" \
      org.opencontainers.image.description="Lightweight, self-hosted web UI for downloading shared files and folders from MEGA" \
      org.opencontainers.image.url="https://github.com/forbish/mega-dl-webui" \
      org.opencontainers.image.source="https://github.com/forbish/mega-dl-webui" \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

COPY --from=build /app /app

ENV NODE_ENV=production \
    DOWNLOAD_DIR=/data \
    PORT=8080 \
    MAX_CONCURRENT=4 \
    RETRY_COUNT=12 \
    VERIFY_DOWNLOADS=true

EXPOSE 8080

USER 65532:65532

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["/nodejs/bin/node", "/app/healthcheck.js"]

CMD ["server/index.js"]
