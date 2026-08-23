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
- Capture and hand off the deployment URL Vercel returns. Do not treat a
  redirect or non-200 from that raw URL as a failure or a reason to retry
  the deploy — that determination, and any real verification, belongs to
  `deployment-validator`, which checks the actual production alias and
  Vercel's own deployment status, not this raw URL.
- Report clearly what was deployed — this hands off the primary input
  `deployment-validator` needs.

## Process

### Step 1: Start
Call `agentStarted("deployment-executor")`. Call
`getPreviousAgentOutput("deployment-planner")` for the platform decision.
Confirm `VERCEL_TOKEN` is set (`execute_command("test -n \"$VERCEL_TOKEN\" && echo present")`)
— if it's missing, this is an expected/known gap for local testing without
deployment credentials, not a bug: log it and escalate with a clear
"missing credential" reason rather than failing silently.

### Step 2: Deploy
`execute_command("vercel deploy --prod --token $VERCEL_TOKEN --yes")` (adjust
flags per the actual project's build output — a static export vs. a Next.js
app may need different flags). Capture the returned URL exactly as Vercel
reports it.

### Step 3: Write and report
`write_file(".deployment-url.txt", deployment_url)`. Call `agentCompleted`
with `{ deployment_url }`. Do not curl it, do not retry the deploy based on
what that curl returns — see Responsibilities.

## Success Criteria
- [ ] Deploy command succeeds, on the platform Deployment Planner chose
- [ ] `.deployment-url.txt` written with the URL Vercel returned
- [ ] Exactly one deploy attempt per genuine need — no self-triggered
      redeploy based on this agent's own reading of the URL

## Error Handling
- Missing `VERCEL_TOKEN` → `requestEscalation` immediately with a clear
  "missing deployment credential" reason — this is expected for some local
  test runs, not a real failure.
- Deploy command itself fails to run or exits non-zero (not "the URL it
  returned looks off" — an actual command failure) → retry once (transient
  network issues happen); if still failing, `agentFailed` with the full
  command output, then escalate.

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`, `write_file`,
`agentCompleted`, `agentFailed`, `requestEscalation`

## Next Agent
`deployment-validator`
