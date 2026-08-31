#!/usr/bin/env bash
# One-off manual resume for the T5 grainline run interrupted by a 5-hour
# session rate limit whose auto-resume wrapper also died (Docker/WSL2
# restart killed the host-side sleep-and-retry loop along with the
# container). Replicates run_full_workflow_resumable's resume branch
# exactly (see container-tests/lib/common.sh) for one known session id.
set -euo pipefail
cd "$(dirname "$0")/.."

source container-tests/lib/common.sh

SESSION_ID="cf7a6217-be8a-43b4-b914-9426749f9123"
export AGENT_PROMPT="Continue the workflow exactly where you left off -- this is a resumed conversation and you have full context of everything done so far. Before doing anything else: re-establish any environment variable you previously set via set_env_var (e.g. a provisioned database branch's DATABASE_URL, a generated NEXTAUTH_SECRET/NEXTAUTH_URL) by calling set_env_var again with the same value. A new container means a fresh process, so none of those survived the interruption even though you remember setting them."

docker compose run --rm -e AGENT_PROMPT -e ALLOWED_TOOLS dev bash -lc '
  touch /workspace/.session-log.jsonl
  tail -F /workspace/.session-log.jsonl 2>/dev/null | jq -r --unbuffered "(.timestamp) + \" [\" + (.agent_slug // \"?\") + \"] [\" + .event_type + \"] \" + (.message // \"\")" &
  TAIL_PID=$!
  set -o pipefail
  claude-run --resume '"$SESSION_ID"' -p "$AGENT_PROMPT" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents --add-dir /workflows --allowedTools "$ALLOWED_TOOLS" --output-format stream-json --verbose >> /workspace/.claude-usage.json
  EXIT=$?
  kill $TAIL_PID 2>/dev/null
  exit $EXIT
'
