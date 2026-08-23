#!/usr/bin/env bash
# Shared setup for container-tests/run-*.sh launcher scripts. Source this,
# don't execute it directly: `source "$(dirname "$0")/lib/common.sh"`.

export ALLOWED_TOOLS="mcp__project-state__agentStarted,mcp__project-state__getProjectSpec,mcp__project-state__getProjectState,mcp__project-state__getPreviousAgentOutput,mcp__project-state__execute_command,mcp__project-state__read_file,mcp__project-state__write_file,mcp__project-state__git_commit,mcp__project-state__list_files,mcp__project-state__eventLogged,mcp__project-state__progressUpdated,mcp__project-state__agentCompleted,mcp__project-state__agentFailed,mcp__project-state__requestEscalation"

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
run_claude() {
  docker compose run --rm -e AGENT_PROMPT -e ALLOWED_TOOLS dev bash -lc \
    "claude-run -p \"\$AGENT_PROMPT\" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents $* --allowedTools \"\$ALLOWED_TOOLS\""
}
