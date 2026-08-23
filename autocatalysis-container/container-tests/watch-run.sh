#!/usr/bin/env bash
# Live-watch a running container-tests/run-*.sh workflow.
#
# claude -p (used by run-full-workflow.sh / run-single-agent.sh) buffers its
# own output until the whole session completes -- the shell running one of
# those scripts shows "Container ... Creating/Created" (docker compose's own
# pre-container status messages, printed before claude even starts) and then
# nothing until the final result. workspace/.session-log.jsonl, by contrast,
# is written directly to the bind-mounted workspace/ as the run happens (see
# container/mcp/project-state-server.js's appendLog), independent of that
# buffering -- tailing it here is the actual way to watch a run live.
#
# Usage (from autocatalysis-container/, in a separate terminal from the one
# running run-full-workflow.sh / run-single-agent.sh):
#   ./container-tests/watch-run.sh

set -euo pipefail
cd "$(dirname "$0")/.."

LOG_PATH="workspace/.session-log.jsonl"

if [ ! -f "$LOG_PATH" ]; then
  echo "==> Waiting for $LOG_PATH to appear (run a workflow in another terminal)..."
  while [ ! -f "$LOG_PATH" ]; do
    sleep 1
  done
fi

echo "==> Watching $LOG_PATH (Ctrl+C to stop)"
tail -n +1 -f "$LOG_PATH" | node "$(dirname "$0")/lib/format-log-line.mjs"
