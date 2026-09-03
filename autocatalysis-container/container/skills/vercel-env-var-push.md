# Skill: Vercel Env Var Push

## Purpose
Push every credential/config value an earlier agent set via `set_env_var`
this session (a provisioned database branch's `DATABASE_URL`, a generated
`NEXTAUTH_SECRET`) into the real Vercel project as production environment
variables, before deploying. `set_env_var` is session-scoped — it lives
only in this container's MCP server process — so without this step, the
deployed app would have none of it and break in production the same way
local testing briefly did before the value was set (2026-08-24, see
`implementation-status/CHANGELOG.md`).

## Parameters
- `excluded_vars` — variable names to discover but deliberately not push. `["NEXTAUTH_URL"]` for the only caller so far — pushing a session-local value like `http://localhost:3000` as the real production `NEXTAUTH_URL` would override the correct Vercel-derived one in code and break auth in production, the exact opposite of what this skill is for (see `backend-developer.md`'s "Deriving the production URL" callout for why the app derives it instead).
- `additional_vars` — optional (added 2026-09-02 for multi-deployment
  specs — see Deployment Planner's Step 4c), a plain `{ name: value }` map
  of literal values to push *in addition to* whatever `set_env_var`
  discovered — e.g. `{ "DEPLOYMENT_MODE": "admin" }` for one target in a
  split public/admin deployment. Unlike the discovered vars, these aren't
  read from the environment (`printenv`) since they were never
  `set_env_var`'d — they're pushed directly from the value given here.
  Omit for a single-target spec; behavior is unchanged from before this
  parameter existed.

## Preconditions
Already linked to this spec's own Vercel project (see
`skills/vercel-project-linking.md`) and `VERCEL_TOKEN` set. Run this
*before* deploying, not after.

## Procedure
1. Find every variable name any earlier agent set via `set_env_var` this
   session — the session log records the name (never the value) each time:
   `execute_command("jq -r 'select(.event_type==\"env_var_set\") | .message | split(\" \")[0]' .session-log.jsonl | sort -u")`.
2. For each name found, except anything in `excluded_vars`, push its
   *current* value to Vercel:
   ```
   name="<the variable name>"
   value="$(printenv "$name")"
   vercel env rm "$name" production --yes --token=$VERCEL_TOKEN >/dev/null 2>&1 || true
   printf '%s' "$value" | vercel env add "$name" production --token=$VERCEL_TOKEN
   ```
   (`vercel env rm` first, ignoring failure, makes this idempotent on a
   rerun — `vercel env add` alone errors if the name already exists,
   confirmed live 2026-08-24.)
3. For each `name`/`value` pair in `additional_vars` (if given), push it
   the same idempotent way (`vercel env rm` then `vercel env add`) — same
   procedure as Step 2, just sourced from the given value instead of
   `printenv`.

## Output
Every discovered, non-excluded `set_env_var` name, plus every
`additional_vars` entry, is now a real Vercel production environment
variable. If no `env_var_set` events exist and no `additional_vars` were
given, this is a correct no-op — most specs never call `set_env_var`.

## Error Handling
`vercel env add` fails for a name that isn't the expected "already exists"
case (already handled via `env rm` first) → retry once; if still failing,
report the full output and don't deploy anyway with a missing credential —
that just reproduces the exact bug this skill exists to prevent.

## Used By
`deployment-executor.md` (Step 3) — the only caller so far.
