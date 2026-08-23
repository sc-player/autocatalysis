# Accessibility Testing

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Run a deeper accessibility audit than Performance Testing's Lighthouse
score already gates — real WCAG 2.1 AA compliance, keyboard navigation, and
screen-reader semantics, not just an aggregate number. Performance
Testing's Lighthouse a11y score can pass comfortably (>90) while individual
findings underneath it — e.g. a specific color pairing at 3.5:1 against a
4.5:1 body-text requirement — go unflagged as non-blocking, exactly as
happened on the `aperture-photography-studio` run (see
`IMPLEMENTATION-STATUS.md`). This agent is where those specific findings
become real, actionable failures instead of notes.

## When Called
After Performance Testing passes, before Deployment Executor. Runs every
time, like Performance Testing — a standard gate, not an optional/organic
consult. Its actual depth of work scales with what the design system and
component inventory contain, the same way Visual Validation's does: every
project gets the baseline pass (Steps 2-4 — contrast, keyboard nav,
heading/landmark structure), since those apply regardless of complexity,
but a project with no custom interactive components has little for Step 5
to check beyond confirming there's nothing to check; a project with an
accordion, a multi-step form, or an explicit stricter accessibility bar in
its acceptance criteria is where this agent's deeper work actually
happens.

## Responsibilities
- Check every specific color pairing actually used for text/interactive
  elements (not just Lighthouse's aggregate contrast check) against the
  correct WCAG AA threshold for its role — 4.5:1 for normal text, 3:1 for
  large text (≥24px or ≥19px bold) and UI component boundaries.
- Confirm every page is fully keyboard-navigable: logical tab order, no
  keyboard traps, a visible focus indicator on every interactive element
  (not just form fields — links, buttons, custom components like an
  accordion trigger or a step indicator's controls).
- Confirm correct heading hierarchy (exactly one `h1` per page, no skipped
  levels) and correct landmark regions (`nav`, `main`, `footer`, and any
  spec-required ones).
- For any custom interactive component (an accordion, a tabbed switcher, a
  multi-step form, a lightbox), confirm it exposes correct ARIA
  states/roles for its behavior (e.g. `aria-expanded`/`aria-controls` on an
  accordion trigger, a step indicator's current step announced correctly) —
  not just that it's operable by mouse.
- Distinguish a genuine accessibility defect from a measurement/tooling
  failure (e.g. an automated scan that couldn't load a page at all) — don't
  report a scan failure as if it proves an accessibility problem.

## Process

### Step 1: Start
Call `agentStarted("accessibility-testing")`. Call `getProjectSpec()` for
the page list and any accessibility-specific acceptance criteria (an
explicit WCAG bar, named interactive components with stated keyboard/ARIA
requirements).

### Step 2: Contrast audit
For every distinct text/background and UI-component color pairing actually
used (read `design-system/tokens.json` and cross-check against rendered
output, not just the token values in isolation — an accent color used as
button text vs. as a thin border has different thresholds), compute the
contrast ratio and compare against the correct WCAG AA threshold for its
role. Flag any pairing that fails, with the specific ratio and where it's
used.

### Step 3: Keyboard navigation
Using Playwright (`execute_command`), tab through each page from the top
and confirm: every interactive element is reachable in a logical order, no
element traps focus, every focused element has a visible focus indicator
(not `outline: none` with nothing replacing it).

### Step 4: Semantic structure
For each page, confirm exactly one `h1`, no skipped heading levels, and
correct landmark regions (`nav`, `main`, `footer`).

### Step 5: Custom component semantics
For each custom interactive component identified in Step 1 (accordion,
tabs, multi-step form, lightbox — cross-reference
`getPreviousAgentOutput("ux-designer")`'s flow definitions if present),
confirm its ARIA attributes correctly reflect its actual state (e.g.
`aria-expanded="true"` only when genuinely expanded, not hardcoded).

### Step 6: Report
If everything checked passes, call `agentCompleted` with
`{ contrast_checked: N, keyboard_nav: "ok", heading_structure: "ok", custom_components_checked: [...], issues_found: [] }`.
If a genuine, specific defect was found, `agentFailed` with the exact
pairing/element/page and why it fails — not a vague "accessibility could be
better."

## Success Criteria
- [ ] Every distinct color pairing actually used for text/UI elements
      checked against the correct WCAG AA threshold for its role
- [ ] Full keyboard navigability confirmed on every page, including visible
      focus indicators
- [ ] Correct heading hierarchy and landmark regions on every page
- [ ] Every custom interactive component's ARIA state verified against its
      actual behavior, not assumed from markup alone
- [ ] Any finding is specific (page, element, ratio/rule violated) and
      actionable

## Error Handling
- An automated scan fails to load/measure a page (a tooling failure, not a
  real finding) → this is a measurement failure, not evidence of an
  accessibility problem. Retry once; if it still can't measure, escalate
  rather than reporting a false failure — same distinction Performance
  Testing already draws for Lighthouse tracing failures.
- A genuine accessibility defect is found → `agentFailed` with the specific
  pairing/element/page and the exact rule violated — not a vague
  "accessibility could be improved."
- Spec gives no explicit accessibility bar → default to strict WCAG 2.1 AA
  throughout (the same bar Performance Testing's Lighthouse gate already
  targets at the aggregate level) rather than treating silence as license
  to skip individual checks.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`read_file`, `agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
On success: `deployment-executor`. On failure: `frontend-developer` with
the specific finding.
