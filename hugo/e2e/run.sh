#!/bin/sh
# Run the e2e suite inside the pinned Playwright+Hugo image.
# Usage: e2e/run.sh [playwright test args]   (E2E_FULL=1 for all browsers)
set -e

HUGO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE=radio-t-site-e2e

docker build -q -t "$IMAGE" "$HUGO_DIR/e2e" >/dev/null

# node_modules lives in a docker volume: host (macOS) modules can't run on Linux
# shellcheck disable=SC2046 # unquoted on purpose: no argument at all when stdout is not a terminal
exec docker run --rm --init --ipc=host \
  $([ -t 1 ] && echo -t) \
  -e GIT_COMMIT="$(git -C "$HUGO_DIR" rev-parse --short HEAD 2>/dev/null)" \
  -e E2E_FULL -e E2E_METRICS -e METRICS_UPDATE -e CI \
  -v "$HUGO_DIR:/work" \
  -v radio-t-site-e2e-node-modules:/work/node_modules \
  "$IMAGE" sh -c '
    set -e
    stamp=node_modules/.lock-sha
    sha=$(node -v)-$(sha1sum package-lock.json | cut -d" " -f1)  # node version: native modules
    if [ "$(cat $stamp 2>/dev/null)" != "$sha" ]; then
      npm ci --no-audit --no-fund
      echo "$sha" > $stamp
    fi
    build=$(npm run build 2>&1) || { printf "%s\n" "$build"; echo "asset build failed"; exit 1; }
    npx playwright test --config e2e/playwright.config.ts "$@"
  ' sh "$@"
