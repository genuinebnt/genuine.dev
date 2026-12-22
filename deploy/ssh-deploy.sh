#!/usr/bin/env bash
# Forced command for the CI deploy key in ~deploy/.ssh/authorized_keys (docs/DEPLOY.md):
#
#   command="/home/deploy/genuine.dev/deploy/ssh-deploy.sh",restrict ssh-ed25519 AAAA… genuine-dev-ci
#
# Whatever the client asks to run, the key can only do this: `deploy <sha>` runs deploy.sh for that commit,
# and never to an older one than is running (rolling back is done on the server, by a person).
set -euo pipefail
read -r verb tag extra <<<"${SSH_ORIGINAL_COMMAND:-}"
if [ "${verb:-}" != deploy ] || [ -z "${tag:-}" ] || [ -n "${extra:-}" ]; then
  echo "only 'deploy <git-sha>' is allowed" >&2
  exit 2
fi
FOLIO_FORWARD_ONLY=1 exec "$(dirname "$0")/deploy.sh" "$tag"
