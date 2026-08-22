#!/usr/bin/env bash
# Run one agent in isolation inside the local container (Phase A testing —
# see plans/step-1/testing-plan.md's "Phase A: Individual Agent Testing").
#
# Usage (from autocatalysis-container/):
#   ./container-tests/run-single-agent.sh infrastructure/environment-validator
#
# Requires: docker compose build already run, .env has a valid
# CLAUDE_AUTH_TOKEN, and workspace/.spec.json holds the project spec to test
# against (copy one from ../specs/{tier}/*.json first).
#
# Uses --allowedTools scoped to exactly the MCP tools this project's agents
# use, rather than --permission-mode bypassPermissions — narrower, and
# doesn't get blocked as a permission-escalation pattern. Extend this list if
# an agent needs a tool not already here.
#
# Passes the prompt via an env var (docker compose run -e) rather than
# embedding it in the command string, so quoting/apostrophes/parens in the
# prompt text can't break anything.

set -euo pipefail

AGENT_PATH="${1:?Usage: run-single-agent.sh <agent-path-under-/agents, e.g. infrastructure/environment-validator>}"
AGENT_SLUG="$(basename "$AGENT_PATH")"

export ALLOWED_TOOLS="mcp__project-state__agentStarted,mcp__project-state__getProjectSpec,mcp__project-state__getProjectState,mcp__project-state__getPreviousAgentOutput,mcp__project-state__execute_command,mcp__project-state__read_file,mcp__project-state__write_file,mcp__project-state__git_commit,mcp__project-state__list_files,mcp__project-state__eventLogged,mcp__project-state__progressUpdated,mcp__project-state__agentCompleted,mcp__project-state__agentFailed,mcp__project-state__requestEscalation"

export TEST_PROMPT="Act as the ${AGENT_SLUG} agent ONLY. Read /agents/BASE-AGENT.md and /agents/${AGENT_PATH}.md and follow their instructions exactly, including calling the MCP tools they specify. Do not proceed to any other agent, and do not read the workflow file. Stop after this agent's final report step and summarize what you found."

docker compose run --rm -e TEST_PROMPT -e ALLOWED_TOOLS dev bash -lc \
  'claude-run -p "$TEST_PROMPT" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents --allowedTools "$ALLOWED_TOOLS"'
