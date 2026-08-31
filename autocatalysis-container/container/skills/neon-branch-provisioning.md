# Skill: Neon Branch Provisioning

## Purpose
Provision a fresh, isolated Neon Postgres branch for this run, parented to
a known-clean base, instead of every run sharing one persistent database
that accumulates schema drift and stray test data across separate runs.

## Parameters
- `agent_slug` — the calling agent's own slug, for `eventLogged`/`set_env_var` attribution.
- `project_id` — this run's project id (from `getProjectSpec()`), used to build a unique branch name.
- `target_env_var` — which environment variable to point at the new branch's connection string (`DATABASE_URL` for every caller so far, but not hardcoded here in case a future caller needs a second isolated database).
- `template_branch_name` — the known-clean branch to parent from. `"template"` for every caller so far.

## Preconditions
Both `NEON_API_KEY` and `NEON_PROJECT_ID` set in the environment. If either
is unset, this skill doesn't apply — the caller should skip it and continue
using whatever `target_env_var` is already in the environment (human-
provisioned ahead of time, same as every other credential in this project).
This is the normal, expected case for a setup that hasn't opted into
per-run isolation, not a degraded one.

## Procedure
1. Find the `template_branch_name` branch to copy from:
   `execute_command("curl -sS https://console.neon.tech/api/v2/projects/$NEON_PROJECT_ID/branches -H \"Authorization: Bearer $NEON_API_KEY\"")`.
   Find the entry whose `name` exactly matches `template_branch_name` and
   note its `id`.
   **Never branch from the project's default branch directly** — Neon
   branches are copy-on-write from whatever branch you name as parent at
   creation time, and a project's default branch accumulates real
   schema/data from real runs over time (this happened for real,
   2026-08-23 — see `implementation-status/CHANGELOG.md`). The dedicated
   template branch exists specifically so every isolated branch starts
   from a genuinely clean, stable base regardless of what else has
   happened on the default branch since.
   **Template branch not found** — a real gap, not something to route
   around silently: `eventLogged` a clear warning that isolation is
   degraded (the new branch will copy whatever's currently on the default
   branch instead of a guaranteed-clean base), then continue using the
   default branch as parent so the run isn't blocked entirely.
2. Build a branch name from `project_id` plus a timestamp for uniqueness
   across reruns of the same spec: `<project_id>-<unix-timestamp>`.
3. Create it, parented to the template branch found in Step 1:
   `execute_command("curl -sS -X POST https://console.neon.tech/api/v2/projects/$NEON_PROJECT_ID/branches -H \"Authorization: Bearer $NEON_API_KEY\" -H 'Content-Type: application/json' -d '{\"branch\":{\"name\":\"<branch_name>\",\"parent_id\":\"<template_branch_id>\"},\"endpoints\":[{\"type\":\"read_write\"}]}'")`.
   Parse the response's `branch.id`.
4. Fetch its connection string:
   `execute_command("curl -sS 'https://console.neon.tech/api/v2/projects/$NEON_PROJECT_ID/connection_uri?branch_id=<branch_id>&database_name=neondb&role_name=neondb_owner' -H \"Authorization: Bearer $NEON_API_KEY\"")`.
   Parse the response's `uri`.
5. `set_env_var(agent_slug, target_env_var, "<uri>")` — every later
   `execute_command` call this session (Prisma commands, the running app
   itself) now uses this branch. Session-scoped only, not written to any
   file — see `set_env_var`'s description in `BASE-AGENT.md`.
6. `eventLogged` noting a branch was provisioned — the branch **name and
   id**, and which branch it was parented to, only — never the connection
   string (it carries the DB password).

## Error Handling
Branch creation or connection-string fetch (Steps 3-4) fails or errors →
retry once (transient network/API issues happen); if it still fails,
`eventLogged` the failure and fall back to whatever `target_env_var` is
already in the environment rather than blocking the run — per-run
isolation is an enhancement over the shared-database default, not a
requirement for the build to proceed.

## Used By
`deployment-planner.md` (Step 4a) — the only caller so far. Extracted here
2026-08-31 so a second caller (a future non-website project type needing
its own isolated database, or a second database per run) doesn't have to
duplicate this procedure — not because a second caller exists yet.
