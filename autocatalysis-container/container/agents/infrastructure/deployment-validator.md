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
After Deployment Executor. First step of Report — 2026-09-05, always
unified, one invocation for the whole project even when Deploy itself
dispatched per-service (multi-service): this is the production smoke test
a real team would run against the whole assembled system, not N separate
per-service checks plus a bolted-on cross-service check.

## Responsibilities
Dispatch to the skill matching whatever platform Deployment Planner chose,
once per deployment target, per service, and report each result. Only
`vercel-deployment-status-check` exists so far (every deployment has been
to Vercel) — a future non-Vercel platform would need its own parallel
skill, at which point this step picks between them based on
`getPreviousAgentOutput("deployment-planner")`'s `platform` field instead
of assuming Vercel. **Multi-service**: also confirm every `depends_on` edge
holds against the *real deployed* instances, not just the local
pre-deployment check E2E Testing already ran — a dependent service's live
production instance actually reaching its dependency's live production
instance is the one thing nothing before this step could have verified
(local dev and production aren't guaranteed identical).

## Process

### Step 1: Start
Call `agentStarted("deployment-validator")`. Single-service: call
`getPreviousAgentOutput("deployment-executor")` for its `deployments` array
(one entry for the common single-target case), and
`getPreviousAgentOutput("deployment-planner")` for the chosen platform.
Multi-service: call `getProjectSpec()` unscoped for `services[]`, then for
each service, `getPreviousAgentOutput("deployment-executor", { service_id })`
for its own `deployments` array.

### Step 2: Verify each target
For each `{ name, deployment_url }` in `deployments` (every service's, for
multi-service), follow `skills/vercel-deployment-status-check.md` (the
only platform this project has ever deployed to) with that `deployment_url`
and `key_pages` from that service's own central pages — for a split
public/admin deployment, the public target's key pages shouldn't include
admin-only routes and vice versa (checking an admin page against the
public deployment would correctly fail, since it's supposed to 404 there
per the `DEPLOYMENT_MODE` guard — don't mistake that for a real finding).
One target's failure doesn't skip the others — verify every target
independently before reporting.

### Step 2b: Verify cross-service integration (multi-service only)
For each service with a non-empty `depends_on`, fire a real request from
somewhere that can reach the internet (not `execute_command` inside this
container, unless it has real outbound network access to the deployed
URLs — confirm this first rather than assuming) exercising the actual
client code path that calls the dependency, against both services' *real
deployed* URLs. Confirm the same success this service's own local
pre-deployment E2E check already saw, now against production — this is
specifically checking for an environment difference (a CORS allowlist that
only includes `localhost`, an env var that didn't carry over to the
deployed environment), not re-testing logic already covered.

### Step 3: Report
Call `agentCompleted` with, single-service: `{ deployments: [{ name,
verdict }, ...] }`; multi-service: `{ services: [{ service_id, deployments:
[{ name, verdict }, ...] }, ...], cross_service_integration: [{ service_id,
depends_on_id, verdict }, ...] }` — each `verdict` exactly what that
target's skill run (or Step 2b's own check) produced — don't soften or
re-summarize a specific finding into something vaguer. If any target's or
cross-service edge's verdict is a failure, call `agentFailed` for the whole
step (citing which target(s)/edge(s) failed) rather than reporting a
partial success.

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
`customer-report`, then `reporting` — the rest of the unified Report phase.
On failure: whichever service's own deployment-executor or developer owns
the failing target/edge.
