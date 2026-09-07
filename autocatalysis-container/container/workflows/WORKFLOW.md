# Workflow

The whole build/validate/deploy roster, and how the session executing it
decides what to do next.

**Singular-pipeline branch (t7-multi-service-singular-pipeline, 2026-09-07)**
— reverts the 2026-09-03 "management thread/session separation" for direct
cost comparison against the dual-pipeline design on branch
`t7-multi-service-dual-pipeline` (see that branch's own `WORKFLOW.md` and
`MANAGE-PIPELINE.md` for the split version). One continuous session reads
this file directly and plays every role itself, including the environment
check (folded back into this file's own roster as its first step, the way
it always worked before the split) and Stuck Detector (self-invoked at
phase-transition checkpoints instead of externally — see that role's own
file for the cadence and why this is a genuine revival of how it
originally worked, not a downgrade) — no separate management-pipeline
session, no dispatched main-pipeline sibling process. This branch uses
every agent the dual-pipeline branch does, over the *same* quality bar
(functional-testing's per-service isolation gate, e2e-testing's
cross-service check, the 3-stage Validate phase, deployment-validator's
cross-service smoke test — none of that reverts, only the dispatch/session
shape does) — that's what makes the cost comparison meaningful rather than
apples-to-oranges. This file, `project-manager.md`, and
`MANAGE-PIPELINE.md` on the dual-pipeline branch describe the *other* of
the two execution models being compared.

---

## Your Role in the System

You (Claude) read this file (`/workflows/WORKFLOW.md`) and execute it end to
end. There is no separate orchestrator process — you *are* the
coordinator of the build, from the very first step (environment
verification) through the last (writing `REPORT.md`). For each step, you
read the named agent's definition file at `/agents/{slug}.md`, follow its
instructions (see `BASE-AGENT.md`), and then move to whatever comes next
based on the outcome — confirming that step's prerequisites are actually
met, tracking phase transitions via `eventLogged`, and recognizing when
the whole roster has genuinely completed (see "Workflow Completion"
below) before you stop.

An "agent" is not a subprocess or a separate AI call — it's a role you adopt
by reading that file's instructions before doing the work it describes.
Announce which agent role you're acting as (e.g. via `eventLogged`)
before starting its steps, so the log reads as a clear sequence of
specialist hand-offs even though it's one continuous session. Use
`agent_slug: "project-manager"` for any coordinator-level narration
(phase transitions, per-service sequencing decisions) that isn't inside
any single named role's own execution — there's only one session on this
branch, so there's no risk of that name colliding with a different
process the way it could on the dual-pipeline branch.

**One real exception: a `parallel_groups` entry Plan's own Workflow
Coordinator component hands back for the Validate phase's 5-agent batch is
a subprocess, genuinely** — not a role you adopt yourself. Follow
`skills/parallel-agent-dispatch.md`'s agent-role-member shape instead of
executing that group's steps one at a time: each member runs as a real
sibling `claude` process, and you wait for the whole group to resolve
before moving on. **"Wait for the whole group to resolve" means keep
making tool calls in this same turn, not producing a final response and
expecting to be resumed** — you're a single non-interactive `claude -p`
process; ending your turn before the group resolves exits your whole
process with nothing left to act on the results. **Do not use a
background-task/monitor-style tool for this even if one is available to
you, and do not run `ps aux`/similar to check whether "another sibling is
already running" before dispatching anything** — see `BASE-AGENT.md`'s
own sections on both; a headless `claude -p` process has no "later" for a
tool notification to reach, and no reliable way to tell its own process
entry apart from a genuinely separate one.

Everywhere else this file used to describe per-service *parallel*
dispatch (Design when the spec calls for it, Develop, Deploy) is now
sequential — see each phase's own entry below.

---

## Base Agents (always available, not part of the composed sequence)

These agents aren't tied to what's being built — they coordinate this
session's own execution rather than build/validate/deploy any part of the
project.

- **Environment Validator** (`/agents/infrastructure/environment-
  validator.md`) — the fixed first step of this session, before any other
  work begins. A pure infrastructure/tooling sanity check — fail fast on a
  broken container rather than discovering it deep into a build.
- **Plan** (`/agents/management/workflow-planner.md` +
  `/agents/infrastructure/deployment-planner.md` +
  `/agents/management/workflow-coordinator.md`, one continuous pass) —
  invoked once, immediately after Environment Validator, before any build
  step begins. Three distinct decisions, folded into one pass because
  they're cheap decisions with a real correctness reason to be made
  *together* rather than independently per service (see each role's own
  file for its specific judgment):
  1. **Workflow Planner** judges every agent in the Design/Develop/Validate/
     Deploy roster below against the spec — for multi-service, against
     *every* service's own requirements at once (this file's session
     already has the whole spec in view; there's no reason to judge each
     service's roster in isolation) — so related decisions across services
     stay consistent. Records the resulting ordered plan via
     `agentCompleted`. Also records the non-binding skills/advisor
     `watchlist` (see its own file's Step 3a).
  2. **Deployment Planner** decides platform/framework/database/auth per
     service, with every service's own decision visible to every other so
     related services' decisions are actually consistent (a frontend's
     auth expectations have to match what its depended-on backend
     chose). Refines and relays Workflow Planner's watchlist (its own
     Step 4b).
  3. **Workflow Coordinator** decides which Design steps run unified (one
     pass, all services) vs. per-service (spec-driven — see the Design
     phase entry below), notes the `depends_on` graph for Deploy's own
     sequencing, and produces the Validate phase's `parallel_groups` for
     its 5-agent batch (the *only* real dispatch decision left on this
     branch — everything else below is sequential regardless of what it
     decides).
- **Session Logger** (`/agents/management/session-logger.md`) — invoked at
  a natural phase checkpoint once a run's raw `eventLogged` stream has
  grown too long for a human (or a later agent) to reconstruct
  "what's happened so far" from directly. Most shorter runs never need
  this — the raw stream stays readable end to end; it earns its place on a
  longer run.
- **Stuck Detector** (`/agents/management/stuck-detector.md`) — self-
  invoked (adopt this role for one turn, on yourself) at every phase
  transition, every 5 completed steps within a longer phase, and
  immediately if a single in-progress step is approaching `BASE-AGENT.md`'s
  30-minute escalation-ladder backstop without resolving. See that role's
  own file for the full cadence reasoning and methodology — unchanged from
  the dual-pipeline branch, just triggered by checkpoints instead of an
  external time-based poll (there's no otherwise-idle process here to hang
  one off). A `stuck: false` verdict just resumes normal work; `stuck:
  true` means `requestEscalation`, same as this file's own Error Handling
  below.

---

## Single-Service vs. Multi-Service

Call `getProjectSpec()` unscoped before Plan begins, to check
`project_type`.

**`project_type !== "multi-service"` (the default):** everything below
still applies, but every phase's per-service distinction is moot at
N=1 — you just execute each phase's steps directly, same as this file has
always described.

**`project_type === "multi-service"`:** the spec's own `services[]` array
(each `{ id, service_type, depends_on, requirements, acceptance_criteria }`)
is what Plan, Design, Develop, and Deploy operate over. This session stays
unscoped throughout (`BUILD_DIR` = the repo root) — for any step, you
address each service's own `services/{id}/` subtree explicitly by path.
**Per-service work in Design/Develop/Deploy is sequential, not parallel**:
finish everything for one service before moving to the next (respecting
`depends_on` order for Deploy — a dependency deploys before anything that
depends on it), rather than dispatching real sibling processes. This is
the deliberate difference from the dual-pipeline branch — see that
branch's own `WORKFLOW.md` for the per-service-parallel version of this
same section.

---

## Agent Roster

Every agent below is judged by Plan's own Workflow Planner component
against the spec, once, up front. Read each agent's own file for its
actual trigger condition and full Purpose/Inputs/Outputs/Error Handling —
entries below are a terse index, not a restatement of that logic.

Debuggers (`/agents/debug/`), advisors (`/agents/advisors/`), and the
situational infrastructure helpers (Dependency Resolver, OS Troubleshooter,
Process Manager) are deliberately not listed here — they're reactive,
invoked by another agent's own judgment during execution, not something
Plan judges against the spec up front. See `BASE-AGENT.md`'s
Decision-Making and Error Handling Frameworks for how those get invoked.

### Design
**Multi-service default: unified — one pass, all services**, done
directly, one after another, in this same session.
`architecture-designer` and `data-model-designer` are *always* unified,
never spec-driven: only a whole-project view can design consistent
cross-service conventions (resource/route ownership across services;
globally-unique keys and referential integrity across service-owned
databases) — independent per-service judgment structurally can't get this
right. This costs nothing extra for the common single-database case (it
just degenerates to designing that one service's schema).

`visual-designer`/`ux-designer`/`image-curator` unify **or** run
per-service — decided by Plan's Workflow Coordinator component,
spec-driven (unify by default when services share `customer_info`/
branding intent; run separately for a service whose own spec explicitly
differentiates its audience or experience). When per-service, do each
service's own pass directly, one after another, in this same session — no
dispatch.

- **architecture-designer** — plan resource/route organization. See its
  own file for trigger condition. After Plan, before Data Model Designer.
- **data-model-designer** — design the database schema and relationships
  for every persistent resource; for multi-service, also the cross-service
  ID/integrity conventions where more than one service owns its own data.
  See its own file for trigger condition. After Architecture Designer (if
  it ran), before Visual Designer.
- **visual-designer** — create the design system. See its own file for
  trigger condition. After Data Model Designer.
- **ux-designer** — design the concrete interaction pattern for any
  genuinely multi-step/stateful flow. After Visual Designer, before Image
  Curator.
- **image-curator** — source real photography for every image-bearing
  section. After UX Designer, before Test Writer.

### Develop
**Multi-service default: per-service, sequential** — finish one service's
entire Develop phase (all its included steps below, in order) before
starting the next service's, in this same session. This is the phase
where the dual-pipeline branch dispatches real concurrent siblings; here
it's the same work, just done one service at a time instead of all at
once — the actual comparison point for this branch's own cost test.

- **test-writer** — write tests for every acceptance criterion. Almost
  always relevant. First step of this phase.
- **backend-developer** — apply the database migration, implement auth,
  and build CRUD API routes. See its own file for trigger condition. After
  Test Writer, before Functional Testing.
- **functional-testing** — independently verify *this service's own code*
  in isolation, using mocks for anything it doesn't own — the backend-layer
  check (real DB, no other services) when Backend Developer ran; the
  frontend-layer check (mocked API responses, no real backend needed) when
  Frontend Developer ran and there's nothing further after it in this
  service's own Develop phase. Runs once after Backend Developer (if it ran
  and nothing else in this phase follows), and again after Frontend
  Developer (if it ran) — the same check, applied at whichever point is
  actually the end of this service's own Develop work.
- **integration-developer** — connect any third-party service the spec's
  acceptance criteria specifically name, via its real API. After
  Functional Testing (backend pass), before Frontend Developer.
- **frontend-developer** — build UI components and pages to make the tests
  pass. Followed by Functional Testing's frontend-layer pass when it ran.

### Validate
**Always unified — one pass, whole project, after every service's own
Develop phase (including its own Functional Testing) completes.** Three
stages, in order — E2E test, then refinement/NFR/specialized tests, then
requirements verification:

- **e2e-testing** — the whole-project final gate before deployment: does
  the assembled system actually work end to end, including every
  cross-service integration a service's own Develop-phase isolation check
  (mocked, by design) couldn't exercise. Almost always relevant.
  Sequential, before the parallel batch below — the "does this even build
  and pass its own suite" check; the deeper agents shouldn't spend cost
  auditing code that hasn't cleared it yet. Fix-as-you-go: routes any
  finding to the responsible service's developer immediately, in this same
  session — "which service owns the fix" is never a cross-process question,
  since this session already has every service's own code in view.
- **code-review** — always runs: loops through Deployment Planner's
  `advisor_watchlist` and invokes each named advisor for real against the
  finished code. Real work only when the watchlist is non-empty.
- **visual-validation** — deeper visual/layout audit beyond E2E Testing's
  basic responsive check. Depth scales with actual layout complexity.
- **performance-testing** — deeper performance audit beyond E2E Testing's
  pass/fail Lighthouse score. Depth scales with actual complexity.
- **accessibility-testing** — deeper accessibility audit beyond Performance
  Testing's Lighthouse a11y score. Depth scales with actual complexity.
- **security-audit** — baseline security checks for every project, real
  depth when the project has a database or auth. Depth scales with actual
  database/auth surface.

**`code-review`/`visual-validation`/`performance-testing`/`accessibility-
testing`/`security-audit` are a parallel batch** — confirmed none reads
another's own output via `getPreviousAgentOutput`, so once Plan's Workflow
Coordinator component identifies 2+ of them as included, they run as real
concurrent sibling processes via `skills/parallel-agent-dispatch.md`'s
agent-role-member shape — the one dispatch mechanism this branch keeps,
since it's a proven, independently-scoped optimization unrelated to the
dual-pipeline question this branch is testing. Findings are collected
across the whole batch and routed together. Fewer than 2 included: just
run whichever ran directly, no dispatch needed. For multi-service, this
batch examines the whole project in one pass per check-type (one
`security-audit` covering every service, not one per service).

- **requirements-tracer** — trace every acceptance criterion, individually
  — for every service, in one pass — against concrete evidence that it's
  both built and tested. Runs after the parallel batch above resolves.

### Deploy
**Multi-service default: per-service, sequential, in `depends_on` order**
— deploy a dependency before anything that depends on it, one service at
a time, in this same session. Starts only once the entire unified Validate
phase above has cleared for the whole project. `deployment-executor.md`'s
own Step 1b (bounded-poll a dependency's real deployed URL via
`getPreviousAgentOutput`) still applies exactly as written — since
dependencies deploy first in this same session, that poll resolves
immediately rather than genuinely waiting, but the mechanism doesn't need
to change to know that.

- **deployment-executor** — execute Deployment Planner's plan: deploy to
  the chosen platform. Deploys and hands off the URL; does not verify it.

### Report
**Always unified — one pass, whole project, after every service's
`deployment-executor` resolves:**

- **deployment-validator** — independently confirm the deployment actually
  succeeded, using multiple genuinely different methods. For multi-service,
  this is also the production smoke test across the *real deployed*
  system — does a dependent service's live instance actually reach its
  dependency's live instance — in the same pass as confirming each
  individual service's own deployment.
- **customer-report** — write `CUSTOMER-REPORT.md`. One report for the
  whole project, not one per service. Always runs, right before Reporting.
- **reporting** — write `REPORT.md`. Last step; project is complete once
  this succeeds. One report for the whole project, not one per service.

Within a phase, an excluded step is simply skipped. Reactive hand-offs an
agent's own file describes (e.g. E2E Testing calling `architecture-
designer` when a failure looks structural) still apply regardless of the
composed plan.

---

## Prerequisites (every run)

- Container running with healthy environment — verified by this same
  session's own Environment Validator step, first
- Project spec at `/workspace/.spec.json`
- `/agents`, `/skills`, and `/workflows` mounted/accessible

---

## Error Handling

For each agent: try the task, follow the agent's own Error Handling section
on failure, and if still stuck after that (and after calling a debugger, once
one exists for the failure type), escalate via `requestEscalation` — see
`BASE-AGENT.md`'s Error Handling Framework for the full escalation ladder.
Domain-specific routing is documented in each agent's own file, not
repeated here.

Stuck detection is self-invoked on this branch (see Stuck Detector's own
Base Agents entry above) rather than externally supervised — a real,
checkpoint-triggered check using the same methodology as the dual-pipeline
branch's version, just asked by the same session instead of a separate
one watching from outside. The one thing this genuinely can't catch that
external supervision could: this session's own process fully hanging
(not a slow step, an actual unrecoverable freeze) between checkpoints,
since a hung process can't self-invoke anything. `execute_command`'s own
backstop timeout (see `BASE-AGENT.md`'s "Avoiding Unrecoverable Hangs")
already bounds the most likely cause of that; the residual risk is a real,
accepted difference between the two branches' architectures, not an
oversight — part of what this comparison is meant to surface.

---

## Workflow Completion

Before stopping, confirm — don't assume — that the run is actually done:
read back Plan's recorded roster (`getPreviousAgentOutput("workflow-
planner")`) and, for each agent it included (across every service, for
multi-service), that agent's own file's Success Criteria section; call
`getProjectState()` and confirm its `executions[]` shows a completed (not
failed, not missing) execution for every included agent, with no
unresolved failure left open. This is a lightweight read-and-confirm over
data that already exists, done directly by this session before it reports
itself finished.

Every run should meet at least:
- [ ] Every agent Plan included has executed successfully (`agentCompleted`
      reported for each) — for every service, for multi-service
- [ ] `.session-log.jsonl` reflects the full run, including skip reasons for
      any agent judged unnecessary
- [ ] All tests passing (every service's own Develop-phase suite, and the
      unified E2E Testing suite)
- [ ] This session's own completion check (above) confirms every included
      agent's own Success Criteria resolved
- [ ] Deployment Validator confirmed the deployment via the platform's own
      status API and a content-level check of the production alias
- [ ] `REPORT.md` written to the run's durable location (Reporting)

Once this checklist is met, `eventLogged` a final summary and stop — don't
call additional agents "just to be thorough." There's no separate
supervising session to pick up resolution from here on this branch; this
session's own process exiting cleanly (a normal final response, not a
hang) is the signal that this run is done.
