# Skill: NextAuth Credentials Setup

## Purpose
Set up NextAuth v4 with the Credentials provider — matches this project's
"well-audited established tool over hand-rolled" default, chosen
specifically so `Security Audit` verifies the *usage* of a well-audited
library rather than finding genuine vulnerabilities in a custom session
mechanism from scratch. `next-auth@^4` — not the v5/Auth.js beta.

The NextAuth-specific implementation of a conceptual "set up
authentication" operation — a future different auth choice (Neon Auth,
Clerk, a different provider — see `implementation-status/BACKLOG.md`'s
"Neon Auth as an alternative") would get its own parallel skill rather
than this one growing branches internally.

**Note the one cross-platform coupling**: Step 3 below (production URL
derivation) reads `VERCEL_PROJECT_PRODUCTION_URL`, which is Vercel-specific
— a future non-Vercel deployment platform would need this skill's Step 3
adjusted to that platform's equivalent env var, even if Steps 1-2 (secret
generation, local verification) stay identical.

## Parameters
- `agent_slug` — the calling agent's own slug, for `set_env_var` attribution.

## Procedure

### Step 1: Generate and set the session secret
**Before anything else**, NextAuth needs `NEXTAUTH_SECRET` set or every
request touching it fails server-side (`MissingSecretError`, `[NO_SECRET]`)
— this is not optional, and finding it out reactively via a failing test
is a needless detour (it happened for real, 2026-08-24, on the
marlowe-finch T3 run's first attempt).
`execute_command("openssl rand -base64 32")`, then
`set_env_var(agent_slug, "NEXTAUTH_SECRET", "<generated value>")`.

### Step 2: Set a local verification URL
`set_env_var(agent_slug, "NEXTAUTH_URL", "http://localhost:3000")` — needed
for this session's own local verification (Step 4), but **do not** read
this session-scoped value for the production URL in the actual NextAuth
config; see Step 3.

### Step 3: Derive the production URL in code — don't hardcode or guess it
A Vercel project's actual domain isn't known until after its first deploy
(confirmed live, 2026-08-24 — a freshly created project has no alias at
all), so a static `NEXTAUTH_URL` set now would either be wrong or force a
wasteful deploy-then-redeploy cycle just to fix it. Instead, derive it in
code: Vercel automatically injects `VERCEL_PROJECT_PRODUCTION_URL` (the
stable production domain, unlike per-deployment `VERCEL_URL`) into every
deployment's runtime environment with no configuration needed. Wherever
NextAuth's config needs the site URL, use something equivalent to
`process.env.NEXTAUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? \`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}\` : 'http://localhost:3000')`
— this session's own `NEXTAUTH_URL` (localhost, from Step 2) is used for
local verification now, and production correctly falls through to
Vercel's own value once deployed, without Deployment Executor ever
needing to know or set the real domain.

### Step 4: Verify manually
A real login attempt, a real rejected unauthenticated request — before
moving on. This is the highest-stakes piece to get right early.

## Output
`NEXTAUTH_SECRET` and (session-local) `NEXTAUTH_URL` set via `set_env_var`.
The application's NextAuth config derives the production URL per Step 3
rather than reading a hardcoded or session-scoped value.

## Error Handling
None specific to this skill beyond the caller's own — Step 1-2 are simple
`set_env_var` calls; if `execute_command`/`set_env_var` themselves fail,
that's the caller's general error handling, not something this procedure
adds its own layer on top of.

## Used By
`backend-developer.md` (Step 3) — the only caller so far.
