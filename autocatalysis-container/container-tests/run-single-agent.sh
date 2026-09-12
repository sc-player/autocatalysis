#!/usr/bin/env bash
# Run one agent in isolation inside the local container (Phase A testing —
# see plans/phase-1/testing-plan.md's "Phase A: Individual Agent Testing").
#
# Usage (from autocatalysis-container/):
#   ./container-tests/run-single-agent.sh infrastructure/environment-validator
#
# Requires: docker compose build already run, .env has a valid
# CLAUDE_AUTH_TOKEN, and workspace/.spec.json holds the project spec to test
# against (copy one from ../specs/{tier}/*.json first). MCP server
# dependencies (container/mcp/node_modules) are installed automatically if
# missing.
#
# Uses --allowedTools scoped to exactly the MCP tools this project's agents
# use, rather than --permission-mode bypassPermissions — narrower, and
# doesn't get blocked as a permission-escalation pattern. Extend the list in
# lib/common.sh if an agent needs a tool not already there.

set -euo pipefail
source "$(dirname "$0")/lib/common.sh"

ensure_mcp_deps
ensure_env_file

AGENT_PATH="${1:?Usage: run-single-agent.sh <agent-path-under-/agents, e.g. infrastructure/environment-validator>}"
AGENT_SLUG="$(basename "$AGENT_PATH")"

export AGENT_PROMPT="Act as the ${AGENT_SLUG} agent ONLY. Read /agents/BASE-AGENT.md and /agents/${AGENT_PATH}.md and follow their instructions exactly, including calling the MCP tools they specify. Do not proceed to any other agent, and do not read the workflow file. Stop after this agent's final report step and summarize what you found."

run_claude
