#!/usr/bin/env bash
# Pull every child and proof anonymously before moving the rolling aliases.
set -euo pipefail
image=$1
version=$2
digest=$3
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
command -v skopeo || sudo apt-get install -y skopeo
options=()
if [[ "$image" == 127.0.0.1:* ]]; then options+=(--src-tls-verify=false); fi
target="oci:$RUNNER_TEMP/public-image"
skopeo copy --retry-times 3 --all --preserve-digests --src-no-creds "${options[@]}" \
  "docker://$image:$version" "$target"
skopeo inspect --raw "$target" | sha256sum | grep -F "${digest#sha256:}"
