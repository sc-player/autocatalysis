#!/usr/bin/env bash
# Shared setup for container-tests/run-*.sh launcher scripts. Source this,
# don't execute it directly: `source "$(dirname "$0")/lib/common.sh"`.

export ALLOWED_TOOLS="mcp__project-state__agentStarted,mcp__project-state__getProjectSpec,mcp__project-state__getProjectState,mcp__project-state__getPreviousAgentOutput,mcp__project-state__execute_command,mcp__project-state__set_env_var,mcp__project-state__read_file,mcp__project-state__write_file,mcp__project-state__git_commit,mcp__project-state__list_files,mcp__project-state__eventLogged,mcp__project-state__progressUpdated,mcp__project-state__agentCompleted,mcp__project-state__agentFailed,mcp__project-state__requestEscalation"

# container/mcp/ is bind-mounted from the host (docker-compose.yml), not baked
# into the image, so its node_modules must exist on the host filesystem. It's
# gitignored, so a fresh git worktree or clone won't have it even if another
# checkout does. Without it, the MCP server subprocess (node
# /mcp/project-state-server.js) crashes on startup and every
# mcp__project-state__* tool silently vanishes -- the agent then has no way to
# detect or report this (its own reporting tools are among the missing ones)
# and free-styles a confusing native-tool fallback instead of a clean
# failure. Checked here, before any container starts, rather than relying on
# Environment Validator to catch it -- if the MCP server never connects,
# Environment Validator's own tools (including the ones it would use to
# report a problem) are unavailable too.
ensure_mcp_deps() {
  if [ ! -d container/mcp/node_modules ]; then
    echo "==> container/mcp/node_modules missing (fresh worktree/clone?) -- installing MCP server dependencies"
    npm install --prefix container/mcp
  fi
}

# Runs claude-run inside the container with the standard MCP config and tool
# allowlist. Set AGENT_PROMPT before calling. Any arguments are passed
# through as extra flags to the inner claude-run invocation (e.g.
# `run_claude --add-dir /workflows`).
#
# Requests --output-format stream-json (not plain json) so the CLI's own
# usage/cost accounting (total_cost_usd, usage.input_tokens/output_tokens,
# and critically usage.cache_read_input_tokens/cache_creation_input_tokens
# -- the only way to confirm whether the single-session design is actually
# getting prompt-cache reuse across the workflow's steps) survives the run,
# AND -- the reason it's stream-json and not plain json, as of 2026-08-23 --
# so a hung/killed run still leaves a real, inspectable transcript up to the
# point of the hang, instead of nothing. Plain `json` mode buffers the
# entire session into one object printed only at clean completion (see
# REPORT.md process notes); a run killed before then (see
# IMPLEMENTATION-STATUS.md's Backend Developer hang incident) leaves a
# 0-byte file and an unrecoverable transcript. `stream-json` instead emits
# one JSON object per line as events actually happen -- `tee` writes each
# line to /workspace/.claude-usage.json as it's produced, so even a killed
# run leaves everything up to and including whatever command hung. The
# summary/cost fields (total_cost_usd, usage) now live in the LAST line of
# the file on a clean run, not the whole file as one object -- read
# accordingly (e.g. `tail -1 .claude-usage.json | jq .` or equivalent) when
# writing a REPORT.md. Written to /workspace/.claude-usage.json
# (bind-mounted -> workspace/ on the host) so it archives alongside
# .session-log.jsonl/.project-state.json/.spec.json via reset-workspace.sh.
# Note: total_cost_usd reflects metered API pricing -- if CLAUDE_AUTH_TOKEN
# is a subscription OAuth token (sk-ant-oat*, see claude-run.sh), that
# figure won't reflect real spend, but the raw token counts are accurate
# either way.
run_claude() {
  docker compose run --rm -e AGENT_PROMPT -e ALLOWED_TOOLS dev bash -lc \
    "set -o pipefail; claude-run -p \"\$AGENT_PROMPT\" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents $* --allowedTools \"\$ALLOWED_TOOLS\" --output-format stream-json --verbose | tee /workspace/.claude-usage.json"
}
