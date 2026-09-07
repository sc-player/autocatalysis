#!/usr/bin/env bash
# Run the full pipeline end to end, autonomously -- SINGULAR-PIPELINE variant
# (branch: t7-multi-service-singular-pipeline), reverting the 2026-09-03
# "management thread/session separation" split for direct cost comparison
# against the dual-pipeline design on branch t7-multi-service-dual-pipeline.
# One continuous session reads WORKFLOW.md directly and plays every role
# itself, including Project Manager's own environment check (now back in
# WORKFLOW.md's own roster as its first step) -- no separate management
# session, no dispatched main-pipeline sibling process. See WORKFLOW.md's
# own "Your Role in the System" for what this session does end to end.
#
# Everything downstream of Plan that used to be per-service *parallel*
# dispatch (Design when the spec calls for it, Develop, Deploy) is now
# sequential, real-work-per-service one after another within this same
# session -- the Validate phase's own 5-agent batch keeps its existing
# real concurrent dispatch (skills/parallel-agent-dispatch.md's agent-role
# member shape), since that's a proven, independently-scoped optimization
# unrelated to the dual-pipeline question this branch is testing.
#
# This is still one `docker compose run` / one top-level container.
# container-tests/run-single-agent.sh remains the stricter single-agent
# test rig (drives one agent role directly, no pipeline of any kind).
#
# Usage (from autocatalysis-container/):
#   ./container-tests/run-full-workflow.sh
#
# Requires: docker compose build already run, .env has a valid
# CLAUDE_AUTH_TOKEN (and VERCEL_TOKEN if you want deployment-executor to
# actually deploy), and workspace/.spec.json holds the project spec to
# build (copy one from ../specs/{tier}/*.json first — this script does NOT
# reset or seed the workspace for you). MCP server dependencies
# (container/mcp/node_modules) are installed automatically if missing. If
# .env also has NEON_API_KEY, deployment-planner provisions a fresh
# isolated Neon project for this run itself, mid-workflow.
#
# Optional: PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS overrides the Validate
# batch's own dispatch poll cadence (real default: tens of seconds) -- set
# it low for a cheap test run.
#
# Deliberately does NOT use `claude-run --bg`: --bg returns immediately
# after spawning a detached process, and `docker compose run --rm` tears
# the container down as soon as its foreground command exits — killing the
# detached agent mid-work. Plain -p (synchronous) keeps the container alive
# for the whole run. If you want this to not block your own terminal,
# background the `docker compose run` invocation itself at the shell level.
#
# Uses run_full_workflow_resumable (not plain run_claude): a run killed by
# hitting the 5-hour session rate limit (429) automatically waits for reset
# and resumes the *same* conversation via `claude --resume`. **On this
# branch, this resume protection covers the entire run** -- unlike the
# dual-pipeline design, there's no separate backgrounded main-pipeline
# process this mechanism can't reach; the one session this script starts
# *is* the whole pipeline, so resuming it resumes everything.

set -euo pipefail
source "$(dirname "$0")/lib/common.sh"

ensure_mcp_deps
ensure_env_file

export AGENT_PROMPT="Read /workflows/WORKFLOW.md and execute it end to end for the project at /workspace/.spec.json. Follow BASE-AGENT.md's shared framework and WORKFLOW.md's own Prerequisites and Error Handling. Proceed autonomously without stopping for confirmation, until the project is complete or requestEscalation is genuinely needed."

run_full_workflow_resumable --add-dir /workflows
