#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo 'Usage: verify-oci-image.sh signature IMAGE DIGEST (exact|regex) IDENTITY' >&2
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
  signature)
    [[ $# -eq 2 && -n "$2" ]] || usage
    case "$1" in
      exact) identity_flag=--certificate-identity ;;
      regex) identity_flag=--certificate-identity-regexp ;;
      *) usage ;;
    esac
    cosign verify --certificate-oidc-issuer https://token.actions.githubusercontent.com \
      "$identity_flag" "$2" "$image@$digest" > /dev/null
    echo "Verified signature for $image@$digest"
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
