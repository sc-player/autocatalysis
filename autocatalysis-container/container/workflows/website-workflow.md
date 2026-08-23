# Website Workflow

See BASE-WORKFLOW.md for common instructions (your role in the system, the
base agents every workflow includes — Project Manager decides which of
this file's own candidate steps below actually run, see its file for that
logic — baseline prerequisites, error handling, and completion-checklist
shape) — this file only covers what's specific to building a website.

## Project Type
website

## Overview
Build a complete website from specification to deployment, using the
13-step sequence below on top of `BASE-WORKFLOW.md`'s base agents (Project
Manager), plus the debugging agents on the error path. Covers both
single-page (T1) and multi-page-with-navigation (T2) sites — pages,
sections, images, flows, and integrations are all spec-driven throughout,
so no separate multi-page workflow is needed; a spec with one page or eight
pages runs the same sequence. This is the full roster for the most complex
website this project type currently covers — not every step runs on every
project. Each step below is marked **core** (Project Manager always invokes
it) or **candidate** (Project Manager judges it against the stated trigger
condition first — see `BASE-WORKFLOW.md`'s Base Agents section for that
selection logic). Later test projects (auth, database-backed CRUD, etc.)
will need additional agents not yet written — see `../IMPLEMENTATION-STATUS.md`.

## Prerequisites
See BASE-WORKFLOW.md's baseline Prerequisites — nothing website-specific to
add on top of those.

## Agent Sequence

### Phase 1: Setup & Design

#### 1. Environment Validator (core)
**Purpose:** Verify all tools are available and working.

**On Success:** Proceed to Deployment Planner
**On Failure:** Escalate — cannot proceed without a valid environment.

#### 2. Deployment Planner (core)
**Purpose:** Decide the deployment platform and framework approach before
any design or implementation work starts.

**Outputs:** `{ platform, framework, reasoning }`, consumed by Visual
Designer, Integration Developer, and Frontend Developer

**On Success:** Proceed to Visual Designer
**On Failure:** Escalate — a platform/framework request this agent can't
support isn't something to guess around.

#### 3. Visual Designer (core)
**Purpose:** Create the design system (colors, typography, components).

**Inputs:** Project spec design preferences
**Outputs:** `design-system/` directory with `tokens.json` and `components.json`

**On Success:** Proceed to UX Designer
**On Failure:** Retry once, then escalate.

#### 4. UX Designer (candidate)
**Purpose:** Design the concrete interaction pattern for any genuinely
multi-step/stateful flow the spec requires (a multi-step form, a
stateful filterable view) — steps, validation, transitions.

**Trigger condition:** the spec's acceptance criteria describe an
interaction with more than one meaningful step/state (e.g. "a 3-step form
with a step indicator"). A single static form (name/email/message, submit)
does not qualify — Frontend Developer already builds those correctly on
its own.

**Inputs:** Project spec acceptance criteria, Visual Designer's component
inventory
**Outputs:** `design-system/flows.json`

**On Success:** Proceed to Image Curator.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why (see `BASE-WORKFLOW.md`) and
proceeds directly to Image Curator.

#### 5. Image Curator (candidate)
**Purpose:** Source real photography (stock APIs) for every image-bearing
section identified in the spec — galleries, hero/background images,
about/team photos. Never placeholder graphics standing in for real photos.

**Trigger condition:** the spec's pages/sections include at least one
genuine image need (a `Gallery`, an image-forward `Hero`, an `About`/team
photo) — read alongside Visual Designer's component inventory. Text/CSS-only
specs don't qualify.

**Inputs:** Project spec, Visual Designer's component inventory
**Outputs:** `design-system/images.json` manifest (paths, alt text,
licensing/attribution) + downloaded files under `public/images/`

**On Success:** Proceed to Test Writer
**On Failure:** A missing stock-photo API key when the spec genuinely needs
images is not retryable — escalate immediately (see the agent's own Error
Handling). Otherwise retry once with broadened search terms, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to Test
Writer.

### Phase 2: Development

#### 6. Test Writer (core)
**Purpose:** Write E2E tests for every acceptance criterion.

**Inputs:** Project spec acceptance criteria, design system, UX Designer's
flow definitions (if invoked)
**Outputs:** `tests/e2e/` directory with Playwright tests

**On Success:** Proceed to Integration Developer
**On Failure:** Retry once (usually a scaffolding issue), then escalate.

#### 7. Integration Developer (candidate)
**Purpose:** Connect any third-party service the spec's acceptance
criteria specifically name (an email service provider, an analytics embed)
via its real API — a thin client wrapper Frontend Developer wires UI to.

**Trigger condition:** the spec's acceptance criteria name a specific
third-party service and its expected env var contract. A generic
contact-form email notification with a log-fallback does not qualify —
that's Frontend Developer's own established pattern.

**Inputs:** Project spec acceptance criteria, Deployment Planner's
framework decision
**Outputs:** `lib/integrations/{service}.ts` client wrapper(s)

**On Success:** Proceed to Frontend Developer.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to
Frontend Developer.

#### 8. Frontend Developer (core)
**Purpose:** Build UI components to make the tests pass.

**Inputs:** Deployment Planner's framework decision, tests, design system,
UX Designer's flows (if invoked), Integration Developer's client wrappers
(if invoked)
**Outputs:** App directory with components, passing tests, successful build

**On Success:** Proceed to E2E Testing
**On Failure:** Call the appropriate debugger per BASE-AGENT.md's error
handling framework. `test-failure-debugger`, `build-error-debugger`, and
`runtime-error-debugger` are written (see `/agents/debug/`). `logic-debugger`
is not yet written — see IMPLEMENTATION-STATUS.md; until it exists,
Frontend Developer should self-debug logic-inconsistency issues using its
own Error Handling section and escalate if stuck.

### Phase 3: Validation & Deployment

#### 9. E2E Testing (core)
**Purpose:** Run the complete test suite and quality checks.

**Success Criteria:**
- All tests passing
- Build succeeds
- No console errors
- No layout breakage at 375px / 768px / 1920px

**On Success:** Proceed to Visual Validation
**On Failure:** `test-failure-debugger` directly if the failure matches a
diagnosis Frontend Developer already logged for it; `runtime-error-debugger`
directly if it's an uncaught exception Frontend Developer already logged a
diagnosis for; otherwise back to Frontend Developer with the specific
failure details.

#### 10. Visual Validation (core; depth scales with actual layout complexity)
**Purpose:** Deeper visual/layout audit beyond E2E Testing's basic
bounding-box responsive check — masonry/variable-height grids, sticky nav
collapse, lightboxes and other overlay components, active-state visual
distinction. Always runs, like a smoke test at minimum, but a project with
no such components has little for it to find beyond what E2E Testing
already confirmed — see the agent's own "When Called" for how it scopes
its own effort.

**On Success:** Proceed to Performance Testing
**On Failure:** Back to Frontend Developer with the specific finding.

#### 11. Performance Testing (core; depth scales with actual complexity)
**Purpose:** Deeper performance audit beyond E2E Testing's pass/fail
Lighthouse score — Core Web Vitals, bundle size, image optimization.

**On Success:** Proceed to Accessibility Testing
**On Failure:** Back to Frontend Developer with the specific finding (not a
vague "performance could be better" — see the agent's own Error Handling
for the distinction between a real finding and a measurement failure).

#### 12. Accessibility Testing (core; depth scales with actual complexity)
**Purpose:** Deeper accessibility audit beyond Performance Testing's
Lighthouse a11y score — specific color-contrast pairings against the
correct WCAG AA threshold, keyboard navigation, heading/landmark structure,
and correct ARIA state on custom interactive components. Always runs, like
a smoke test at minimum, scaling up when the project actually has custom
interactive components or an explicit stricter accessibility bar to check.

**On Success:** Proceed to Deployment Executor
**On Failure:** Back to Frontend Developer with the specific finding.

#### 13. Deployment Executor (core)
**Purpose:** Execute Deployment Planner's plan — deploy to the chosen
platform (Vercel, for website projects so far).

**Outputs:** Deployment URL

**On Success:** Project complete.
**On Failure:** Escalate deployment issues (missing token is an expected
gap in some local test runs, not a real failure — see the agent's own
Error Handling section).

## Decision Points

### After Frontend Developer:
- Tests passing and build succeeds → Continue to E2E Testing
- Tests failing → Debug (see Phase 2, step 8), retry Frontend Developer
- Out of meaningfully different things to try on the same underlying issue
  (not a fixed attempt count — see BASE-AGENT.md's escalation ladder) →
  Escalate

### After E2E Testing:
- All checks pass → Proceed to Visual Validation
- A failing test matches a diagnosis Frontend Developer already logged →
  `test-failure-debugger` directly (don't re-diagnose what's already known)
- An uncaught runtime exception matches a diagnosis Frontend Developer
  already logged → `runtime-error-debugger` directly
- Other quality issues (build/console/responsive, or an undiagnosed
  failure) → Back to Frontend Developer
- Issue looks architectural rather than component-level → escalate for now
  (`architecture-designer` isn't written yet — see IMPLEMENTATION-STATUS.md)

### After Visual Validation:
- No genuine finding → Proceed to Performance Testing
- A specific, real visual/layout defect found → Back to Frontend Developer
  with the finding

### After Performance Testing:
- No genuine finding → Proceed to Accessibility Testing
- A specific, real performance problem found → Back to Frontend Developer
  with the finding

### After Accessibility Testing:
- No genuine finding → Proceed to Deployment Executor
- A specific, real accessibility defect found → Back to Frontend Developer
  with the finding

## Error Handling
See BASE-WORKFLOW.md's baseline Error Handling — the Decision Points above
already cover this workflow's specific routing (which debugger, when to go
back to Frontend Developer, when to escalate).

## Workflow Completion
In addition to BASE-WORKFLOW.md's baseline completion criteria:
- [ ] All E2E tests passing
- [ ] Visual Validation, Performance Testing, and Accessibility Testing all
      passed with no unresolved findings
- [ ] Deployed to a working staging URL
