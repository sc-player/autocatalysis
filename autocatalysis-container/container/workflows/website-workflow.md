# Website Workflow

See BASE-WORKFLOW.md for common instructions (your role in the system,
baseline prerequisites, error handling, and completion-checklist shape) —
this file only covers what's specific to building a website.

## Project Type
website

## Overview
Build a complete website from specification to deployment, using the 9-step
sequence below plus `test-failure-debugger` on the error path. Covers both
single-page (T1) and multi-page-with-navigation (T2) sites — pages,
sections, and images are all spec-driven throughout, so no separate
multi-page workflow is needed; a spec with one page or eight pages runs the
same sequence. Later test projects (auth, database-backed CRUD, etc.) will
need additional agents not yet written — see `../IMPLEMENTATION-STATUS.md`.

## Prerequisites
See BASE-WORKFLOW.md's baseline Prerequisites — nothing website-specific to
add on top of those.

## Agent Sequence

### Phase 1: Setup & Design

#### 1. Environment Validator
**Purpose:** Verify all tools are available and working.

**On Success:** Proceed to Deployment Planner
**On Failure:** Escalate — cannot proceed without a valid environment.

#### 2. Deployment Planner
**Purpose:** Decide the deployment platform and framework approach before
any design or implementation work starts.

**Outputs:** `{ platform, framework, reasoning }`, consumed by Visual
Designer and Frontend Developer

**On Success:** Proceed to Visual Designer
**On Failure:** Escalate — a platform/framework request this agent can't
support isn't something to guess around.

#### 3. Visual Designer
**Purpose:** Create the design system (colors, typography, components).

**Inputs:** Project spec design preferences
**Outputs:** `design-system/` directory with `tokens.json` and `components.json`

**On Success:** Proceed to Image Curator
**On Failure:** Retry once, then escalate.

#### 4. Image Curator
**Purpose:** Source real photography (stock APIs) for every image-bearing
section identified in the spec — galleries, hero/background images,
about/team photos. Never placeholder graphics standing in for real photos.

**Inputs:** Project spec, Visual Designer's component inventory
**Outputs:** `design-system/images.json` manifest (paths, alt text,
licensing/attribution) + downloaded files under `public/images/`

**On Success:** Proceed to Test Writer
**On Failure:** A missing stock-photo API key when the spec genuinely needs
images is not retryable — escalate immediately (see the agent's own Error
Handling). Otherwise retry once with broadened search terms, then escalate.

### Phase 2: Development

#### 5. Test Writer
**Purpose:** Write E2E tests for every acceptance criterion.

**Inputs:** Project spec acceptance criteria, design system
**Outputs:** `tests/e2e/` directory with Playwright tests

**On Success:** Proceed to Frontend Developer
**On Failure:** Retry once (usually a scaffolding issue), then escalate.

#### 6. Frontend Developer
**Purpose:** Build UI components to make the tests pass.

**Inputs:** Deployment Planner's framework decision, tests, design system
**Outputs:** App directory with components, passing tests, successful build

**On Success:** Proceed to E2E Testing
**On Failure:** Call the appropriate debugger per BASE-AGENT.md's error
handling framework. `test-failure-debugger` and `build-error-debugger` are
written (see `/agents/debug/`). `runtime-error-debugger` and
`logic-debugger` are not yet written — see IMPLEMENTATION-STATUS.md; until
they exist, Frontend Developer should self-debug runtime/logic issues
using its own Error Handling section and escalate if stuck.

### Phase 3: Validation & Deployment

#### 7. E2E Testing
**Purpose:** Run the complete test suite and quality checks.

**Success Criteria:**
- All tests passing
- Build succeeds
- No console errors
- No layout breakage at 375px / 768px / 1920px

**On Success:** Proceed to Performance Testing
**On Failure:** `test-failure-debugger` directly if the failure matches a
diagnosis Frontend Developer already logged for it; otherwise back to
Frontend Developer with the specific failure details.

#### 8. Performance Testing
**Purpose:** Deeper performance audit beyond E2E Testing's pass/fail
Lighthouse score — Core Web Vitals, bundle size, image optimization.

**On Success:** Proceed to Deployment Executor
**On Failure:** Back to Frontend Developer with the specific finding (not a
vague "performance could be better" — see the agent's own Error Handling
for the distinction between a real finding and a measurement failure).

#### 9. Deployment Executor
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
- Tests failing → Debug (see Phase 2, step 6), retry Frontend Developer
- Out of meaningfully different things to try on the same underlying issue
  (not a fixed attempt count — see BASE-AGENT.md's escalation ladder) →
  Escalate

### After E2E Testing:
- All checks pass → Proceed to Performance Testing
- A failing test matches a diagnosis Frontend Developer already logged →
  `test-failure-debugger` directly (don't re-diagnose what's already known)
- Other quality issues (build/console/responsive, or an undiagnosed test
  failure) → Back to Frontend Developer
- Issue looks architectural rather than component-level → escalate for now
  (`architecture-designer` isn't written yet — see IMPLEMENTATION-STATUS.md)

### After Performance Testing:
- No genuine finding → Proceed to Deployment Executor
- A specific, real performance problem found → Back to Frontend Developer
  with the finding

## Error Handling
See BASE-WORKFLOW.md's baseline Error Handling — the Decision Points above
already cover this workflow's specific routing (which debugger, when to go
back to Frontend Developer, when to escalate).

## Workflow Completion
In addition to BASE-WORKFLOW.md's baseline completion criteria:
- [ ] All E2E tests passing
- [ ] Deployed to a working staging URL
