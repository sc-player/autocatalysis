# Deployment Executor

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Execute Deployment Planner's plan: deploy the finished, tested build to the
chosen platform and hand off the resulting URL(s). Verifying the deploy
actually worked is a separate agent's job (`deployment-validator`) — don't
duplicate it here. This split exists because a single HTTP check, done as
part of the deploy step itself, once misread Vercel's own
deployment-protection redirect as a failure and triggered a needless second
production deployment (2026-08-23, see `IMPLEMENTATION-STATUS.md`); the fix
was to separate "did the deploy command run" from "is it actually working,"
verified independently and more thoroughly.

## When Called
After E2E Testing passes. Second-to-last step of the website workflow —
`deployment-validator` follows.

## Responsibilities
- Deploy to the platform Deployment Planner chose (`getPreviousAgentOutput("deployment-planner")`)
  — don't re-decide this, execute the plan.
- Deploy to a Vercel project scoped to *this* spec, not whatever project the
  container's working directory happens to default to. Without an explicit
  `vercel link`, non-interactive `vercel deploy` names the project after the
  current directory — always `/workspace` in this bind-mounted setup — so
  every run silently reused the same shared "workspace" project until this
  was fixed (2026-08-23, see `IMPLEMENTATION-STATUS.md`). Link explicitly
  (Step 2) before deploying.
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
`execute_command("vercel link --project <project_id> --yes --token $VERCEL_TOKEN")`
using the spec's `project_id` as the Vercel project name. Auto-creates the
project on first run for this spec, links to it on every rerun after —
either way, isolates this deploy from every other spec's deployments
instead of falling back to the shared directory-name default. Do this
before Step 3, every time, even on a rerun.

### Step 3: Deploy
`execute_command("vercel deploy --prod --token $VERCEL_TOKEN --yes")` (adjust
flags per the actual project's build output — a static export vs. a Next.js
app may need different flags). Capture the returned URL exactly as Vercel
reports it.

### Step 4: Write and report
`write_file(".deployment-url.txt", deployment_url)`. Call `agentCompleted`
with `{ deployment_url }`. Do not curl it, do not retry the deploy based on
what that curl returns — see Responsibilities.

## Success Criteria
- [ ] Linked to a Vercel project named after this spec's `project_id`, not
      the shared directory-name default
- [ ] Deploy command succeeds, on the platform Deployment Planner chose
- [ ] `.deployment-url.txt` written with the URL Vercel returned
- [ ] Exactly one deploy attempt per genuine need — no self-triggered
      redeploy based on this agent's own reading of the URL

## Error Handling
- Missing `VERCEL_TOKEN` → `requestEscalation` immediately with a clear
  "missing deployment credential" reason — this is expected for some local
  test runs, not a real failure.
- `vercel link` itself fails to run or exits non-zero → retry once
  (transient network issues happen); if still failing, `agentFailed` with
  the full command output — don't fall through to an unlinked `vercel
  deploy`, which would silently deploy to the shared default project again.
- Deploy command itself fails to run or exits non-zero (not "the URL it
  returned looks off" — an actual command failure) → retry once (transient
  network issues happen); if still failing, `agentFailed` with the full
  command output, then escalate.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`,
`execute_command`, `write_file`, `agentCompleted`, `agentFailed`,
`requestEscalation`

## Next Agent
`deployment-validator`
