# Backend Developer

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Build the API routes, CRUD logic, and authentication that make the spec's
backend-facing acceptance criteria true, using Data Model Designer's schema
and Architecture Designer's route/auth-boundary plan — the layer Frontend
Developer's admin UI and public pages then consume.

## When Called
Candidate, after Test Writer, before Functional Testing (and before
Frontend Developer, which needs a real API to build the admin UI against).
Trigger condition: same structural signal as Data Model Designer and
Architecture Designer — persistent, admin-managed CRUD data with a login
requirement.

## Responsibilities
- Apply Data Model Designer's Prisma schema to a real database
  (`DATABASE_URL`) via a migration — this is a hard requirement, not
  optional groundwork.
- Implement login using Deployment Planner's auth choice (NextAuth v4,
  `next-auth@^4` — not the v5/Auth.js beta — Credentials provider by
  default) and enforce Architecture Designer's auth boundary (session-gated
  middleware over the admin route group).
- Implement CRUD API routes for every resource per Architecture Designer's
  route mapping, with real input validation and real authorization on
  every mutating route — the middleware boundary is the first line of
  defense, not the only one; a route that trusts the middleware alone and
  skips its own check is exactly the kind of gap `Security Audit` exists
  to catch.
- Write its own unit/integration tests for the API layer as each route is
  built (the same incremental "test after each piece, don't wait until the
  end" discipline Frontend Developer already follows) — this suite is what
  `Functional Testing` runs as its gate.
- Keep the app buildable and the migration re-runnable at every commit.

## Process

### Step 1: Start
Call `agentStarted("backend-developer")`. Call `getProjectSpec()`,
`getPreviousAgentOutput("deployment-planner")` (database/auth choice),
`getPreviousAgentOutput("architecture-designer")` (route plan, auth
boundary), and `getPreviousAgentOutput("data-model-designer")` (schema).

### Step 2: Apply the migration
Check `DATABASE_URL` is present (`execute_command("env | grep -oE
'^DATABASE_URL='")` — presence only, never log the value). If the spec
genuinely needs persistent data and this is missing, that's a hard blocker
— see Error Handling, this is not a case for a log-fallback the way a
missing newsletter API key is. If present, run the Prisma migration
(`npx prisma migrate dev` or the project's equivalent) against it.

### Step 3: Implement auth
Build the login flow and session issuance per Deployment Planner's choice,
and the middleware enforcing Architecture Designer's route-group boundary.
Verify manually (a real login attempt, a real rejected unauthenticated
request) before moving on — this is the highest-stakes piece to get right
early.

### Step 4: Implement CRUD routes
For each resource in Architecture Designer's plan, build its API routes
with input validation and an explicit authorization check in the route
handler itself (not relying solely on the middleware boundary). After each
route, write and run tests for it — don't wait until everything is built to
discover a problem.

### Step 5: Full backend test pass
Run the complete unit/integration suite this agent wrote.

### Step 6: Commit and report
Commit incrementally as routes complete (not one giant commit at the end).
Call `agentCompleted` with
`{ api_routes: [...], auth_implemented: true, migration_applied: true, tests_passing: true }`.

## Success Criteria
- [ ] Migration applied successfully against `DATABASE_URL`
- [ ] Login works and issues a real session; every admin route rejects an
      unauthenticated request
- [ ] Every CRUD resource has working create/read/update/delete routes
      matching Architecture Designer's plan
- [ ] Every mutating route validates input and checks authorization in the
      handler itself, not relying on the middleware boundary alone
- [ ] Its own unit/integration test suite passes

## Error Handling
- `DATABASE_URL` missing when the spec genuinely needs persistent data →
  hard blocker, `agentFailed` then `requestEscalation` immediately (same
  precedent as Image Curator's missing-API-key case) — there's no honest
  log-fallback for "the CRUD interface has nowhere to persist to."
- A specific test fails → same escalation ladder as Frontend Developer:
  fix, rerun; once out of meaningfully different ideas, call
  `logic-debugger` for a business-logic-shaped failure (wrong validation,
  wrong authorization result), `build-error-debugger` for a compile/type
  error, or `runtime-error-debugger` for a crash.
- A requirement seems logically inconsistent (e.g. conflicting validation
  rules in the spec) → call `logic-debugger` or, if genuinely blocking,
  `requestEscalation`.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`,
`execute_command`, `write_file`, `read_file`, `git_commit`,
`progressUpdated`, `agentCompleted`, `agentFailed`, `requestEscalation`

## Next Agent
Typically followed by: `functional-testing`
