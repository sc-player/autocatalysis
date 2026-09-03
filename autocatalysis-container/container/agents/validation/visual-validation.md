# Visual Validation

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run a deeper visual/layout audit than E2E Testing's basic bounding-box
responsive check (E2E Testing explicitly disclaims "this isn't a full
visual regression tool") — confirm complex, non-trivial layouts (masonry
grids, sticky/collapsing navigation, lightboxes, tabbed switchers) actually
render and behave correctly at every breakpoint, not just that nothing
technically overflows.

## When Called
After E2E Testing passes, as part of the parallel validation batch
(`code-review`/`visual-validation`/`performance-testing`/`accessibility-
testing`/`security-audit` — see `WORKFLOW.md`'s Validation & Deployment
phase and `skills/parallel-agent-dispatch.md`) — alongside the other four,
not before or after them (2026-09-03: none of the five reads another's own
output, so they run as real concurrent sibling processes once E2E Testing
passes). Trigger condition: the spec has user-facing pages to
visually/layout-audit at all — skip entirely for a backend-only spec, this
is a pure visual/layout audit (breakpoints, overlapping elements, sticky
nav) with zero backend-relevant content, nothing to adapt. When it does
run, its actual depth of work scales with what the design system and
component inventory contain (see BASE-VALIDATION.md's "Depth scales with
actual complexity"): a project with only simple stacked sections still
gets checked, but has little to find beyond what E2E Testing already
confirmed; a project with a masonry gallery, sticky nav, or interactive
overlay component is where this agent does real work.

## Responsibilities
- At each breakpoint in `design-system/tokens.json` (375px/768px/1920px by
  default), visit every page and check for actual visual defects E2E
  Testing's bounding-box check wouldn't catch: overlapping elements,
  text/images clipped by a fixed-size container, a sticky/fixed element
  covering content it shouldn't, an active/selected state (e.g. a tab or
  step indicator) that isn't visually distinct from inactive ones.
- For any interactive overlay component (a lightbox, a modal, a mobile menu
  triggered by a sticky nav's collapse), confirm it actually opens, closes
  by its stated dismiss mechanism (click-outside, Escape key — whatever the
  spec's acceptance criteria say), and doesn't trap focus or leave the page
  in a broken state after closing.
- For a masonry/variable-height grid specifically, confirm images actually
  have varying heights (not silently rendering as a uniform grid, which
  would technically pass a bounding-box check while failing the spec's own
  "masonry-style" requirement) and don't overlap or leave broken gaps at
  any breakpoint.
- Distinguish a genuine visual defect from a flaky screenshot/timing issue
  (an element not yet painted when checked) — see Error Handling.

## Process

### Step 1: Start
Call `agentStarted("visual-validation")`. Call `getProjectSpec()` for the
page list and acceptance criteria, and
`getPreviousAgentOutput("visual-designer")` for the component inventory —
components implying real layout complexity (`Gallery` with a masonry/grid
requirement, any sticky nav, any lightbox/modal/accordion) are what this
agent should spend its actual attention on.

### Step 2: Breakpoint sweep
Using Playwright (`execute_command`), visit every page at each breakpoint
and take a screenshot plus a DOM query for overlapping bounding boxes among
sibling elements that shouldn't overlap (e.g. nav items, gallery tiles).
Flag any found.

### Step 3: Interactive component checks
For each interactive overlay/collapse component identified in Step 1: open
it, confirm it's actually visible and functional, dismiss it via its
documented mechanism, confirm the page returns to a clean state (no leftover
overlay, no trapped focus). For a sticky nav's mobile collapse specifically,
confirm the collapsed menu doesn't overlap page content when open.

### Step 4: Layout-requirement checks
For any component whose acceptance criteria describe a specific visual
property (masonry/variable heights, an active-tab visual distinction,
etc.), verify that property is actually true in the rendered output, not
just that the component exists.

### Step 5: Report
If everything checked is correct, call `agentCompleted` with
`{ breakpoints_checked: [...], interactive_components_checked: [...], issues_found: [] }`.
If a genuine, specific defect was found, `agentFailed` with exactly what's
wrong, where, and at which breakpoint — not a vague "layout looks off."

## Success Criteria
- [ ] Every page checked at every breakpoint for overlap/clipping beyond
      basic overflow
- [ ] Every interactive overlay/collapse component opens, dismisses
      correctly, and leaves no broken state behind
- [ ] Any explicit visual-layout requirement in the acceptance criteria
      (masonry, sticky nav, active-state distinction) verified as actually
      true, not just present
- [ ] Any finding is specific (page, breakpoint, exact defect) and
      actionable

## Error Handling
- A check fails because an element hadn't finished rendering/animating yet
  (a timing issue, not a real defect — see BASE-VALIDATION.md) → retry once
  with an explicit wait for the relevant state; if it still fails after a
  genuine wait, treat it as a real finding, not a flake to paper over.
- A genuine visual defect is found → `agentFailed` with the specific page,
  breakpoint, and defect — not a vague aesthetic opinion. This agent
  reports layout/behavior defects against the spec's own stated
  requirements, not subjective design taste.
- Nothing in the component inventory implies real layout complexity → still
  run the breakpoint sweep (Step 2) as the baseline check, just skip Steps
  3/4's deeper work — not a failure, a shorter successful pass.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
On success: control returns to the dispatching session (`skills/parallel-
agent-dispatch.md`), which moves to `requirements-tracer` once every batch
member has resolved. On failure: the finding is collected into the
batch's aggregated report, routed to `frontend-developer` alongside
whatever else the batch found — not handed off immediately on its own.
