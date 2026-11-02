#!/usr/bin/env bash
# Sets the owner's passphrase on the running stack. Run on the VM from ~/genuine.dev
# (docs/DEPLOY.md, "Forgot the passphrase"). The new passphrase is typed here without echo and
# piped straight to the backend's reset-password binary: it is never an argument or an env var.
set -euo pipefail
cd "$(dirname "$0")/.."

read -rsp "New passphrase (min 8 characters): " passphrase
echo
read -rsp "Repeat it: " repeat
echo
if [ "$passphrase" != "$repeat" ]; then
  echo "The two entries differ; nothing was changed." >&2
  exit 1
fi

printf '%s' "$passphrase" | docker compose -f docker-compose.prod.yml exec -T backend /app/reset-password
