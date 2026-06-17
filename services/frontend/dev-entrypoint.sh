#!/bin/sh
set -e

CURRENT_HASH="$(sha256sum package.json | awk '{print $1}')"
STORED_HASH_FILE="node_modules/.package-json.sha256"

if [ ! -d node_modules ] || [ ! -f "$STORED_HASH_FILE" ] || [ "$(cat "$STORED_HASH_FILE")" != "$CURRENT_HASH" ]; then
  echo "Installing frontend dependencies..."
  npm install
  mkdir -p node_modules
  printf "%s" "$CURRENT_HASH" > "$STORED_HASH_FILE"
fi

# Keep the dev server's output isolated from production verification builds.
# We still reset the dev directory on boot so stale chunks never survive a restart.
if [ -d .next-dev ]; then
  echo "Resetting Next.js dev build output..."
  find .next-dev -mindepth 1 -maxdepth 1 -exec rm -rf {} +
fi

exec "$@"
