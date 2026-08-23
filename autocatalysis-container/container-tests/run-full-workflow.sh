#!/usr/bin/env bash
# Run the full website-workflow.md end to end, autonomously, in one
# continuous session — the actual target design (see BASE-WORKFLOW.md:
# "there is no separate orchestrator process, you ARE the coordinator"), as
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
# build (copy one from ../specs/{tier}/*.json first — this script does NOT
# reset or seed the workspace for you, since whether to start fresh or
# resume is a real decision, not a default). MCP server dependencies
# (container/mcp/node_modules) are installed automatically if missing. If
# .env also has NEON_API_KEY/NEON_PROJECT_ID, deployment-planner provisions a
# fresh isolated Neon branch for this run itself, mid-workflow (see
# container/agents/infrastructure/deployment-planner.md) — this script stays
# a plain test harness that just kicks off the workflow.
#
# Deliberately does NOT use `claude-run --bg`: --bg returns immediately
# after spawning a detached process, and `docker compose run --rm` tears
# the container down as soon as its foreground command exits — killing the
# detached agent mid-work. Plain -p (synchronous) keeps the container alive
# for the whole run. If you want this to not block your own terminal,
# background the `docker compose run` invocation itself at the shell level.

set -euo pipefail
source "$(dirname "$0")/lib/common.sh"

ensure_mcp_deps

export AGENT_PROMPT="Read /workflows/website-workflow.md and execute it end to end for the project at /workspace/.spec.json. Play each agent role in sequence per its own definition in /agents/, following BASE-AGENT.md's shared framework and the workflow's own Prerequisites, decision points, and error handling. Proceed autonomously through the full sequence without stopping for confirmation, until the project is complete or requestEscalation is genuinely needed."

run_claude --add-dir /workflows
