# Skill: Vercel Project Linking

## Purpose
Link the current workspace to a Vercel project scoped to *this specific
spec*, not whatever project a non-interactive `vercel deploy` would default
to. Without an explicit link, `vercel deploy` names the project after the
current working directory — always `/workspace` in this bind-mounted
container setup — so every run would silently reuse the same shared
"workspace" project instead of getting its own isolated deployment history
(this happened for real, 2026-08-23 — see
`implementation-status/CHANGELOG.md`).

## Parameters
- `project_id` — this run's project id (from `getProjectSpec()`), used as the Vercel project name.
- `project_name_suffix` — optional (added 2026-09-02 for multi-deployment
  specs — see Deployment Planner's Step 4c). When a spec deploys more than
  one target (e.g. `public`/`admin`), pass that target's `name` here so
  each gets its own isolated Vercel project — `<project_id>-<suffix>`
  instead of bare `<project_id>`. Omit for a single-target spec; the
  project name is unchanged from before this parameter existed.

## Preconditions
`VERCEL_TOKEN` set in the environment. If missing, this skill doesn't
apply — the caller should treat it as an expected/known gap for local
testing without deployment credentials (escalate with a clear "missing
credential" reason), not attempt to link anyway.

## Procedure
Build the project name: `<project_id>` alone, or `<project_id>-<project_name_suffix>`
when that parameter is given. Then:
`execute_command("vercel link --project <project_name> --yes --token $VERCEL_TOKEN")`.
Auto-creates the project on first run for this spec (and this target, if
multi-target), links to it on every rerun after — either way, isolates
this deploy from every other spec's (and every other target's) deployments
instead of falling back to the shared directory-name default. Do this
before any deploy or env-var push, every time, even on a rerun — and every
time this skill runs for a *different* target in the same multi-deployment
run, since `vercel link`'s state (`.vercel/project.json`) is overwritten by
each call, not accumulated; the caller must finish one target's full
link→push→deploy sequence before starting the next.

## Output
The workspace's `.vercel/project.json` now points at this spec's own
Vercel project. No MCP call needed — this is purely a local `vercel` CLI
state file the later deploy command reads implicitly.

## Error Handling
Fails to run or exits non-zero → retry once (transient network issues
happen); if still failing, report the full command output and don't fall
through to an unlinked `vercel deploy`, which would silently deploy to the
shared default project again.

## Used By
`deployment-executor.md` (Step 2) — the only caller so far.
