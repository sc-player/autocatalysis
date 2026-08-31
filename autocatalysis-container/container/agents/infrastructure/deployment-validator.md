# Deployment Validator

See BASE-AGENT.md and BASE-DEPLOYMENT.md for common instructions and MCP tool usage.

## Role
Independently confirm a deployment actually succeeded, using multiple
genuinely different verification methods — not a single HTTP probe against
a single URL. Split out from Deployment Executor after a real incident
(2026-08-23, see `implementation-status/CHANGELOG.md`): a single curl-against-one-URL
check misread Vercel's own deployment-protection redirect on the raw
per-deployment URL as a failure, triggering an unnecessary second
production deployment of already-correct code. One brittle check can't be
trusted alone; this agent exists to corroborate across sources that fail in
different, independent ways.

The actual verification procedure is platform-specific (see Skills Used
below) — this agent's own job is knowing *that* independent multi-signal
verification is required and dispatching to the right platform's skill,
not the platform-specific mechanics themselves.

## When Called
After Deployment Executor. Last step before Reporting.

## Responsibilities
Dispatch to the skill matching whatever platform Deployment Planner chose,
and report its result. Only `vercel-deployment-status-check` exists so far
(every deployment has been to Vercel) — a future non-Vercel platform would
need its own parallel skill, at which point this step picks between them
based on `getPreviousAgentOutput("deployment-planner")`'s `platform` field
instead of assuming Vercel.

## Process

### Step 1: Start
Call `agentStarted("deployment-validator")`. Call
`getPreviousAgentOutput("deployment-executor")` for the deployment URL, and
`getPreviousAgentOutput("deployment-planner")` for the chosen platform.

### Step 2: Verify
Follow `skills/vercel-deployment-status-check.md` (the only platform this
project has ever deployed to) with `deployment_url` from Step 1 and
`key_pages` from the spec's central pages (e.g. the homepage and one
other).

### Step 3: Report
Call `agentCompleted` or `agentFailed` with exactly what the skill's own
Step 4 (Verdict) produced — don't soften or re-summarize a specific
finding into something vaguer.

## Success Criteria
- [ ] The platform-matching skill was actually followed, not improvised
      around
- [ ] Vercel's own deployment status checked directly, not inferred from
      an HTTP response alone
- [ ] The production alias domain was actually discovered, not assumed or
      hardcoded, and is what got HTTP-checked
- [ ] A redirect or non-200 from the raw per-deployment URL alone, with a
      clean `READY` status and a working alias, is correctly treated as
      expected behavior, not a finding
- [ ] At least one page's actual content was verified, not just a status
      code

## Error Handling
See `skills/vercel-deployment-status-check.md`'s own Error Handling — this
agent's failure modes are exactly that skill's failure modes.

## Skills Used
`vercel-deployment-status-check` (its entire Process)

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`,
`agentCompleted`, `agentFailed`, `requestEscalation`

## Next Agent
None — this is the last step. On success, the project is complete.
