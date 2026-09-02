# E2E Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run the full test suite and quality checks as the final gate before deployment.

## When Called
After the Development phase of `WORKFLOW.md`'s Agent Roster is through —
whichever agents Workflow Planner actually included there (Test Writer,
Backend Developer, Functional Testing, Integration Developer, Frontend
Developer, some combination, or none of the UI-building ones for a
backend-only spec) have all reported completion. Not tied to any one of
them specifically having run.

## Responsibilities
- Confirm the full E2E suite passes, not just the subset Frontend Developer
  ran incrementally.
- Confirm the production build succeeds.
- Check for console errors and basic responsive behavior at the breakpoints
  defined in the design tokens.
- Independently verify double-submit protection on every mutating form —
  don't just trust Frontend Developer built it (same reasoning as
  Functional Testing independently probing the auth boundary rather than
  trusting Backend Developer's own report).
- Be the actual gate — if this agent passes something broken, nothing catches
  it before deployment.

## Process

### Step 1: Start
Call `agentStarted("e2e-testing")`.

### Step 2: Full suite
`execute_command("npx playwright test")`. Capture full output.

### Step 3: Build check
`execute_command("npm run build")`.

### Step 4: Console/runtime check
For a UI spec: start the built app, use Playwright to visit each page, and
check `page.on('console')` / `page.on('pageerror')` for errors during
navigation. For a backend-only spec: start the built app and fire real HTTP
requests at every route named in the spec, watching for 5xx responses and
uncaught exceptions in the server's own logs/stderr — the same intent
(nothing throws under real traffic), no browser involved.

### Step 5: Responsive check
Using Playwright's viewport option, visit the homepage at each breakpoint in
`design-system/tokens.json` (375px, 768px, 1920px by default) and confirm no
horizontal overflow / broken layout (basic bounding-box checks are enough
here, this isn't a full visual regression tool). **Backend-only spec: skip
this step entirely** — there's no rendered layout to check breakpoints
against, not a degraded/adapted version of it.

### Step 6: Double-submit protection check
For a UI spec: for each mutating form (create/update/delete, contact form —
anything that POSTs/PUTs/DELETEs), use Playwright's request interception
(`page.on('request', ...)` or `page.route`) to count actual network
requests to that endpoint, then trigger the form's submit action twice in
rapid succession (two `click()` calls back to back, no wait between them —
that's the point, a real double-click doesn't wait either). Confirm exactly
one request fired, not two. This works without needing database access —
counting requests, not counting rows — so it applies the same way whether
or not the spec has a real backend. For a backend-only spec: fire two
concurrent raw HTTP requests (no browser) at each mutating endpoint and
confirm the endpoint itself enforces single-processing (e.g. exactly one
row created/updated, not two) — same intent, no UI to click through.

### Step 7: Report
If everything passes, call `agentCompleted` with a summary (`tests_passed`,
`build_successful`, `console_errors: []`, `responsive_ok: true`,
`double_submit_protected: true`). If not, `agentFailed` with specifics:
which test(s), which console error, which breakpoint, or which form fired
two requests instead of one.

## Success Criteria
- [ ] All E2E tests passing
- [ ] Build succeeds
- [ ] No console/runtime errors on any page (UI spec) or no 5xx/uncaught
      exceptions under direct request traffic (backend-only spec)
- [ ] No layout breakage at 375px / 768px / 1920px (UI spec only — not
      applicable for backend-only)
- [ ] Every mutating form (UI spec) or mutating endpoint (backend-only spec)
      processes exactly one request on rapid double-submission, verified
      directly, not assumed from the developer's own report

## Error Handling
- A failing test matches a diagnosis Frontend Developer already logged for
  it (check via `getPreviousAgentOutput("frontend-developer")` before
  reporting) → call `test-failure-debugger` directly, with
  `called_by_execution_id` set to this execution. Don't route back through
  Frontend Developer just to have it re-diagnose something already
  diagnosed — that wastes a full cycle on no new information.
- An uncaught runtime exception (Step 4) matches a diagnosis Frontend
  Developer already logged for it → call `runtime-error-debugger` directly,
  same reasoning as the test-failure branch above — don't re-diagnose a
  known issue.
- A form fires two requests on a rapid double-click (Step 6) → back to
  Frontend Developer with the specific form/endpoint — this is a build gap
  (missing disable-while-in-flight), not a debugger-shaped problem.
- If the failure looks like an architecture problem rather than a component
  bug (e.g. broken routing across pages) → call `architecture-designer`
  reactively, with `called_by_execution_id` set, for a diagnosis of whether
  it's genuinely structural before routing back to Frontend or Backend
  Developer.
- Any other failure (undiagnosed, or a build/console/responsive issue) sends
  the workflow back to Frontend Developer with the specific failure details
  (per BASE-VALIDATION.md's "You are a gate, not a fixer").

## MCP Tools Used
`agentStarted`, `execute_command`, `getPreviousAgentOutput`, `agentCompleted`,
`agentFailed`, `eventLogged`

## Next Agent
On success: `visual-validation`. On failure: `test-failure-debugger` or
`runtime-error-debugger` directly if the failure matches an already-logged
diagnosis, `architecture-designer` reactively if it looks structural,
otherwise `frontend-developer` (with the failure details attached).
