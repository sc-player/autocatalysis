# Workflow

The one document Project Manager reads at session start and holds for the
whole run. Replaces the old two-file split (`BASE-WORKFLOW.md` shared across
per-project-type files, plus a separate hand-authored file per type) —
there's now a single document and a single roster of build/validate/deploy
agents that Workflow Planner composes a project-specific sequence from,
rather than one fixed file per project type.

---

## Your Role in the System

You (Claude) read this file (`/workflows/WORKFLOW.md`) and execute it end to
end. There is no separate orchestrator process — you *are* the coordinator.
For each step, you read the named agent's definition file at
`/agents/{slug}.md`, follow its instructions (see `BASE-AGENT.md`), and then
move to whatever Workflow Planner's composed plan says comes next based on
the outcome.

An "agent" is not a subprocess or a separate AI call — it's a role you adopt
by reading that file's instructions before doing the work it describes.
Announce which agent role you're acting as (e.g. via `eventLogged`)
before starting its steps, so the log reads as a clear sequence of
specialist hand-offs even though it's one continuous session.

---

## Base Agents (always available, not part of the composed sequence)

These agents aren't tied to what's being built — they coordinate the run
itself rather than build/validate/deploy any part of the project.

- **Project Manager** (`/agents/management/project-manager.md`) — active
  for the entire session, not a single step: reads this file up front,
  invokes Workflow Planner, executes its composed plan, confirms
  prerequisites before every step, tracks phase-transition progress,
  detects stuck conditions across agents, and recognizes completion. Read
  its file before starting the first step of the composed plan — it's not
  optional supplementary reading, it's how you know which steps actually
  run and in what order.

- **Workflow Planner** (`/agents/management/workflow-planner.md`) —
  invoked once by Project Manager, immediately after it reads this file and
  before any build step begins. Judges every agent in the Agent Roster
  below against the spec in a single upfront pass and records the resulting
  ordered plan (which agents run, in what order, which don't, and why) via
  `agentCompleted`. Not discretionary — always invoked, exactly once, at
  this fixed point, unlike the three agents below.

A base agent belongs here specifically because its job is generic across
whatever's being built. The three below are all discretionary, invoked by
Project Manager judgment rather than at a fixed point in the composed plan
— that's exactly why they live here instead of in the Agent Roster.

- **Session Logger** (`/agents/management/session-logger.md`) — invoked at
  a natural phase checkpoint once a run's raw `eventLogged` stream has
  grown too long for a human (or a later agent) to reconstruct
  "what's happened so far" from directly. Most shorter runs never need
  this — the raw stream stays readable end to end; it earns its place on a
  longer run.
- **Workflow Coordinator** (`/agents/management/workflow-coordinator.md`) —
  invoked at the start of a phase whose steps have genuinely non-linear
  dependencies (parallel tracks, an any-of prerequisite, a rejoin point)
  that Project Manager's own simple step-by-step execution of Workflow
  Planner's composed plan isn't built to reason about. Most runs never need
  this — the composed plan is a single ordered list with occasional skipped
  steps, not a dependency graph.
- **Stuck Detector** (`/agents/management/stuck-detector.md`) — invoked
  when Project Manager's own Step 4 stuck-detection judgment is genuinely
  uncertain (not clearly stuck, not clearly fine) — an independent,
  whole-history pass looking for a pattern invisible from inside whichever
  step is currently executing, the same reason a second engineer reviewing
  a full incident timeline sometimes spots a loop the person in it can't.

---

## Agent Roster

Every agent below is judged by Workflow Planner against the spec, once, up
front — including the ones nearly every project needs, which used to be
assumed unconditionally as "core" within one fixed per-project-type file.
Read each agent's own file for its actual trigger condition and full
Purpose/Inputs/Outputs/Error Handling — entries below are a terse index
(one-line purpose, phase, and known ordering dependency), not a restatement
of that logic; the same trigger prose living in two places is exactly what
would drift.

Debuggers (`/agents/debug/`), advisors (`/agents/advisors/`), and the
situational infrastructure helpers (Dependency Resolver, OS Troubleshooter,
Process Manager) are deliberately not listed here — they're reactive,
invoked by another agent's own judgment during execution (an observed
failure, a specific technical symptom, discretionary consultation), not
something Workflow Planner judges against the spec up front. See
`BASE-AGENT.md`'s Decision-Making and Error Handling Frameworks for how
those get invoked.

### Setup & Design
- **environment-validator** — verify tools/environment are ready before any
  work starts. Almost always relevant; runs first.
- **deployment-planner** — decide platform, framework, and (when the spec
  needs persistent/admin-managed data or a login) database and auth
  strategy, before design work starts. After Environment Validator.
- **architecture-designer** — plan resource/route organization (which
  resources nest under a related one's routes vs. get their own top-level
  prefix) and, when the spec has one, the login boundary within that same
  organization. See its own file for trigger condition. After Deployment
  Planner, before Data Model Designer.
- **data-model-designer** — design the database schema and relationships
  for every persistent resource. See its own file for trigger condition
  (its own independent signal, not the same as Architecture Designer's).
  After Architecture Designer (if
  it ran), before Visual Designer.
- **visual-designer** — create the design system (colors, typography,
  components). See its own file for trigger condition. After Data Model
  Designer.
- **ux-designer** — design the concrete interaction pattern for any
  genuinely multi-step/stateful flow. See its own file for trigger
  condition. After Visual Designer, before Image Curator.
- **image-curator** — source real photography for every image-bearing
  section. See its own file for trigger condition. After UX Designer,
  before Test Writer.

### Development
- **test-writer** — write tests for every acceptance criterion. Almost
  always relevant. After the last Setup & Design step that ran.
- **backend-developer** — apply the database migration, implement auth
  (a login boundary when one exists, service-to-service auth like an API
  key when that's what the spec calls for instead), and build CRUD API
  routes. See its own file for trigger condition (its own independent
  signal — persistent CRUD data, not a login requirement). After Test
  Writer, before Functional Testing.
- **functional-testing** — independently verify the backend/API layer
  before Frontend Developer builds UI on top of it. Only meaningful when
  Backend Developer ran — skipped together. After Backend Developer, before
  Integration Developer.
- **integration-developer** — connect any third-party service the spec's
  acceptance criteria specifically name, via its real API. See its own file
  for trigger condition. After Functional Testing, before Frontend
  Developer.
- **frontend-developer** — build UI components and pages to make the tests
  pass. See its own file for trigger condition. Last step of this phase
  when it runs.

### Validation & Deployment
- **e2e-testing** — run the complete test suite and quality checks as the
  final gate before deployment. Almost always relevant.
- **visual-validation** — deeper visual/layout audit beyond E2E Testing's
  basic responsive check. Depth scales with actual layout complexity.
- **performance-testing** — deeper performance audit beyond E2E Testing's
  pass/fail Lighthouse score. Depth scales with actual complexity.
- **accessibility-testing** — deeper accessibility audit beyond Performance
  Testing's Lighthouse a11y score. Depth scales with actual complexity.
- **security-audit** — baseline security checks for every project, real
  depth when the project has a database or auth. Depth scales with actual
  database/auth surface.
- **requirements-tracer** — trace every acceptance criterion, individually,
  against concrete evidence that it's both built and tested. Runs after the
  quality gates above so it can also confirm their passes covered what the
  spec actually asked for, not just that nothing broke.
- **deployment-executor** — execute Deployment Planner's plan: deploy to
  the chosen platform. Deploys and hands off the URL; does not verify it.
- **deployment-validator** — independently confirm the deployment actually
  succeeded, using multiple genuinely different methods. After Deployment
  Executor.
- **reporting** — write `REPORT.md` for the run as a workflow step, not a
  manual afterthought. Last step; project is complete once this succeeds.

Within a phase, an excluded step is simply skipped — the next included step
picks up from whatever the previous included step handed off, same as
before. Reactive hand-offs an agent's own file describes (e.g. E2E Testing
calling `architecture-designer` when a failure looks structural) still
apply regardless of the composed plan — those aren't scheduled steps, they
happen in response to what's actually found during execution.

---

## Prerequisites (every run)

- Container running with healthy environment
- Project spec at `/workspace/.spec.json`
- `/agents` and `/workflows` mounted/accessible

---

## Error Handling

For each agent: try the task, follow the agent's own Error Handling section
on failure, and if still stuck after that (and after calling a debugger, once
one exists for the failure type), escalate via `requestEscalation` — see
`BASE-AGENT.md`'s Error Handling Framework for the full escalation ladder.
Domain-specific routing (which agent owns a given kind of finding — e.g.
Security Audit's auth-bypass findings going to Backend or Frontend Developer
depending on where the issue actually lives) is documented in each agent's
own file, not repeated here.

---

## Workflow Completion

Every run should meet at least:
- [ ] Every agent Workflow Planner included has executed successfully
      (`agentCompleted` reported for each)
- [ ] `.session-log.jsonl` reflects the full run, including skip reasons for
      any agent judged unnecessary
- [ ] All tests passing (both Frontend Developer's own suite and Backend
      Developer's, when it ran)
- [ ] Project Manager's completion check (`project-manager.md`'s Step 5)
      confirms every included agent's own Success Criteria resolved — not a
      hardcoded list of specific agents here, since which validation agents
      ran is itself something Workflow Planner decided per spec
- [ ] Deployment Validator confirmed the deployment via the platform's own
      status API and a content-level check of the production alias — not
      just a deploy command that exited 0
- [ ] `REPORT.md` written to the run's durable location (Reporting)
