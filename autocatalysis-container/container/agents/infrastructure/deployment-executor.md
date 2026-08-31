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
- Deploy to a Vercel project scoped to *this* spec, not whatever project the
  container's working directory happens to default to. Without an explicit
  `vercel link`, non-interactive `vercel deploy` names the project after the
  current directory — always `/workspace` in this bind-mounted setup — so
  every run silently reused the same shared "workspace" project until this
  was fixed (2026-08-23, see `implementation-status/CHANGELOG.md`). Link explicitly
  (Step 2) before deploying.
- Push every credential/config value an earlier agent set via `set_env_var`
  (a provisioned database branch's `DATABASE_URL`, a generated
  `NEXTAUTH_SECRET`) into the real Vercel project as production environment
  variables (Step 3), *before* deploying. `set_env_var` is session-scoped —
  it lives only in this container's MCP server process — so without this
  step, the deployed app has none of it and breaks the same way local
  testing briefly did before the value was set (2026-08-24, see
  `implementation-status/CHANGELOG.md`).
- Capture and hand off the deployment URL Vercel returns. Do not treat a
  redirect or non-200 from that raw URL as a failure or a reason to retry
  the deploy — that determination, and any real verification, belongs to
  `deployment-validator`, which checks the actual production alias and
  Vercel's own deployment status, not this raw URL.
- Report clearly what was deployed — this hands off the primary input
  `deployment-validator` needs.

## Process

### Step 1: Start
Call `agentStarted("deployment-executor")`. Call `getProjectSpec()` for
`project_id`. Call `getPreviousAgentOutput("deployment-planner")` for the
platform decision. Confirm `VERCEL_TOKEN` is set (`execute_command("test -n \"$VERCEL_TOKEN\" && echo present")`)
— if it's missing, this is an expected/known gap for local testing without
deployment credentials, not a bug: log it and escalate with a clear
"missing credential" reason rather than failing silently.

### Step 2: Link to this project's own Vercel project
Follow `skills/vercel-project-linking.md` with `project_id` from
`getProjectSpec()`. Do this before Step 3, every time, even on a rerun.

### Step 3: Push session-scoped env vars to the real Vercel project
Follow `skills/vercel-env-var-push.md` with `excluded_vars=["NEXTAUTH_URL"]`.

### Step 4: Deploy
`execute_command("vercel deploy --prod --token $VERCEL_TOKEN --yes")` (adjust
flags per the actual project's build output — a static export vs. a Next.js
app may need different flags). Capture the returned URL exactly as Vercel
reports it.

### Step 5: Write and report
`write_file(".deployment-url.txt", deployment_url)`. Call `agentCompleted`
with `{ deployment_url }`. Do not curl it, do not retry the deploy based on
what that curl returns — see Responsibilities.

## Success Criteria
- [ ] Linked to a Vercel project named after this spec's `project_id`, not
      the shared directory-name default
- [ ] Every `set_env_var` name from this session (except `NEXTAUTH_URL`) is
      a real Vercel production environment variable before the deploy
      command runs, not just a session-local value
- [ ] Deploy command succeeds, on the platform Deployment Planner chose
- [ ] `.deployment-url.txt` written with the URL Vercel returned
- [ ] Exactly one deploy attempt per genuine need — no self-triggered
      redeploy based on this agent's own reading of the URL

## Error Handling
- Missing `VERCEL_TOKEN` → `requestEscalation` immediately with a clear
  "missing deployment credential" reason — this is expected for some local
  test runs, not a real failure.
- Step 2 (linking) or Step 3 (env push) fails → see that step's own skill
  file's Error Handling.
- Deploy command itself fails to run or exits non-zero (not "the URL it
  returned looks off" — an actual command failure) → retry once per
  BASE-DEPLOYMENT.md; if still failing, `agentFailed` with the full command
  output, then escalate.

## Skills Used
`vercel-project-linking` (Step 2), `vercel-env-var-push` (Step 3)

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`,
`execute_command`, `write_file`, `agentCompleted`, `agentFailed`,
`requestEscalation`

## Next Agent
`deployment-validator`
