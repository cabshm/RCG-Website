#!/usr/bin/env bash
set -euo pipefail

# /srv/rcg/source is a dedicated deployment checkout; never edit it by hand.
SITE_SOURCE=/srv/rcg/source
DEPLOY_ROOT=/srv/rcg

exec 9>"$DEPLOY_ROOT/.sync.lock"
flock -n 9 || exit 0
export GIT_TERMINAL_PROMPT=0
git -C "$SITE_SOURCE" fetch --quiet --depth 1 origin main
git -C "$SITE_SOURCE" reset --hard --quiet FETCH_HEAD
python3 "$SITE_SOURCE/deploy/sync.py" --deploy-root "$DEPLOY_ROOT"
