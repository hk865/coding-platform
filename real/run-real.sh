#!/bin/bash
# Run the app's Host on the 2026-11-28 G6 acceptance data (15 projects). No model keys reach it: nothing calls a model.
#   bash real/run-real.sh <app checkout with dist built> [port, default 3231]        stop: Ctrl+C
# The first run unpacks g6-run-1128a.tar.gz to $PREVIEW_DATA_DIR (default ~/preview-data). Writes made on the page land
# in that copy; delete the copy to start over.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
APP=${1:-}
[ -n "$APP" ] || { echo "usage: bash real/run-real.sh <app checkout> [port]"; exit 2; }
TREE=$(cd "$APP" && pwd)
PORT=${2:-3231}
DATA=${PREVIEW_DATA_DIR:-$HOME/preview-data}
ORIG=/home/han001/g6-run-1128a   # the ledgers hold absolute paths under this directory
[ -f "$TREE/dist/app/main.js" ] || { echo "no build in $TREE (run node --run build there first)"; exit 2; }
command -v node >/dev/null || { echo "node 24 is not on PATH"; exit 2; }
if [ ! -d "$DATA/g6-run-1128a" ]; then
  mkdir -p "$DATA"
  echo "unpacking to $DATA/g6-run-1128a"
  tar -xzf "$HERE/g6-run-1128a.tar.gz" -C "$DATA"
fi
COPY=$(cd "$DATA/g6-run-1128a" && pwd)
node -e 'const [f, p] = process.argv.slice(1); const fs = require("fs");
  const c = JSON.parse(fs.readFileSync(f, "utf8")); c.port = Number(p); fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n");' \
  "$COPY/w-accept/workbench-config.json" "$PORT"
RUN=(env -u OPENAI_API_KEY -u OLLAMA_API_KEY -u DEEPSEEK_API_KEY node "$TREE/dist/app/main.js" workbench-config.json)
echo "Host on http://127.0.0.1:$PORT/workbench/ (open a project with ?goal=..., see README.md)"
if [ "$COPY" = "$ORIG" ]; then cd "$ORIG/w-accept"; exec "${RUN[@]}"; fi
BWRAP=${BWRAP:-$(command -v bwrap || true)}
[ -n "$BWRAP" ] || { echo "bubblewrap (bwrap) is needed to mount the copy at $ORIG; set BWRAP= if it is not on PATH"; exit 2; }
[ -d "$ORIG" ] || { echo "$ORIG must exist as a mount point (an empty directory is fine): sudo mkdir -p $ORIG"; exit 2; }
exec "$BWRAP" --dev-bind / / --bind "$COPY" "$ORIG" --chdir "$ORIG/w-accept" -- "${RUN[@]}"
