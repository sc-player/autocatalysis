# Skill: Neon Project Provisioning

## Purpose
Provision a fresh, fully isolated Neon Postgres **project** for this run —
not a branch within one shared project — instead of every run sharing one
persistent database that accumulates schema drift and stray test data
across separate runs.

**Replaces `neon-branch-provisioning.md` (2026-09-02).** The branch-based
version put every run's isolated database into branches of one single,
shared Neon project, which meant every run competed for that one project's
10-branch cap — a limit hit for real (2026-09-02, blocking the `parcelline`
T6 run at 10/10) that turned out to be entirely self-imposed: Neon's Free
plan is actually 100 *projects* × 10 branches *each*, not a 10-branch
account-wide ceiling. Provisioning a new project per run instead of a new
branch within one project sidesteps that ceiling by roughly 10x, and gives
genuinely stronger isolation as a side effect — a separate project has its
own compute/storage allocation, not just a copy-on-write branch of shared
storage.

## Parameters
- `agent_slug` — the calling agent's own slug, for `eventLogged`/`set_env_var` attribution.
- `project_id` — this run's project id (from `getProjectSpec()`), used to build a unique Neon project name.
- `target_env_var` — which environment variable to point at the new project's connection string (`DATABASE_URL` for every caller so far, but not hardcoded here in case a future caller needs a second isolated database).

## Preconditions
`NEON_API_KEY` set in the environment. If unset, this skill doesn't apply —
the caller should skip it and continue using whatever `target_env_var` is
already in the environment (human-provisioned ahead of time, same as every
other credential in this project). This is the normal, expected case for a
setup that hasn't opted into per-run isolation, not a degraded one.
**`NEON_PROJECT_ID` is no longer a precondition** — the old branch-based
skill needed it to name the shared project to branch within; this skill
creates a brand-new project every time, so there's no existing project id
to point at. A `.env` still carrying `NEON_PROJECT_ID` from the old setup
is harmless (unread by this skill) but no longer required.

## Procedure
1. Build a project name from `project_id` plus a timestamp for uniqueness
   across reruns of the same spec: `<project_id>-<unix-timestamp>` — same
   naming convention the old branch skill used, just naming a project
   instead of a branch now.
2. Create the project in one call — project creation returns the default
   branch, its connection URI, and its role/database in the *same*
   response, unlike branch creation (which needed a separate follow-up
   call to fetch the connection string):
   `execute_command("curl -sS -X POST https://console.neon.tech/api/v2/projects -H \"Authorization: Bearer $NEON_API_KEY\" -H 'Content-Type: application/json' -d '{\"project\":{\"name\":\"<project_name>\"}}'")`.
   Parse the response's `project.id` and `connection_uris[0].connection_uri`
   — no region/Postgres-version override; Neon's own defaults are correct
   for every caller so far, and pinning one speculatively without a real
   version-compatibility problem to solve would be exactly the kind of
   unearned complexity this project avoids elsewhere.
3. `set_env_var(agent_slug, target_env_var, "<connection_uri>")` — every
   later `execute_command` call this session (Prisma commands, the running
   app itself) now uses this project's database. Session-scoped only, not
   written to any file — see `set_env_var`'s description in
   `BASE-AGENT.md`.
4. `eventLogged` noting a project was provisioned — the project **name and
   id** only, never the connection string (it carries the DB password).

## Error Handling
- Project creation (Step 2) fails or errors → retry once (transient
  network/API issues happen); if it still fails, `eventLogged` the failure
  and fall back to whatever `target_env_var` is already in the environment
  rather than blocking the run — per-run isolation is an enhancement over
  the shared-database default, not a requirement for the build to proceed.
- **The very first command that actually connects** (a Prisma migration,
  the app's own first query) fails with a connection error even though
  project creation itself (Step 2) succeeded → a freshly created project's
  compute endpoint can take a few seconds to finish coming up after the
  API call returns; wait ~5 seconds and retry once before treating this as
  a real failure. This didn't apply to the old branch-based skill (a
  branch's endpoint reuses the parent project's already-running compute),
  so it's new here specifically.

## Cleanup
No template branch to protect anymore — a fresh project's default branch
is inherently empty, there's nothing shared to accidentally pollute.
Cleanup, when wanted, is deleting the whole project:
`curl -X DELETE https://console.neon.tech/api/v2/projects/<project_id> -H "Authorization: Bearer $NEON_API_KEY"`.
Same policy as before: **manual, not automated** — Neon is Phase-1-only
scaffolding (Phase 2 replaces it with an AWS-based database approach), so
per-run cleanup tooling would be throwaway work. The practical difference
this skill makes: with ~100 projects of headroom instead of 10 shared
branches, hitting a real cap before Phase 2 arrives is far less likely to
force that manual cleanup in the first place.

## Used By
`deployment-planner.md` (Step 4a) — the only caller so far.
