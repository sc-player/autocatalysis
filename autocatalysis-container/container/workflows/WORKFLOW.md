# Workflow

The main pipeline's own document — the whole build/validate/deploy roster,
and how the session executing it decides what to do next. Replaces the old
two-file split (`BASE-WORKFLOW.md` shared across per-project-type files,
plus a separate hand-authored file per type) — there's now a single
document and a single roster of build/validate/deploy agents that Workflow
Planner composes a project-specific sequence from, rather than one fixed
file per project type.

**Not the first thing a session reads anymore (2026-09-03)** — that's
`MANAGE-PIPELINE.md` now, whose Project Manager starts a session that reads
*this* file as a genuine sibling process and then only checks on it
periodically, rather than being the same session that executes it. See
that file, and `implementation-status/BACKLOG.md`'s "management thread/
session separation" entry, for why.

---

## Your Role in the System

You (Claude) read this file (`/workflows/WORKFLOW.md`) and execute it end to
end. There is no separate orchestrator process *for this pipeline's own
steps* — you *are* the coordinator of the build, starting directly with
Workflow Planner below. (A separate management-pipeline session started
you and is checking on you periodically — see "Not the first thing a
session reads anymore" above — but it isn't inside your own execution
loop, and you don't wait on it or hand control to it.) For each step, you
read the named agent's definition file at `/agents/{slug}.md`, follow its
instructions (see `BASE-AGENT.md`), and then move to whatever Workflow
Planner's composed plan says comes next based on the outcome — confirming
that step's prerequisites are actually met, tracking phase transitions via
`eventLogged`, and recognizing when the whole roster has genuinely
completed (see "Workflow Completion" below) before you stop.

An "agent" is not a subprocess or a separate AI call — it's a role you adopt
by reading that file's instructions before doing the work it describes.
Announce which agent role you're acting as (e.g. via `eventLogged`)
before starting its steps, so the log reads as a clear sequence of
specialist hand-offs even though it's one continuous session.

**One real exception (2026-09-03): a `parallel_groups` entry Workflow
Coordinator hands back is a subprocess, genuinely** — not a role you adopt
yourself. Follow `skills/parallel-agent-dispatch.md` instead of executing
that group's steps one at a time: each member runs as a real sibling
`claude` process (the same mechanism the management pipeline uses to start
this session in the first place), and you wait for the whole group to
resolve before moving on. Currently the only such group is the Validation
& Deployment phase's `code-review`/`visual-validation`/`performance-
testing`/`accessibility-testing`/`security-audit` batch, whenever 2 or
more of them are included. **"Wait for the whole group to resolve" means
keep making tool calls in this same turn, not producing a final response
and expecting to be resumed** — you're a single non-interactive `claude
-p` process; ending your turn before the group resolves exits your whole
process with nothing left to act on the results (confirmed live, this
exact mistake stranded a real, genuine finding — see the skill's own Step
3 for the full account).

**Stuck detection is not this session's job anymore.** It used to be —
Project Manager's own in-the-moment judgment, made from inside whichever
step was currently executing. That's moved to the management pipeline
watching this one from outside, periodically, via Stuck Detector — a
different vantage point on purpose, not just a relocation of the same
check. If something goes wrong here, follow this file's own Error Handling
and each agent's own Error Handling section, escalating via
`requestEscalation` same as always; don't invent a self-monitoring loop to
replace what moved out.

---

## Base Agents (always available, not part of the composed sequence)

These agents aren't tied to what's being built — they coordinate this
pipeline's own execution rather than build/validate/deploy any part of the
project.

- **Workflow Planner** (`/agents/management/workflow-planner.md`) —
  invoked once, as the fixed first step of this pipeline, before any build
  step begins. Judges every agent in the Agent Roster below against the
  spec in a single upfront pass and records the resulting ordered plan
  (which agents run, in what order, which don't, and why) via
  `agentCompleted`. Not discretionary — always invoked, exactly once, at
  this fixed point, unlike the two agents below. Also records a
  non-binding skills/advisor `watchlist` from that same spec read (see its
  own file's Step 3a) — a heads-up for later agents, refined and relayed
  forward by Deployment Planner (the only agent besides this session's own
  execution loop that reads it) once the real stack decision exists, never
  a substitute for `BASE-AGENT.md`'s own required checks.

A base agent belongs here specifically because its job is generic across
whatever's being built. The two below are both discretionary, invoked by
this session's own judgment as it executes the composed plan, rather than
at a fixed point in it.

- **Session Logger** (`/agents/management/session-logger.md`) — invoked at
  a natural phase checkpoint once a run's raw `eventLogged` stream has
  grown too long for a human (or a later agent) to reconstruct
  "what's happened so far" from directly. Most shorter runs never need
  this — the raw stream stays readable end to end; it earns its place on a
  longer run.
- **Workflow Coordinator** (`/agents/management/workflow-coordinator.md`) —
  invoked at the start of a phase whose steps have genuinely non-linear
  dependencies (parallel tracks, an any-of prerequisite, a rejoin point)
  that a simple step-by-step execution of Workflow Planner's composed plan
  isn't built to reason about — always applies to the Validation &
  Deployment phase now, since its 5-agent independent batch (see that
  phase's own entry below) is exactly this shape whenever 2+ of them are
  included. A `parallel_groups` entry it hands back means real concurrent
  dispatch (2026-09-03, `skills/parallel-agent-dispatch.md`) — not
  same-session interleaving, which is what this used to be limited to
  before real sibling-process dispatch was proven safe.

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
  final gate before deployment. Almost always relevant. Sequential, before
  the parallel batch below — the "does this even build and pass its own
  suite" check; the deeper agents shouldn't spend cost auditing code that
  hasn't cleared it yet.
- **code-review** — always runs: loops through Deployment Planner's
  `advisor_watchlist` and invokes each named advisor for real against the
  finished code (not the spec). Real work only when the watchlist is
  non-empty — a complete, cheap pass otherwise, same shape as Security
  Audit's own baseline.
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
testing`/`security-audit` are a parallel batch (2026-09-03)** — confirmed
none reads another's own output via `getPreviousAgentOutput`, so once
Workflow Coordinator identifies 2+ of them as included (see its own file
and `skills/parallel-agent-dispatch.md`), they run as real concurrent
sibling processes rather than one at a time. Findings are collected across
the whole batch and routed together, not one at a time as each agent
finishes — see each one's own "Next Agent" section. Fewer than 2 included:
just run whichever ran directly, no dispatch needed.

- **requirements-tracer** — trace every acceptance criterion, individually,
  against concrete evidence that it's both built and tested. Runs after the
  parallel batch above resolves so it can also confirm their passes
  covered what the spec actually asked for, not just that nothing broke.
- **deployment-executor** — execute Deployment Planner's plan: deploy to
  the chosen platform. Deploys and hands off the URL; does not verify it.
- **deployment-validator** — independently confirm the deployment actually
  succeeded, using multiple genuinely different methods. After Deployment
  Executor.
- **customer-report** — write `CUSTOMER-REPORT.md`, a plain-language
  "what was tested and verified" summary for a non-technical reader. Reads
  the same validation/deployment results `reporting` does, translated for a
  different audience — not a substitute for `REPORT.md`. Always runs, right
  before Reporting.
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

Before stopping, confirm — don't assume — that the run is actually done:
read back Workflow Planner's recorded plan
(`getPreviousAgentOutput("workflow-planner")`) and, for each agent it
included, that agent's own file's Success Criteria section; call
`getProjectState()` and confirm its `executions[]` shows a completed (not
failed, not missing) execution for every included agent, with no
unresolved failure left open. This is a lightweight read-and-confirm over
data that already exists (the plan, each agent's stated Success Criteria,
the execution history), done directly by this session before it reports
itself finished — not a separate role's job, and not a new
`.project-state.json`-level `completion_check` tracking structure (that was
designed in real detail and deliberately shelved as solving an
already-solved problem speculatively; don't rebuild it without a real
encountered gap first).

Every run should meet at least:
- [ ] Every agent Workflow Planner included has executed successfully
      (`agentCompleted` reported for each)
- [ ] `.session-log.jsonl` reflects the full run, including skip reasons for
      any agent judged unnecessary
- [ ] All tests passing (both Frontend Developer's own suite and Backend
      Developer's, when it ran)
- [ ] This session's own completion check (above) confirms every included
      agent's own Success Criteria resolved — not a hardcoded list of
      specific agents here, since which validation agents ran is itself
      something Workflow Planner decided per spec
- [ ] Deployment Validator confirmed the deployment via the platform's own
      status API and a content-level check of the production alias — not
      just a deploy command that exited 0
- [ ] `REPORT.md` written to the run's durable location (Reporting)

Once this checklist is met, `eventLogged` a final summary and stop — don't
call additional agents "just to be thorough." The management pipeline
watching this one (see "Your Role in the System" above) picks up the
resolution from here; this session doesn't need to signal it directly.
