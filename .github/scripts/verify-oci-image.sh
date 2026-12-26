#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo 'Usage: verify-oci-image.sh (signature|signature-after-sign) IMAGE DIGEST (exact|regex) IDENTITY' >&2
  echo '       verify-oci-image.sh tags IMAGE DIGEST TAG [TAG ...]' >&2
  exit 2
}

[[ $# -ge 4 ]] || usage
operation=$1
image=$2
digest=$3
shift 3

[[ "$image" =~ ^[a-z0-9][a-z0-9./:_-]*$ && "$image" == */* && "${image##*/}" != *:* ]] || usage
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || usage

case "$operation" in
  signature|signature-after-sign)
    [[ $# -eq 2 && -n "$2" ]] || usage
    case "$1" in
      exact) identity_flag=--certificate-identity ;;
      regex) identity_flag=--certificate-identity-regexp ;;
      *) usage ;;
    esac
    diagnostic=$(mktemp)
    trap 'rm -f -- "$diagnostic"' EXIT
    max_attempts=1
    if [[ "$operation" == signature-after-sign ]]; then
      max_attempts=5
    fi
    for ((attempt = 1; attempt <= max_attempts; attempt++)); do
      if cosign verify --certificate-oidc-issuer https://token.actions.githubusercontent.com \
        "$identity_flag" "$2" "$image@$digest" > /dev/null 2>"$diagnostic"; then
        cat "$diagnostic" >&2
        echo "Verified signature for $image@$digest"
        exit 0
      else
        status=$?
      fi
      cat "$diagnostic" >&2
      if (( status != 10 || attempt == max_attempts )) || ! grep -Fq 'no signatures found' "$diagnostic"; then
        exit "$status"
      fi
      delay=$((1 << attempt))
      printf 'Signature for %s is not visible yet; retrying in %ss.\n' "$image@$digest" "$delay" >&2
      sleep "$delay"
    done
    ;;
  tags)
    for tag in "$@"; do
      [[ "$tag" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]] || usage
      ref="$image:$tag"
      for attempt in 1 2 3; do
        if actual=$(docker buildx imagetools inspect "$ref" --format '{{.Manifest.Digest}}') &&
          [[ "$actual" == "$digest" ]]; then
          break
        fi
        if [[ "$attempt" -eq 3 ]]; then
          printf 'Expected %s at %s, observed %s\n' "$digest" "$ref" "${actual:-no digest}" >&2
          exit 1
        fi
        sleep 2
      done
      echo "Verified $ref at $digest"
    done
    ;;
  *) usage ;;
esac
