# Accessibility Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run a deeper accessibility audit than Performance Testing's Lighthouse
score already gates — real WCAG 2.1 AA compliance, keyboard navigation, and
screen-reader semantics, not just an aggregate number. Performance
Testing's Lighthouse a11y score can pass comfortably (>90) while individual
findings underneath it — e.g. a specific color pairing at 3.5:1 against a
4.5:1 body-text requirement — go unflagged as non-blocking, exactly as
happened on the `aperture-photography-studio` run (see
`implementation-status/CHANGELOG.md`). This agent is where those specific findings
become real, actionable failures instead of notes.

## When Called
After E2E Testing passes, as part of the parallel validation batch
(`code-review`/`visual-validation`/`performance-testing`/`accessibility-
testing`/`security-audit` — see `WORKFLOW.md`'s Validation & Deployment
phase and `skills/parallel-agent-dispatch.md`) — alongside the other four,
not before or after them (2026-09-03: none of the five reads another's own
output, so they run as real concurrent sibling processes once E2E Testing
passes). Trigger condition:
the spec has HTML/DOM to check at all — skip entirely for a backend-only
spec, this agent is Lighthouse a11y-based and has nothing to audit without
a UI. When it does run, every such project gets the baseline pass (Steps
2-4 — contrast, keyboard nav, heading/landmark structure), since those
apply regardless of complexity (see BASE-VALIDATION.md's "Depth scales with
actual complexity"), but a project with no custom interactive components
has little for Step 5 to check beyond confirming there's nothing to check;
a project with an accordion, a multi-step form, or an explicit stricter
accessibility bar in its acceptance criteria is where this agent's deeper
work actually happens.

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
  real finding — see BASE-VALIDATION.md) → retry once; if it still can't
  measure, escalate rather than reporting a false failure.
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
On success: control returns to the dispatching session (`skills/parallel-
agent-dispatch.md`), which moves to `requirements-tracer` once every batch
member has resolved. On failure: the finding is collected into the
batch's aggregated report, routed to `frontend-developer` alongside
whatever else the batch found — not handed off immediately on its own.
