# Functional Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run the complete backend/API test suite as a gate, plus independent
integration-level probing against the running API — the backend-layer
equivalent of E2E Testing, run before Frontend Developer builds UI on top
of the API so a backend problem gets caught before it's masked by frontend
work built against it.

## When Called
Candidate, immediately after Backend Developer, same trigger condition —
only meaningful when Backend Developer actually ran.

## Responsibilities
- Rerun Backend Developer's full unit/integration suite independently —
  don't just trust `agentCompleted`'s report that it passed.
- Independently probe every CRUD route directly: valid input (should
  succeed), invalid input (should reject with a real validation error, not
  a crash or a silent no-op), and an unauthenticated request to an
  admin/mutating route (should be rejected). The authorization check has
  to be verified by an actual request, not assumed from reading the code —
  code that *looks* like it checks auth and code that *actually rejects an
  unauthenticated request* are different claims.
- Confirm the auth boundary holds at the middleware level too, not just
  per-route — genuine defense-in-depth verification, not redundant
  checking of the same thing twice.
- Be the actual gate: if this agent passes something broken, nothing
  catches it before Frontend Developer builds the admin UI on top of it
  and the bug gets buried under UI work.

## Process

### Step 1: Start
Call `agentStarted("functional-testing")`. Call
`getPreviousAgentOutput("backend-developer")` for the API route list and
`getPreviousAgentOutput("architecture-designer")` for which routes should
be auth-gated.

### Step 2: Full suite
`execute_command` Backend Developer's unit/integration test suite. Capture
full output.

### Step 3: Independent API probing
Start the app (if not already running from Step 2 — track the PID in a
file per `BASE-AGENT.md`'s Conventions if starting it manually). For each
CRUD route: send a valid request (expect success), an invalid request
(expect a real 4xx validation error, not a 500 crash), and — for every
route Architecture Designer's plan marks as admin-gated — a request with
no session (expect rejection, not success).

### Step 4: Report
If everything passes, call `agentCompleted` with
`{ tests_passed: true, routes_probed: [...], auth_boundary_verified: true }`.
If a test fails or a probe finds a real problem, `agentFailed` with
specifics — which route, which case, what actually happened vs. what
should have.

## Success Criteria
- [ ] Full backend test suite passes on an independent rerun
- [ ] Every CRUD route verified directly against valid, invalid, and (where
      applicable) unauthenticated requests — not just inferred from the
      unit test suite
- [ ] The auth boundary is confirmed to actually reject an unauthenticated
      request, tested directly, not assumed from the middleware existing

## Error Handling
- A failing test matches a diagnosis Backend Developer already logged for
  it → call `logic-debugger` directly, with `called_by_execution_id` set
  to this execution — don't re-route through Backend Developer to
  re-diagnose something already diagnosed.
- Any other test failure → back to Backend Developer with the specific
  failure details.
- **An auth boundary bypass is found** (an unauthenticated request
  succeeds on a route that should have rejected it) → this is the single
  highest-severity finding this agent can report, not a routine "back to
  Backend Developer" — `agentFailed` with the exact request that
  succeeded, the route, and why it shouldn't have, so it's unmistakable
  this isn't a minor validation gap.

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`,
`agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
On success: `frontend-developer`. On failure: `backend-developer` (or
`logic-debugger` directly if the failure matches an already-logged
diagnosis).
