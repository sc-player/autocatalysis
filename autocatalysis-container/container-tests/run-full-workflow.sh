#!/usr/bin/env bash
# Run the full pipeline end to end, autonomously. Since 2026-09-03 this
# starts the MANAGEMENT pipeline (MANAGE-PIPELINE.md), not the main build
# pipeline (WORKFLOW.md) directly -- Project Manager (the management
# pipeline's own resident role) starts WORKFLOW.md's execution itself, as a
# genuine sibling `claude` process inside the same container, then checks
# on it periodically rather than being the same session that executes it.
# See MANAGE-PIPELINE.md and implementation-status/BACKLOG.md's
# "management thread/session separation" entry for the design.
#
# This is still one `docker compose run` / one top-level container, same as
# before -- the split is between two `claude` processes running inside it,
# not two containers. container-tests/run-single-agent.sh remains the
# stricter single-agent test rig (drives one agent role directly, no
# pipeline of any kind, does not read either workflow file).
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
# .env also has NEON_API_KEY, deployment-planner provisions a fresh
# isolated Neon project for this run itself, mid-workflow (see
# container/agents/infrastructure/deployment-planner.md) — this script stays
# a plain test harness that just kicks off the pipeline.
#
# Optional: MANAGEMENT_CHECKIN_INTERVAL_SECONDS overrides Project Manager's
# monitoring-loop interval (real default: low hundreds of seconds) -- set
# it low for a cheap test run so verification doesn't wait out a realistic
# cadence.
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
# and resumes the *same* conversation via `claude --resume`, instead of
# losing all progress and needing a full restart from scratch (this
# happened for real on the marlowe-finch T3 run, 2026-08-24 -- lost ~40
# minutes of completed work). See lib/common.sh for how and its real
# limits (bounded retries; set_env_var overrides need re-applying by the
# resumed agent itself, since they don't survive a container restart).
# **This resume protection now only covers the top-level management-pipeline
# session** -- the main-pipeline process Project Manager backgrounds via a
# plain `claude-run` call (see project-manager.md's Step 2) has no
# equivalent automatic resume if *it* gets rate-limited mid-build. Known,
# deliberately unaddressed gap for this first pass -- see
# implementation-status/BACKLOG.md.

set -euo pipefail
source "$(dirname "$0")/lib/common.sh"

ensure_mcp_deps
ensure_env_file

export AGENT_PROMPT="Read /workflows/MANAGE-PIPELINE.md and execute it end to end for the project at /workspace/.spec.json, starting with Project Manager. Follow BASE-AGENT.md's shared framework and MANAGE-PIPELINE.md's own Prerequisites and error handling. Proceed autonomously without stopping for confirmation, until the pipeline is complete or requestEscalation is genuinely needed."

run_full_workflow_resumable --add-dir /workflows
