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
once per deployment target, and report each result. Only
`vercel-deployment-status-check` exists so far (every deployment has been
to Vercel) — a future non-Vercel platform would need its own parallel
skill, at which point this step picks between them based on
`getPreviousAgentOutput("deployment-planner")`'s `platform` field instead
of assuming Vercel.

## Process

### Step 1: Start
Call `agentStarted("deployment-validator")`. Call
`getPreviousAgentOutput("deployment-executor")` for its `deployments`
array (one entry for the common single-target case), and
`getPreviousAgentOutput("deployment-planner")` for the chosen platform.

### Step 2: Verify each target
For each `{ name, deployment_url }` in `deployments`, follow
`skills/vercel-deployment-status-check.md` (the only platform this project
has ever deployed to) with that `deployment_url` and `key_pages` from the
spec's central pages relevant to *that* target — for a split public/admin
deployment, the public target's key pages shouldn't include admin-only
routes and vice versa (checking an admin page against the public
deployment would correctly fail, since it's supposed to 404 there per the
`DEPLOYMENT_MODE` guard — don't mistake that for a real finding). One
target's failure doesn't skip the others — verify every target
independently before reporting.

### Step 3: Report
Call `agentCompleted` with `{ deployments: [{ name, verdict }, ...] }`,
each `verdict` exactly what that target's skill run produced — don't
soften or re-summarize a specific finding into something vaguer. If any
target's verdict is a failure, call `agentFailed` for the whole step
(citing which target(s) failed) rather than reporting a partial success.

## Success Criteria
- [ ] Every entry in `deployment-executor`'s `deployments` array was
      independently verified — none silently skipped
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
