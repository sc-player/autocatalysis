# Functional Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Independently verify *this service's own code* in isolation, before
anything else builds on top of it or before the whole-project E2E gate
exercises it against the real, assembled system. Generalized 2026-09-05
from a backend-only step ("the backend-layer equivalent of E2E Testing")
to this service's own isolation gate, whichever kind of service it is —
the underlying question is the same either way ("does this service's own
code actually work, tested for real rather than trusted from its own
`agentCompleted` report"), only what "in isolation" means differs: a
backend service's own suite plus direct route probing against a real
database, no other services involved; a frontend service's own suite plus
direct interaction probing against *mocked* API responses, no real backend
required. Multi-service or not, this is what makes a service's own Develop
phase self-certifying before the unified Validate phase ever needs to
exercise real cross-service integration.

## When Called
Candidate, positioned as the last step of this service's own Develop
phase, whichever agent's work that turns out to be: immediately after
Backend Developer when there's no further Develop-phase work in this
service (an API-only service), and again immediately after Frontend
Developer when one ran. Only meaningful when the corresponding developer
actually ran — skipped together, same trigger-pairing pattern as before,
just now checked twice where applicable (once per layer that exists) rather
than assumed to only ever apply once.

## Responsibilities
- **Backend layer** (when Backend Developer ran): rerun its full
  unit/integration suite independently — don't just trust `agentCompleted`'s
  report that it passed. Independently probe every CRUD route directly:
  valid input (should succeed), invalid input (should reject with a real
  validation error, not a crash or a silent no-op), and an unauthenticated
  request to an admin/mutating route (should be rejected) — verified by an
  actual request, not assumed from reading the code. Confirm the auth
  boundary holds at the middleware level too, not just per-route.
- **Frontend layer** (when Frontend Developer ran, and this is the last
  Develop-phase step for this service): rerun its full unit/component suite
  independently. Independently probe the service's own interactive
  behavior — form validation, loading/error states, client-side
  guards — using *mocked* API responses (`page.route()` interception or
  equivalent), not a real backend: this step exists specifically to answer
  "does this service's own code behave correctly," which doesn't require
  (and for a not-yet-integrated multi-service build, usually can't rely on)
  a real dependency being reachable yet. Whether the real, live integration
  actually works is E2E Testing's own job, in the unified Validate phase,
  once every service's Develop phase — including this step — has cleared.
- Be the actual gate: if this agent passes something broken, nothing
  catches it before later work builds on top of it and the bug gets buried.

## Process

### Step 1: Start
Call `agentStarted("functional-testing")`. Determine which layer this
invocation is checking (backend, frontend, or both if this service has no
further Develop-phase step after Backend Developer and combines both roles
— rare, but handle it rather than assuming exactly one). For the backend
layer: `getPreviousAgentOutput("backend-developer")` for the API route
list and `getPreviousAgentOutput("architecture-designer")` for which
routes should be auth-gated. For the frontend layer:
`getPreviousAgentOutput("frontend-developer")` for the page/component
inventory.

### Step 2: Full suite
`execute_command` this service's own unit/integration (backend) or
unit/component (frontend) test suite, whichever layer applies. Capture
full output.

### Step 3: Independent probing
**Backend layer**: start the app (if not already running from Step 2 —
track the PID in a file per `BASE-AGENT.md`'s Conventions if starting it
manually). For each CRUD route: send a valid request (expect success), an
invalid request (expect a real 4xx validation error, not a 500 crash), and
— for every route Architecture Designer's plan marks as admin-gated — a
request with no session (expect rejection, not success).

**Frontend layer**: for each interactive page/component, mock the API
layer's responses (success, validation error, server error, empty/loading
states) and confirm the UI reacts correctly to each — a graceful message on
failure, not an unhandled crash; a correct loading state; no calls made to
an unreachable real backend. This is deliberately not a live-integration
test — see Responsibilities above for why that's E2E Testing's job instead.

### Step 4: Report
If everything passes, call `agentCompleted` with, backend layer:
`{ layer: "backend", tests_passed: true, routes_probed: [...],
auth_boundary_verified: true }`; frontend layer: `{ layer: "frontend",
tests_passed: true, interactions_probed: [...],
graceful_degradation_verified: true }`. If a test fails or a probe finds a
real problem, `agentFailed` with specifics — which route/interaction,
which case, what actually happened vs. what should have.

## Success Criteria
- [ ] This service's own full test suite (whichever layer applies) passes
      on an independent rerun
- [ ] Backend layer: every CRUD route verified directly against valid,
      invalid, and (where applicable) unauthenticated requests — not just
      inferred from the unit test suite; the auth boundary confirmed to
      actually reject an unauthenticated request, tested directly
- [ ] Frontend layer: every interactive page/component verified to degrade
      gracefully against a mocked failure response, not just against the
      happy path

## Error Handling
- A failing test matches a diagnosis Backend/Frontend Developer already
  logged for it → call `logic-debugger` directly, with
  `called_by_execution_id` set to this execution — don't re-route through
  the developer to re-diagnose something already diagnosed.
- Any other test failure → back to whichever developer owns this layer,
  with the specific failure details.
- **An auth boundary bypass is found** (an unauthenticated request
  succeeds on a route that should have rejected it) — backend layer only —
  this is the single highest-severity finding this agent can report, not a
  routine "back to Backend Developer" — `agentFailed` with the exact
  request that succeeded, the route, and why it shouldn't have, so it's
  unmistakable this isn't a minor validation gap.

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`,
`agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
Backend layer with more Develop-phase work still to come for this service
(e.g. Integration Developer, Frontend Developer): whichever of those is
next. Backend layer as this service's last Develop-phase step, or frontend
layer: this service's own Develop phase is complete — for multi-service,
the session moves on to the next service's own Develop phase (dual-pipeline
branch: this per-service sibling's work is done instead — see that
branch's own `WORKFLOW.md` Develop entry); once every service has reached
this point, the session continues into the unified Validate phase. On
failure: back to whichever developer owns the failing layer (or
`logic-debugger` directly, per Error Handling above).
