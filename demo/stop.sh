#!/bin/bash
# Stop the complex demo server started by serve.sh (the pid it wrote).
HERE=$(cd "$(dirname "$0")" && pwd)
if [ -f "$HERE/serve.pid" ]; then
  PID=$(cat "$HERE/serve.pid")
  if kill "$PID" 2>/dev/null; then echo "stopped $PID"; else echo "not running ($PID)"; fi
  rm -f "$HERE/serve.pid"
else
  echo "no serve.pid"
fi
