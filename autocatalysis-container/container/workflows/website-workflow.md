# Website Workflow

See BASE-WORKFLOW.md for common instructions (your role in the system, the
base agents every workflow includes — Workflow Planner decides, once and
up front, which of this file's own candidate steps below actually run, see
its file for that logic — baseline prerequisites, error handling, and
completion-checklist shape) — this file only covers what's specific to
building a site or app that shows in a browser.

## Project Type
website

## Overview
Build a complete browser-facing project from specification to deployment —
covers a single static page, a multi-page marketing site, and a database-
backed app with one or more authenticated, permission-gated sections
(an admin-only panel, or standard end-user accounts with their own
dashboard/content — a SaaS app's user dashboard and a forum's member
accounts are the same structural shape as T3's admin section from this
workflow's perspective: login-gated CRUD resources), using the same
21-step sequence below on top of `BASE-WORKFLOW.md`'s base agents (Project
Manager and Workflow Planner, plus Session Logger/Workflow
Coordinator/Stuck Detector at Project Manager's discretion), plus the
debugging agents on the error path. One workflow handles all of it: pages,
sections, images, flows, integrations, and data models/backend/auth are
all spec-driven throughout, so a spec with a handful of static pages and a
spec with a login-gated CRUD admin (or multi-user) section run the same
sequence — the difference is which candidate steps Workflow Planner judges
relevant, not a different workflow file. This is the full roster for the
most complex browser-facing project this project type currently covers,
not a script every project runs identically — 14 steps are **core**
(Project Manager always invokes them), 7 are **candidate** (judged by
Workflow Planner against a stated trigger condition first — see
`BASE-WORKFLOW.md`'s Base Agents section for that selection logic).

A per-project-generated workflow (composing a sequence from the full agent
roster across project types, rather than one hand-authored file per type)
is a real future direction, still explicitly out of scope for now — see
`../IMPLEMENTATION-STATUS.md`. Workflow Planner is a first, smaller step
toward it: it formalizes candidate-step judgment into a single explicit
upfront plan instead of a per-step call scattered through the run, but it
still only selects among this one file's fixed 21 steps — it doesn't yet
compose a sequence from the roster directly, and this file remains
website-specific.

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
**Purpose:** Decide the deployment platform, framework, and — when the
spec needs persistent/admin-managed data or a login — database and auth
strategy, before any design or implementation work starts.

**Outputs:** `{ platform, framework, database, auth, reasoning }`,
consumed by Architecture Designer, Data Model Designer, Backend Developer,
Integration Developer, and Frontend Developer

**On Success:** Proceed to Architecture Designer
**On Failure:** Escalate — a platform/framework/database/auth request this
agent can't support isn't something to guess around.

#### 3. Architecture Designer (candidate)
**Purpose:** Plan route groups, the public/authenticated split (an
admin-only section, or standard end-user account areas — a SaaS
dashboard, a forum member's own posts/profile), how the auth boundary is
enforced, and how each CRUD resource maps to routes.

**Trigger condition:** the spec describes a login-gated section (admin-only
or any authenticated end-user area) and at least one CRUD resource —
genuine structural complexity beyond several public pages sharing a nav.

**Inputs:** Project spec, Deployment Planner's stack decision
**Outputs:** `design-system/architecture.json`

**On Success:** Proceed to Data Model Designer.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to Data
Model Designer.

#### 4. Data Model Designer (candidate)
**Purpose:** Design the database schema and relationships for every
persistent resource, whether admin-managed or owned by individual
authenticated users (including cross-user relationships a forum's nested
posts/comments or a SaaS app's per-account data need modeled explicitly).

**Trigger condition:** same as Architecture Designer — persistent,
login-gated CRUD data in the spec, admin-managed or user-owned.

**Inputs:** Project spec, Architecture Designer's resource list (if it
ran), Deployment Planner's database decision
**Outputs:** `prisma/schema.prisma`, `design-system/schema.json`

**On Success:** Proceed to Visual Designer.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to
Visual Designer.

#### 5. Visual Designer (core)
**Purpose:** Create the design system (colors, typography, components).

**Inputs:** Project spec design preferences
**Outputs:** `design-system/` directory with `tokens.json` and `components.json`

**On Success:** Proceed to UX Designer
**On Failure:** Retry once, then escalate.

#### 6. UX Designer (candidate)
**Purpose:** Design the concrete interaction pattern for any genuinely
multi-step/stateful flow the spec requires (a multi-step form, a
stateful filterable view) — steps, validation, transitions.

**Trigger condition:** the spec's acceptance criteria describe an
interaction with more than one meaningful step/state. A single static form
does not qualify — Frontend Developer already builds those correctly on
its own.

**Inputs:** Project spec acceptance criteria, Visual Designer's component
inventory
**Outputs:** `design-system/flows.json`

**On Success:** Proceed to Image Curator.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to
Image Curator.

#### 7. Image Curator (candidate)
**Purpose:** Source real photography (stock APIs) for every image-bearing
section identified in the spec — galleries, hero/background images,
about/team photos. Never placeholder graphics standing in for real photos.

**Trigger condition:** the spec's pages/sections include at least one
genuine image need, read alongside Visual Designer's component inventory.
Text/CSS-only specs don't qualify.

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

#### 8. Test Writer (core)
**Purpose:** Write E2E tests for every acceptance criterion.

**Inputs:** Project spec acceptance criteria, design system, UX Designer's
flow definitions (if invoked)
**Outputs:** `tests/e2e/` directory with Playwright tests

**On Success:** Proceed to Backend Developer
**On Failure:** Retry once (usually a scaffolding issue), then escalate.

#### 9. Backend Developer (candidate)
**Purpose:** Apply the database migration, implement login/auth, and build
CRUD API routes per Architecture Designer's plan — an admin panel's routes
and standard end-user account routes (a SaaS dashboard, forum posting/
commenting) follow the same underlying pattern from this step's
perspective.

**Trigger condition:** same as Architecture Designer/Data Model Designer —
persistent, login-gated CRUD data with a login requirement, admin-managed
or user-owned.

**Inputs:** Deployment Planner's database/auth decision, Architecture
Designer's route plan, Data Model Designer's schema
**Outputs:** Migrated database, working API routes, its own passing
unit/integration test suite

**On Success:** Proceed to Functional Testing.
**On Failure:** A missing `DATABASE_URL` when the spec genuinely needs
persistent data is not retryable — escalate immediately (see the agent's
own Error Handling). Otherwise call the appropriate debugger per
BASE-AGENT.md's error handling framework.
**If not invoked:** Project Manager logs why and proceeds directly to
Integration Developer (Functional Testing is skipped too — see its own
entry).

#### 10. Functional Testing (candidate)
**Purpose:** Independently verify the backend/API layer — full suite rerun
plus direct probing of every CRUD route (valid input, invalid input,
unauthenticated access to protected routes, and — where the spec has more
than one authenticated user role or account — one user's attempt to access
another's data) — before Frontend Developer builds UI on top of it.

**Trigger condition:** same as Backend Developer — only meaningful when it
ran. If Backend Developer was skipped, this step is skipped too.

**On Success:** Proceed to Integration Developer.
**On Failure:** An auth boundary bypass is the highest-severity finding
this step can report — treat it accordingly (see the agent's own Error
Handling). Otherwise back to Backend Developer with the specific finding.
**If not invoked:** Project Manager logs why and proceeds directly to
Integration Developer.

#### 11. Integration Developer (candidate)
**Purpose:** Connect any third-party service the spec's acceptance
criteria specifically name (an email service provider, an analytics embed)
via its real API — a thin client wrapper Frontend Developer wires UI to.

**Trigger condition:** the spec's acceptance criteria name a specific
third-party service and its expected env var contract. A generic
contact-form email/log-fallback does not qualify.

**Inputs:** Project spec acceptance criteria, Deployment Planner's
framework decision
**Outputs:** `lib/integrations/{service}.ts` client wrapper(s)

**On Success:** Proceed to Frontend Developer.
**On Failure:** Retry once, then escalate.
**If not invoked:** Project Manager logs why and proceeds directly to
Frontend Developer.

#### 12. Frontend Developer (core)
**Purpose:** Build UI components and pages — including the admin interface
consuming Backend Developer's API, when there is one — to make the tests
pass.

**Inputs:** Deployment Planner's framework decision, tests, design system,
UX Designer's flows (if invoked), Integration Developer's client wrappers
(if invoked), Backend Developer's API routes (if invoked)
**Outputs:** App directory with components, passing tests, successful build

**On Success:** Proceed to E2E Testing
**On Failure:** Call the appropriate debugger per BASE-AGENT.md's error
handling framework. `test-failure-debugger`, `build-error-debugger`,
`runtime-error-debugger`, and `logic-debugger` are all written (see
`/agents/debug/`) — every debugging agent this workflow can call now
exists.

### Phase 3: Validation & Deployment

#### 13. E2E Testing (core)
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

#### 14. Visual Validation (core; depth scales with actual layout complexity)
**Purpose:** Deeper visual/layout audit beyond E2E Testing's basic
bounding-box responsive check — masonry/variable-height grids, sticky nav
collapse, lightboxes and other overlay components, active-state visual
distinction.

**On Success:** Proceed to Performance Testing
**On Failure:** Back to Frontend Developer with the specific finding.

#### 15. Performance Testing (core; depth scales with actual complexity)
**Purpose:** Deeper performance audit beyond E2E Testing's pass/fail
Lighthouse score — Core Web Vitals, bundle size, image optimization.

**On Success:** Proceed to Accessibility Testing
**On Failure:** Back to Frontend Developer with the specific finding.

#### 16. Accessibility Testing (core; depth scales with actual complexity)
**Purpose:** Deeper accessibility audit beyond Performance Testing's
Lighthouse a11y score — specific color-contrast pairings against the
correct WCAG AA threshold, keyboard navigation, heading/landmark structure,
and correct ARIA state on custom interactive components.

**On Success:** Proceed to Security Audit
**On Failure:** Back to Frontend Developer with the specific finding.

#### 17. Security Audit (core; depth scales with actual database/auth surface)
**Purpose:** Baseline security checks for every project (no exposed
secrets, no unsanitized HTML injection path), real depth (parameterized
queries only, session cookie security, an independently-verified
unauthenticated-request rejection) when the project has a database or auth.

**On Success:** Proceed to Requirements Tracer
**On Failure:** An authorization bypass is the highest-severity finding
this step can report — treat it accordingly (see the agent's own Error
Handling). Otherwise back to Backend Developer (database/auth findings) or
Frontend Developer (client-side exposure findings) with the specific
finding.

#### 18. Requirements Tracer (core)
**Purpose:** Trace every acceptance criterion in the spec, individually,
against concrete evidence that it's both built and tested — the gap none
of the quality-dimension gates above are checking, since each of them
verifies a dimension (function, visuals, performance, accessibility,
security) across the whole project rather than the spec's actual criteria
list line by line. Runs after the quality gates so it can also confirm
their passes covered what the spec actually asked for, not just that
nothing broke.

**Inputs:** Project spec acceptance criteria, full project execution
history, codebase
**Outputs:** A trace matrix — every criterion classified built-and-tested,
built-but-unverified (then manually verified before being accepted), or
not found

**On Success:** Proceed to Deployment Executor
**On Failure:** Back to whichever agent owns the gapped criterion —
Frontend Developer or Backend Developer if it's unbuilt, Test Writer if
it's built but has no test coverage.

#### 19. Deployment Executor (core)
**Purpose:** Execute Deployment Planner's plan — deploy to the chosen
platform (Vercel, for website projects so far). Deploys and hands off the
URL; does not verify it — that's step 20's job, deliberately separated
after a real incident (see `IMPLEMENTATION-STATUS.md`, 2026-08-23) where a
single HTTP check done as part of this step misread Vercel's own
deployment-protection redirect as a failure and triggered a needless
second production deployment.

**Outputs:** Deployment URL (unverified — raw output from the deploy command)

**On Success:** Proceed to Deployment Validator.
**On Failure:** Escalate deployment issues (missing token is an expected
gap in some local test runs, not a real failure — see the agent's own
Error Handling section).

#### 20. Deployment Validator (core)
**Purpose:** Independently confirm the deployment actually succeeded, using
multiple genuinely different methods — Vercel's own authoritative
deployment status (`vercel inspect --json`'s `readyState`), an HTTP check
against the discovered production alias domain (never the raw
per-deployment URL, which can legitimately redirect due to Vercel's
deployment-protection setting even on success), and a content-level check
of at least one real page.

**Outputs:** Confirmed production URL

**On Success:** Proceed to Reporting.
**On Failure:** Back to Deployment Executor if `readyState` shows a genuine
build/deploy failure; escalate if Vercel's own API can't be reached to
even determine status.

#### 21. Reporting (core)
**Purpose:** Write `REPORT.md` for the run as a workflow step, not a
manual afterthought — closing a real, repeated gap where it only got
written after being asked for (see `IMPLEMENTATION-STATUS.md`). Pulls
required header metrics (turn count, cost, cache-read ratio, Lighthouse
scores) and a phase-by-phase narrative from the full execution history, and
checks off Requirements Tracer's acceptance-criteria trace explicitly.

**Inputs:** Full project execution history, `.claude-usage.json`, every
validation step's recorded results
**Outputs:** `REPORT.md` in the run's durable directory

**On Success:** Project complete.
**On Failure:** Retry once (usually a missing/corrupted metrics source —
see the agent's own Error Handling for the `.claude-usage.json` fallback),
then escalate; a run that otherwise succeeded shouldn't fail over its own
report, but the report is still a required completion artifact, not
optional polish.

## Decision Points

### After Frontend Developer:
- Tests passing and build succeeds → Continue to E2E Testing
- Tests failing → Debug (see Phase 2, step 12), retry Frontend Developer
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
- Issue looks architectural rather than component-level → `architecture-designer`
  reactively (with `called_by_execution_id` set), for a diagnosis of
  whether it's genuinely structural before routing back to Frontend/Backend
  Developer

### After Visual Validation:
- No genuine finding → Proceed to Performance Testing
- A specific, real visual/layout defect found → Back to Frontend Developer
  with the finding

### After Performance Testing:
- No genuine finding → Proceed to Accessibility Testing
- A specific, real performance problem found → Back to Frontend Developer
  with the finding

### After Accessibility Testing:
- No genuine finding → Proceed to Security Audit
- A specific, real accessibility defect found → Back to Frontend Developer
  with the finding

### After Security Audit:
- No genuine finding → Proceed to Requirements Tracer
- An authorization bypass → treat as the highest-severity finding this
  workflow can surface; back to Backend Developer with the specific finding
- Any other genuine finding (exposed secret, injection risk, session
  security gap) → back to Backend Developer (database/auth findings) or
  Frontend Developer (client-side exposure findings)

### After Requirements Tracer:
- Every acceptance criterion built and tested → Proceed to Deployment
  Executor
- A criterion is unbuilt or untested → back to whichever agent owns it
  (Frontend Developer, Backend Developer, or Test Writer) with the specific
  gapped criterion — not a vague "coverage could be better"

### After Deployment Validator:
- Vercel's own `readyState` is `READY` and the production alias serves
  real content → Proceed to Reporting
- `readyState` shows a genuine build/deploy failure → back to Deployment
  Executor with the specific state, not a redeploy triggered by this
  workflow guessing at the cause
- A redirect or non-200 from the *raw* per-deployment URL alone, with a
  healthy `readyState` and a working alias → not a finding, proceed to
  Reporting as usual (see `deployment-validator.md` — this is expected
  deployment-protection behavior, the exact false-negative this step
  exists to avoid)

### After Reporting:
- `REPORT.md` written with all required metrics and the acceptance-criteria
  checklist → Project complete
- A metrics source is missing/corrupted → fall back per the agent's own
  Error Handling (reconstruct from `.session-log.jsonl`), don't fail the
  whole run over it
- Genuinely can't produce the report after that fallback → escalate; the
  build/deploy itself already succeeded, so this shouldn't roll anything
  back, but it also shouldn't be silently skipped

## Error Handling
See BASE-WORKFLOW.md's baseline Error Handling — the Decision Points above
already cover this workflow's specific routing (which debugger, when to go
back to Frontend/Backend Developer, when to escalate).

## Workflow Completion
In addition to BASE-WORKFLOW.md's baseline completion criteria:
- [ ] All E2E tests passing (and Backend Developer's own test suite, when
      invoked)
- [ ] Visual Validation, Performance Testing, Accessibility Testing, and
      Security Audit all passed with no unresolved findings
- [ ] Requirements Tracer confirmed every acceptance criterion in the spec
      is both built and tested — no unresolved gaps
- [ ] Deployment Validator confirmed the deployment via Vercel's own status
      API and a content-level check of the production alias — not just a
      deploy command that exited 0
- [ ] `REPORT.md` written to the run's durable location (Reporting)
