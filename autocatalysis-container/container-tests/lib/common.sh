#!/usr/bin/env bash
# Shared setup for container-tests/run-*.sh launcher scripts. Source this,
# don't execute it directly: `source "$(dirname "$0")/lib/common.sh"`.

# dispatch_group/start_server/stop_server/check_server/run_tests/run_build
# (subagent-dispatch branch, 2026-09-07) added alongside execute_command, not
# instead of it -- see project-state-server.js's own "Process orchestration
# tools" section header for why these exist and what stays on execute_command.
export ALLOWED_TOOLS="mcp__project-state__agentStarted,mcp__project-state__getProjectSpec,mcp__project-state__getProjectState,mcp__project-state__getPreviousAgentOutput,mcp__project-state__execute_command,mcp__project-state__set_env_var,mcp__project-state__read_file,mcp__project-state__write_file,mcp__project-state__git_commit,mcp__project-state__list_files,mcp__project-state__eventLogged,mcp__project-state__agentCompleted,mcp__project-state__agentFailed,mcp__project-state__requestEscalation,mcp__project-state__dispatch_group,mcp__project-state__start_server,mcp__project-state__stop_server,mcp__project-state__check_server,mcp__project-state__run_tests,mcp__project-state__run_build"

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

# .env is gitignored and per-checkout by design (correctly, for a secrets
# file) -- but that means a fresh worktree has no .env at all unless someone
# remembers to copy one in, and a credential added to one worktree's .env
# never reaches any other checkout on its own. This bit for real: T4's
# NEON_API_KEY/NEON_PROJECT_ID existed for the Aug 24 T3 runs but were gone
# by the time T4 needed them, added to a since-cleaned-up worktree's own
# copy and never propagated back to the main checkout (see
# implementation-status/BACKLOG.md). This only closes the "fresh worktree
# has no .env at all" half of that gap -- if current .env exists (even if
# it's missing a key the main checkout's now has), it's left alone rather
# than silently overwritten, since a worktree's .env may have been
# deliberately edited for that checkout's own testing. The other half
# (remembering to add a new credential to the *main* checkout's .env first,
# so it's there for the next worktree to copy) is still a discipline this
# doesn't automate -- there's no way for a script to know a human just
# added a credential somewhere.
ensure_env_file() {
  if [ -f .env ]; then
    return 0
  fi
  local main_git_dir main_env
  main_git_dir="$(git rev-parse --path-format=absolute --git-common-dir)"
  main_env="$(dirname "$main_git_dir")/autocatalysis-container/.env"
  if [ -f "$main_env" ] && [ "$main_env" != "$(pwd)/.env" ]; then
    echo "==> .env missing (fresh worktree/clone?) -- copying from the main checkout ($main_env)"
    cp "$main_env" .env
  else
    echo "==> .env missing and no main-checkout copy found to copy from -- copy .env.example to .env and fill in CLAUDE_AUTH_TOKEN before continuing"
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
# implementation-status/CHANGELOG.md's Backend Developer hang incident) leaves a
# 0-byte file and an unrecoverable transcript. `stream-json` instead emits
# one JSON object per line as events actually happen, redirected straight to
# /workspace/.claude-usage.json as it's produced, so even a killed run
# leaves everything up to and including whatever command hung. The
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
#
# Also copies .claude-usage.json to a timestamped, uniquely-named snapshot
# immediately after the run completes, still inside this same container
# session -- a real incident (marlowe-finch, 2026-08-24, see
# implementation-status/BACKLOG.md) lost a completed run's cost/cache-ratio
# data when an unrelated later `docker compose run` against the same
# bind-mounted /workspace overwrote the fixed .claude-usage.json filename
# before the run was archived via reset-workspace.sh. Reporting.md still
# reads the fixed filename (unchanged behavior) -- this snapshot is a
# backstop that survives even if that fixed name gets clobbered later,
# since nothing else will target this exact timestamped name, and
# reset-workspace.sh already archives every file in workspace/ so it needs
# no changes to pick this up.
#
# The raw stream-json is deliberately redirected to the file only (`>`), not
# duplicated to the container's own stdout (`tee`) the way it used to be --
# 2026-08-24: that raw stream is extremely verbose (every thinking block,
# every individual tool call/result, heartbeats) and turned out to be
# exactly what was showing up in `docker logs`/Docker Desktop's log viewer,
# not the curated .session-log.jsonl a human actually wants to watch. A
# backgrounded `tail -F` of .session-log.jsonl, reformatted into plain
# readable lines via jq, now takes stdout's place instead -- so `docker
# logs -f <container>` (or Docker Desktop, which is exactly the ask this
# was built for: watching several concurrent runs' logs side by side to
# verify isolation) shows the readable per-agent log directly, no second
# window needed. Depends on eventLogged/set_env_var's
# agent_slug now being a required parameter (2026-08-24, project-state-
# server.js) -- that's what makes every tailed line actually attributable
# to a specific agent instead of "execution_id: null".
run_claude() {
  docker compose run --rm -e AGENT_PROMPT -e ALLOWED_TOOLS dev bash -lc '
    touch /workspace/.session-log.jsonl
    tail -F /workspace/.session-log.jsonl 2>/dev/null | jq -r --unbuffered "(.timestamp) + \" [\" + (.agent_slug // \"?\") + \"] [\" + .event_type + \"] \" + (.message // \"\")" &
    TAIL_PID=$!
    set -o pipefail
    claude-run -p "$AGENT_PROMPT" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents --add-dir /skills '"$*"' --allowedTools "$ALLOWED_TOOLS" --output-format stream-json --verbose > /workspace/.claude-usage.json
    EXIT=$?
    cp /workspace/.claude-usage.json "/workspace/.claude-usage.$(date +%Y%m%d-%H%M%S).json" 2>/dev/null || true
    kill $TAIL_PID 2>/dev/null
    exit $EXIT
  '
}

# Like run_claude, but survives a 429 (5-hour session-limit) exit instead of
# losing all progress and forcing a full restart -- this happened for real
# on the marlowe-finch T3 run (2026-08-24), losing ~40 minutes of completed
# work. Only used by run-full-workflow.sh: a rate-limit death partway
# through a long autonomous run is exactly the case worth this complexity;
# run-single-agent.sh's short, isolated tests aren't.
#
# How it works: Claude Code CLI persists each session's transcript under
# ~/.claude/projects/ by default (confirmed live 2026-08-24, even in
# --print mode) -- but `docker compose run --rm` removes the container,
# and therefore that unmounted directory, the instant the process exits,
# including on a rate-limit exit. docker-compose.yml now bind-mounts
# /home/dev/.claude to a host-local .claude-session-state/ specifically so
# it survives container removal, letting a *new* container `--resume
# <session_id>` a session an old, already-removed container started.
# Confirmed live: a session's memory of a fact stated before its container
# was removed was correctly recalled via --resume from a completely
# different container afterward.
#
# What this does NOT fix on its own: any `set_env_var` override from
# earlier in the killed session (a provisioned database branch's
# DATABASE_URL, a generated NEXTAUTH_SECRET) lived only in the OLD
# container's MCP server process -- a new container means a new MCP server
# process, back to .env's plain defaults. Fixed agent-side instead of here:
# the continuation prompt below tells the resumed agent to re-apply
# anything it previously set via set_env_var, since its own resumed
# conversation history has the exact values it used (see BASE-AGENT.md).
#
# Bounded to MAX_RESUME_ATTEMPTS (default 3) so a *different*, non-rate-
# limit failure that happens to recur doesn't loop forever.
#
# Same stdout swap as run_claude (2026-08-24, see its comment) -- the raw
# stream-json goes to /workspace/.claude-usage.json only (`>` on the first
# attempt, `>>` on a resume, so the full history across a pause lands in one
# file), and a formatted tail of .session-log.jsonl takes stdout's place.
# Rate-limit detection therefore reads the FILE directly after each attempt
# (`tail -1 workspace/.claude-usage.json`, from the host side -- the bind
# mount makes this the same file the container just wrote) instead of
# parsing captured command-substitution output the way this used to work.
run_full_workflow_resumable() {
  local attempt=0
  local max_attempts="${MAX_RESUME_ATTEMPTS:-3}"
  # Normally empty (fresh workflow start). Set RESUME_SESSION_ID to resume a
  # specific session that died *outside* this function's own retry loop --
  # e.g. the wrapping nohup'd process itself got killed (see the `set -e`
  # note on the docker compose run line below) rather than the loop's own
  # sleep-then-resume ever running. Confirmed real 2026-09-02 (parcelline
  # run): this function's rate-limit wait/resume logic never even executed,
  # because it never got the chance to.
  local session_id="${RESUME_SESSION_ID:-}"
  local original_prompt="$AGENT_PROMPT"

  while true; do
    attempt=$((attempt + 1))

    local resume_flag=""
    local prompt="$original_prompt"
    if [ -n "$session_id" ]; then
      resume_flag="--resume $session_id"
      prompt="Continue the workflow exactly where you left off -- this is a resumed conversation and you have full context of everything done so far. Before doing anything else: re-establish any environment variable you previously set via set_env_var (e.g. a provisioned database branch's DATABASE_URL, a generated NEXTAUTH_SECRET/NEXTAUTH_URL) by calling set_env_var again with the same value. A new container means a fresh process, so none of those survived the interruption even though you remember setting them."
    fi

    echo "==> run-full-workflow attempt $attempt${session_id:+ (resuming session $session_id)}"

    # >> (append) whenever this is a resume -- either a retry within this
    # function's own loop (attempt > 1) or a resume seeded from outside via
    # RESUME_SESSION_ID (session_id already set before attempt 1) -- so a
    # manually-resumed session's usage history lands in the same file as
    # what came before it, not a truncated fresh one.
    local redirect_op=">"
    { [ "$attempt" -gt 1 ] || [ -n "$session_id" ]; } && redirect_op=">>"

    # `|| true`: without this, a non-zero exit here (exactly what a 429
    # produces) triggers this script's own `set -e` (see run-full-workflow.sh)
    # and kills the ENTIRE wrapper immediately -- before the rate-limit
    # detection/wait/resume logic below ever runs. Confirmed real
    # 2026-09-02 (parcelline run): the wrapper just vanished with no "Rate
    # limit hit... waiting" message and no retry, because it never reached
    # that code. The real signal (`last_line`, read from the file just
    # below) doesn't depend on this command's own exit code anyway.
    AGENT_PROMPT="$prompt" docker compose run --rm -e AGENT_PROMPT -e ALLOWED_TOOLS dev bash -lc '
      touch /workspace/.session-log.jsonl
      tail -F /workspace/.session-log.jsonl 2>/dev/null | jq -r --unbuffered "(.timestamp) + \" [\" + (.agent_slug // \"?\") + \"] [\" + .event_type + \"] \" + (.message // \"\")" &
      TAIL_PID=$!
      set -o pipefail
      claude-run '"$resume_flag"' -p "$AGENT_PROMPT" --mcp-config /mcp/mcp-config.json --add-dir /workspace --add-dir /agents --add-dir /skills '"$*"' --allowedTools "$ALLOWED_TOOLS" --output-format stream-json --verbose '"$redirect_op"' /workspace/.claude-usage.json
      EXIT=$?
      cp /workspace/.claude-usage.json "/workspace/.claude-usage.$(date +%Y%m%d-%H%M%S).json" 2>/dev/null || true
      kill $TAIL_PID 2>/dev/null
      exit $EXIT
    ' || true

    local last_line
    last_line="$(tail -1 workspace/.claude-usage.json)"

    if ! echo "$last_line" | grep -q '"api_error_status":429'; then
      # Genuine completion or a real (non-rate-limit) failure -- either
      # way, stop looping and let the caller see the actual result.
      echo "$last_line"
      return 0
    fi

    session_id="$(echo "$last_line" | grep -o '"session_id":"[^"]*"' | cut -d'"' -f4)"

    if [ "$attempt" -ge "$max_attempts" ]; then
      echo "==> Hit the rate limit $max_attempts times in a row -- giving up rather than looping forever. Session $session_id is still resumable manually: claude-run --resume $session_id -p '...'"
      return 1
    fi

    local resets_at wait_seconds
    resets_at="$(grep -o '"resetsAt":[0-9]*' workspace/.claude-usage.json | tail -1 | grep -o '[0-9]*')"
    if [ -z "$resets_at" ]; then
      echo "==> Rate limit hit but couldn't parse resetsAt from the output -- waiting a fixed 30 minutes as a fallback"
      wait_seconds=1800
    else
      wait_seconds=$(( resets_at - $(date +%s) + 60 ))
      [ "$wait_seconds" -lt 60 ] && wait_seconds=60
    fi
    echo "==> Rate limit hit (session $session_id). Waiting ${wait_seconds}s until reset (+60s buffer), then resuming..."
    sleep "$wait_seconds"
  done
}
