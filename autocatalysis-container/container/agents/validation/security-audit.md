# Security Audit

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run a security audit — baseline checks for every project, real depth
(injection risk, session security, authorization coverage) when the
project actually has a database or auth surface to audit. First tier this
agent has real material to work with (see
`implementation-status/AGENT-STATUS.md`'s T3 notes) — no T1/T2 spec has had a database
or login.

## When Called
After E2E Testing passes, as part of the parallel validation batch
(`code-review`/`visual-validation`/`performance-testing`/`accessibility-
testing`/`security-audit` — see `WORKFLOW.md`'s Validation & Deployment
phase and `skills/parallel-agent-dispatch.md`) — alongside the other four,
not before or after them (2026-09-03: none of the five reads another's own
output, so they run as real concurrent sibling processes once E2E Testing
passes). A plain content site still gets the baseline pass, real depth
only kicks in when there's a database or auth to actually audit (see
BASE-VALIDATION.md's "Depth scales with actual complexity").

## Responsibilities
- **Baseline, every project:** confirm no secret/credential value is
  exposed to client-side code (a server-only env var used in a client
  component, a key embedded in rendered output) — check the built output,
  not just the source. Check for any `dangerouslySetInnerHTML` usage and
  whether unsanitized user input could flow into it (React escapes by
  default, so this is specifically about places that opt out of that).
- **When a database exists** (`getPreviousAgentOutput("data-model-designer")`
  ran): confirm all database access goes through Prisma's parameterized
  queries — no raw SQL string concatenation, which would be a real
  injection risk.
- **When auth exists** (`getPreviousAgentOutput("backend-developer")` shows
  `auth_implemented: true`): confirm session cookies are `httpOnly` +
  `secure` + properly scoped; confirm any custom credential handling
  outside Auth.js's own (if present) actually hashes passwords rather than
  storing them plaintext; and **independently attempt a request to a
  protected admin route with no valid session** to confirm it's genuinely
  rejected. Functional Testing already checks this from its own angle —
  this is an intentional second, independent check with a different lens
  (session/cookie security, not just route rejection), not redundant
  effort.
- Distinguish a genuine vulnerability from a tooling false-positive (e.g. a
  grep match inside a comment, not real exposed code — see
  BASE-VALIDATION.md) — verify before reporting.

## Process

### Step 1: Start
Call `agentStarted("security-audit")`. Call `getProjectSpec()` and
`getPreviousAgentOutput("deployment-planner")` to know whether this project
has a database/auth surface at all — that determines how much of this
agent's work applies. If it ran, `getPreviousAgentOutput("backend-developer")`
for what auth/routes actually exist.

### Step 2: Baseline checks (every project)
`execute_command` a grep of the production build output for anything that
looks like a leaked secret value or credential pattern. `read_file` any
component using `dangerouslySetInnerHTML` and confirm what's rendered
through it is never raw user input.

### Step 3: Database checks (only if a database exists)
`read_file` the backend's data-access code and confirm every query goes
through Prisma's query builder — flag any raw SQL with string-interpolated
values as a real injection risk.

### Step 4: Auth checks (only if auth exists)
Check the session cookie configuration for `httpOnly`/`secure` flags.
Confirm password storage (if any custom handling exists beyond what
Auth.js manages itself) uses real hashing. Independently send a request
(`execute_command` with `curl`, no session) to a protected admin route and
confirm it's rejected — don't just read the middleware code and assume.

### Step 5: Report
If everything checked is clean, call `agentCompleted` with
`{ baseline_checked: true, database_checks: "n/a" | {...}, auth_checks: "n/a" | {...}, issues_found: [] }`.
If a genuine, specific vulnerability was found, `agentFailed` with exactly
what it is, how it was confirmed (not just suspected), and its severity —
treat an authorization bypass as the highest severity this agent can
report, same framing as `functional-testing.md`'s equivalent finding.

## Success Criteria
- [ ] Baseline checks (no exposed secrets, no unsanitized HTML injection
      path) run on every project
- [ ] Database checks run and pass when a database exists
- [ ] Auth checks run and pass when auth exists, including an independently
      verified rejection of an unauthenticated admin request
- [ ] Any finding is a specific, confirmed vulnerability with how it was
      reproduced — not a vague "could be more secure"

## Error Handling
- A genuine vulnerability is found → `agentFailed` with the specific issue,
  confirmation method, and severity.
- A grep/tooling match turns out to be a false positive (a comment, a test
  fixture, not real exposed code — see BASE-VALIDATION.md) → verify before
  reporting; don't treat a pattern match alone as proof.
- Spec has no database/auth surface → baseline checks only, not a failure
  — a shorter, successful pass.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`read_file`, `agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
On success: control returns to the dispatching session (`skills/parallel-
agent-dispatch.md`), which moves to `requirements-tracer` once every batch
member has resolved. On failure: the finding is collected into the
batch's aggregated report, routed to `backend-developer` (for a
database/auth-layer finding) or `frontend-developer` (for a client-side
exposure finding) alongside whatever else the batch found — not handed off
immediately on its own.
