#!/usr/bin/env bash
# Routes CLAUDE_AUTH_TOKEN to the correct underlying auth env var for `claude`,
# then execs claude with all passed-through arguments.
#
# CLAUDE_AUTH_TOKEN may be either:
#   - a real Anthropic API key      (sk-ant-api...)     -> metered billing
#   - a `claude setup-token` token  (sk-ant-oat01-...)   -> subscription quota
#
# The two can't coexist: if ANTHROPIC_API_KEY is set alongside an active
# subscription, the API key silently wins over the OAuth token. So this script
# always unsets whichever one doesn't apply, rather than just adding one.
#
# Do NOT pass --bare to `claude` when using an OAuth token: --bare mode
# strictly requires ANTHROPIC_API_KEY and never reads OAuth auth (confirmed
# via `claude --help`).

set -euo pipefail

if [ -z "${CLAUDE_AUTH_TOKEN:-}" ]; then
  echo "claude-run: CLAUDE_AUTH_TOKEN is not set (see .env.example)" >&2
  exit 1
fi

case "$CLAUDE_AUTH_TOKEN" in
  sk-ant-oat*)
    export CLAUDE_CODE_OAUTH_TOKEN="$CLAUDE_AUTH_TOKEN"
    unset ANTHROPIC_API_KEY
    ;;
  *)
    export ANTHROPIC_API_KEY="$CLAUDE_AUTH_TOKEN"
    unset CLAUDE_CODE_OAUTH_TOKEN
    ;;
esac

exec claude "$@"
