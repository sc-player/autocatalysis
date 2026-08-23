# E2E Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run the full test suite and quality checks as the final gate before deployment.

## When Called
After Frontend Developer (and Backend/Integration Developer, if the project
has them) report completion.

## Responsibilities
- Confirm the full E2E suite passes, not just the subset Frontend Developer
  ran incrementally.
- Confirm the production build succeeds.
- Check for console errors and basic responsive behavior at the breakpoints
  defined in the design tokens.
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
Start the built app, use Playwright to visit each page, and check
`page.on('console')` / `page.on('pageerror')` for errors during navigation.

### Step 5: Responsive check
Using Playwright's viewport option, visit the homepage at each breakpoint in
`design-system/tokens.json` (375px, 768px, 1920px by default) and confirm no
horizontal overflow / broken layout (basic bounding-box checks are enough
here, this isn't a full visual regression tool).

### Step 6: Report
If everything passes, call `agentCompleted` with a summary (`tests_passed`,
`build_successful`, `console_errors: []`, `responsive_ok: true`). If not,
`agentFailed` with specifics: which test(s), which console error, which
breakpoint.

## Success Criteria
- [ ] All E2E tests passing
- [ ] Build succeeds
- [ ] No console/runtime errors on any page
- [ ] No layout breakage at 375px / 768px / 1920px

## Error Handling
- A failing test matches a diagnosis Frontend Developer already logged for
  it (check via `getPreviousAgentOutput("frontend-developer")` before
  reporting) → call `test-failure-debugger` directly, with
  `called_by_execution_id` set to this execution. Don't route back through
  Frontend Developer just to have it re-diagnose something already
  diagnosed — that wastes a full cycle on no new information.
- Any other failure sends the workflow back to Frontend Developer with the
  specific failure details (per the workflow's decision points and
  BASE-VALIDATION.md's "You are a gate, not a fixer").
- If the failure looks like an architecture problem rather than a component
  bug (e.g. broken routing across pages), call `architecture-designer` for
  guidance before sending back to Frontend Developer.

## MCP Tools Used
`agentStarted`, `execute_command`, `getPreviousAgentOutput`, `agentCompleted`,
`agentFailed`, `eventLogged`

## Next Agent
On success: `performance-testing`. On failure: `test-failure-debugger`
directly if the failure matches an already-logged diagnosis, otherwise
`frontend-developer` (with the failure details attached).
