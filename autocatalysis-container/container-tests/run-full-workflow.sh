#!/usr/bin/env bash
# Run the full website-workflow.md end to end, autonomously, in one
# continuous session — the actual target design (see BASE-AGENT.md: "there
# is no separate orchestrator process, you ARE the coordinator"), as
# opposed to container-tests/run-single-agent.sh, which drives one agent at
# a time via separate processes (useful for isolating failures, but
# stricter than — and not the same test as — a real unattended run).
#
# Usage (from autocatalysis-container/):
#   ./container-tests/run-full-workflow.sh
#
# Requires: docker compose build already run, .env has a valid
# CLAUDE_AUTH_TOKEN (and VERCEL_TOKEN if you want deployment-executor to
# actually deploy), and workspace/.spec.json holds the project spec to
# build (copy one from ../specs/{tier}/*.json first — this script does NOT reset or
# seed the workspace for you, since whether to start fresh or resume is a
# real decision, not a default).
#
# Deliberately does NOT use `claude-run --bg`: --bg returns immediately
# after spawning a detached process, and `docker compose run --rm` tears
# the container down as soon as its foreground command exits — killing the
# detached agent mid-work. Plain -p (synchronous) keeps the container alive
# for the whole run. If you want this to not block your own terminal,
# background the `docker compose run` invocation itself at the shell level.

set -euo pipefail

ALLOWED_TOOLS="mcp__project-state__agentStarted,mcp__project-state__getProjectSpec,mcp__project-state__getProjectState,mcp__project-state__getPreviousAgentOutput,mcp__project-state__execute_command,mcp__project-state__read_file,mcp__project-state__write_file,mcp__project-state__git_commit,mcp__project-state__list_files,mcp__project-state__eventLogged,mcp__project-state__progressUpdated,mcp__project-state__agentCompleted,mcp__project-state__agentFailed,mcp__project-state__requestEscalation"

export FULL_WORKFLOW_PROMPT="Read /workflows/website-workflow.md and execute it end to end for the project at /workspace/.spec.json. Play each agent role in sequence per its own definition in /agents/, following BASE-AGENT.md's shared framework (including project-manager.md's coordinating role, per the workflow's Prerequisites) and the workflow's own decision points. Proceed autonomously through the full sequence without stopping for confirmation, until the project is complete or requestEscalation is genuinely needed."
export ALLOWED_TOOLS

docker compose run --rm -e FULL_WORKFLOW_PROMPT -e ALLOWED_TOOLS dev bash -lc \
  'claude-run -p "$FULL_WORKFLOW_PROMPT" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents --add-dir /workflows --allowedTools "$ALLOWED_TOOLS"'
