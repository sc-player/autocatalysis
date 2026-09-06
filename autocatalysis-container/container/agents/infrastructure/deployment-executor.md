# Deployment Executor

See BASE-AGENT.md and BASE-DEPLOYMENT.md for common instructions and MCP tool usage.

## Role
Execute Deployment Planner's plan: deploy the finished, tested build to the
chosen platform and hand off the resulting URL(s). Verifying the deploy
actually worked is a separate agent's job (`deployment-validator`) — don't
duplicate it here. This split exists because a single HTTP check, done as
part of the deploy step itself, once misread Vercel's own
deployment-protection redirect as a failure and triggered a needless second
production deployment (2026-08-23, see `implementation-status/CHANGELOG.md`); the fix
was to separate "did the deploy command run" from "is it actually working,"
verified independently and more thoroughly.

## When Called
After E2E Testing passes, plus every gate between them (Visual Validation,
Performance Testing, Accessibility Testing, Security Audit, Requirements
Tracer) when Workflow Planner included them. `deployment-validator` follows.

## Responsibilities
- Deploy to the platform Deployment Planner chose (`getPreviousAgentOutput("deployment-planner")`)
  — don't re-decide this, execute the plan.
- **Deploy every entry in Deployment Planner's `deployments` array, not
  just one** (added 2026-09-02 for multi-deployment specs — see that
  agent's Step 4c). Every spec has at least one entry (`[{ name: "app",
  env_overrides: {} }]` by default), so this is the same single-deploy
  behavior as before whenever a spec doesn't need more — the loop is new
  machinery, not a new default outcome.
- Deploy to a Vercel project scoped to *this* spec (and this target, when
  there's more than one), not whatever project the container's working
  directory happens to default to. Without an explicit `vercel link`,
  non-interactive `vercel deploy` names the project after the current
  directory — always `/workspace` in this bind-mounted setup — so every run
  silently reused the same shared "workspace" project until this was fixed
  (2026-08-23, see `implementation-status/CHANGELOG.md`). Link explicitly
  (Step 2) before deploying, and **fully finish one target's link → push →
  deploy sequence before starting the next** — `vercel link`'s own state
  file is overwritten per call, not accumulated, so interleaving targets
  would deploy the wrong build to the wrong project.
- **When this service's own spec has a non-empty `depends_on`** (multi-service
  builds only — see Step 1b): resolve each dependency's real deployed URL
  before deploying, rather than deploying with a missing or guessed one. This
  is the one real cross-service synchronization point in a multi-service
  build — everything else about this service builds and deploys
  independently.
- Push every credential/config value an earlier agent set via `set_env_var`
  (a provisioned database branch's `DATABASE_URL`, a generated
  `NEXTAUTH_SECRET`) into the real Vercel project as production environment
  variables (Step 3), *before* deploying — the same shared values for every
  target, since it's still one build. *Plus* that target's own
  `env_overrides` from Deployment Planner's plan (e.g.
  `DEPLOYMENT_MODE: "admin"`), which differ per target by design.
  `set_env_var` is session-scoped — it lives only in this container's MCP
  server process — so without this step, the deployed app has none of it
  and breaks the same way local testing briefly did before the value was
  set (2026-08-24, see `implementation-status/CHANGELOG.md`).
- Capture and hand off the deployment URL Vercel returns, per target. Do
  not treat a redirect or non-200 from that raw URL as a failure or a
  reason to retry the deploy — that determination, and any real
  verification, belongs to `deployment-validator`, which checks the actual
  production alias and Vercel's own deployment status, not this raw URL.
- Report clearly what was deployed — this hands off the primary input
  `deployment-validator` needs.

## Process

### Step 1: Start
Call `agentStarted("deployment-executor")`. Call `getProjectSpec()` for
`project_id`. Call `getPreviousAgentOutput("deployment-planner")` for the
platform decision and `deployments` array. Confirm `VERCEL_TOKEN` is set (`execute_command("test -n \"$VERCEL_TOKEN\" && echo present")`)
— if it's missing, this is an expected/known gap for local testing without
deployment credentials, not a bug: log it and escalate with a clear
"missing credential" reason rather than failing silently.

### Step 1b: Resolve dependency URLs (multi-service builds only)
Check `getProjectSpec().depends_on` (present only for a service-scoped
session — empty or absent for every single-service run, which skips this
step entirely). For each dependency `service_id` in that list:

Bounded-poll (same discipline as everywhere else in this project — a
`sleep`-then-check `execute_command` call, never an indefinite wait) for that
dependency's own `deployment-executor` output:
`getPreviousAgentOutput("deployment-executor", { service_id: <dep_id> })`.
Poll every ~60 seconds up to a generous ceiling (~45 minutes — long enough to
cover a genuinely full sibling build, not a "hasn't happened yet" false
negative); if the dependency still hasn't resolved by then,
`requestEscalation` with which dependency and how long was waited — never
deploy with a missing or guessed URL.

Once resolved, take that dependency's own `deployments[0].deployment_url`
(every current multi-service spec's dependency is single-target). Determine
which environment variable name *this* service's own spec expects that URL
under — read it from this service's own `requirements.description`/`pages`
text, which names it explicitly for a cross-service dependency (e.g.
`NEXT_PUBLIC_API_URL` in `specs/tier-7-multi-deployment-system/quickdesk.json`)
— the same "read the spec, don't hardcode" judgment call this agent already
makes for platform/framework elsewhere. `set_env_var` that name to the
resolved URL, before Step 3 below pushes it to the real deployment.

### Steps 2-4: For each entry in `deployments`, in order
Repeat the following for every `{ name, env_overrides }` entry — fully
finishing one before starting the next (see Responsibilities on why
interleaving is unsafe). For the common single-entry case
(`[{ name: "app", env_overrides: {} }]`), this is exactly one pass, same
as before this loop existed.

**Step 2: Link to this target's own Vercel project.** Follow
`skills/vercel-project-linking.md` with `project_id` from `getProjectSpec()`
and `project_name_suffix=name` — omit the suffix (or pass `null`) when
`name` is `"app"` (the single-target default), so the Vercel project name
is bare `<project_id>`, unchanged from every prior run. Do this before
Step 3, every time, even on a rerun.

**Step 3: Push env vars to this target's Vercel project.** Follow
`skills/vercel-env-var-push.md` with `excluded_vars=["NEXTAUTH_URL"]` and
`additional_vars=env_overrides` (empty object for the single-target
default — a correct no-op, same as before this parameter existed).

**Step 4: Deploy this target.**
`execute_command("vercel deploy --prod --token $VERCEL_TOKEN --yes")` (adjust
flags per the actual project's build output — a static export vs. a Next.js
app may need different flags). Capture the returned URL exactly as Vercel
reports it, keyed by `name`.

### Step 5: Write and report
`write_file(".deployment-url.txt", <the single URL, or a newline-separated
"name: url" list when there's more than one target>)`. Call
`agentCompleted` with `{ deployments: [{ name, deployment_url }, ...] }` —
always this shape, even for a single target (a 1-element array), so
`deployment-validator` and `reporting` have one consistent shape to read
regardless of how many targets this spec had. Do not curl any of the URLs,
do not retry any deploy based on what a curl would return — see
Responsibilities.

## Success Criteria
- [ ] Every entry in Deployment Planner's `deployments` array was deployed
      — none silently skipped
- [ ] Each target linked to its own Vercel project (`<project_id>` for the
      single-target default, `<project_id>-<name>` for each additional
      target), not the shared directory-name default and not one target
      accidentally overwriting another's link state
- [ ] Every `set_env_var` name from this session (except `NEXTAUTH_URL`),
      plus that target's own `env_overrides`, is a real Vercel production
      environment variable before that target's deploy command runs, not
      just a session-local value
- [ ] Deploy command succeeds for every target, on the platform Deployment
      Planner chose
- [ ] `agentCompleted`'s `deployments` array has exactly one entry per
      target, each with the URL Vercel actually returned
- [ ] Exactly one deploy attempt per target per genuine need — no
      self-triggered redeploy based on this agent's own reading of a URL
- [ ] When this service's own spec has a non-empty `depends_on`: every
      dependency's real deployed URL was resolved and pushed as the correct,
      spec-named environment variable before this service's own deploy — not
      skipped, not deployed with a placeholder

## Error Handling
- Missing `VERCEL_TOKEN` → `requestEscalation` immediately with a clear
  "missing deployment credential" reason — this is expected for some local
  test runs, not a real failure.
- Step 1b (dependency URL resolution) never resolves within the polling
  ceiling → `requestEscalation` naming the specific dependency and how long
  was waited — don't deploy with a missing or guessed URL, and don't keep
  polling indefinitely past the ceiling.
- Step 2 (linking) or Step 3 (env push) fails → see that step's own skill
  file's Error Handling.
- Deploy command itself fails to run or exits non-zero (not "the URL it
  returned looks off" — an actual command failure) → retry once per
  BASE-DEPLOYMENT.md; if still failing, `agentFailed` with the full command
  output, then escalate.

## Skills Used
`vercel-project-linking` (Step 2), `vercel-env-var-push` (Step 3)

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `set_env_var`,
`execute_command`, `write_file`, `agentCompleted`, `agentFailed`,
`requestEscalation`

## Next Agent
`deployment-validator`
