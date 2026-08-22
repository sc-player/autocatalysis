# Website Workflow

## Project Type
website

## Overview
Build a complete website from specification to deployment, using the 8-step
sequence below plus `test-failure-debugger` on the error path. This covers
the first of the 5 Step 1 test projects (Simple Static Page); later test
projects (auth, database-backed CRUD, etc.) will need additional agents not
yet written — see `../IMPLEMENTATION-STATUS.md`.

## Prerequisites
- Container running with healthy environment
- Project spec at `/workspace/.spec.json`
- `/agents` and `/workflows` mounted/accessible
- Before starting step 1, read `/agents/management/project-manager.md` — it
  documents the coordinating role you hold for the entire session (stuck
  detection across agents, completion tracking), distinct from and in
  addition to `BASE-AGENT.md`'s per-agent framework.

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

**On Success:** Proceed to Test Writer
**On Failure:** Retry once, then escalate.

### Phase 2: Development

#### 4. Test Writer
**Purpose:** Write E2E tests for every acceptance criterion.

**Inputs:** Project spec acceptance criteria, design system
**Outputs:** `tests/e2e/` directory with Playwright tests

**On Success:** Proceed to Frontend Developer
**On Failure:** Retry once (usually a scaffolding issue), then escalate.

#### 5. Frontend Developer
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

#### 6. E2E Testing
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

#### 7. Performance Testing
**Purpose:** Deeper performance audit beyond E2E Testing's pass/fail
Lighthouse score — Core Web Vitals, bundle size, image optimization.

**On Success:** Proceed to Deployment Executor
**On Failure:** Back to Frontend Developer with the specific finding (not a
vague "performance could be better" — see the agent's own Error Handling
for the distinction between a real finding and a measurement failure).

#### 8. Deployment Executor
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
- Tests failing → Debug (see Phase 2, step 5), retry Frontend Developer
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

For each agent:
1. Try to complete the task.
2. If error, follow the agent's own Error Handling section.
3. If still stuck after those attempts (and after calling a debugger, once
   debuggers exist), escalate via `requestEscalation` — see BASE-AGENT.md.

## Workflow Completion

Project is complete when:
- [ ] All 8 agents above have executed successfully (`agentCompleted` reported for each)
- [ ] All E2E tests passing
- [ ] Deployed to a working staging URL
- [ ] `.session-log.jsonl` reflects the full run
- [ ] Ready for review against the project's validation checklist (functional,
      technical, quality, and requirements criteria)
