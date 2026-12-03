#!/bin/bash
# Start the complex demo server (long-running, foreground; logs to serve.log, pid in serve.pid, both in this folder).
#   bash demo/serve.sh <app checkout: built dist and tests/web/scenes>        stop: bash demo/stop.sh
# Env passed through: PORT (3232), HOST (127.0.0.1), DEMO_NOW (ISO instant the data is placed against; default now).
HERE=$(cd "$(dirname "$0")" && pwd)
APP=${1:-$DEMO_TREE}
[ -n "$APP" ] || { echo "usage: bash demo/serve.sh <app checkout>"; exit 2; }
TREE=$(cd "$APP" && pwd) || exit 2
[ -f "$TREE/dist/app/server.js" ] || { echo "no build in $TREE (run node --run build there first)"; exit 2; }
command -v node >/dev/null || { echo "node 24 is not on PATH"; exit 2; }
export DEMO_TREE=$TREE
cd "$TREE" || exit 2
echo $$ > "$HERE/serve.pid"
echo "demo on http://${HOST:-127.0.0.1}:${PORT:-3232}/workbench/tasks?goal=scene-goal (log: $HERE/serve.log)"
exec node "$HERE/serve.mjs" >> "$HERE/serve.log" 2>&1
