# Workflow

The main pipeline's own document — the whole build/validate/deploy roster,
and how the session executing it decides what to do next. Replaces the old
two-file split (`BASE-WORKFLOW.md` shared across per-project-type files,
plus a separate hand-authored file per type) — there's now a single
document and a single roster of build/validate/deploy agents that Plan
composes a project-specific sequence from, rather than one fixed file per
project type.

**Not the first thing a session reads anymore (2026-09-03)** — that's
`MANAGE-PIPELINE.md` now, whose Project Manager starts a session that reads
*this* file as a genuine sibling process and then only checks on it
periodically, rather than being the same session that executes it. See
that file, and `implementation-status/BACKLOG.md`'s "management thread/
session separation" entry, for why. **Environment Validator also moved
out (2026-09-05)** — it's now Project Manager's own first act, in the
management-pipeline session, before this file's session is ever dispatched
at all. A broken container is caught without ever spending a dispatch on
it. See `MANAGE-PIPELINE.md`.

---

## Your Role in the System

You (Claude) read this file (`/workflows/WORKFLOW.md`) and execute it end to
end. There is no separate orchestrator process *for this pipeline's own
steps* — you *are* the coordinator of the build, starting directly with
Plan below. (A separate management-pipeline session started you and is
checking on you periodically — see "Not the first thing a session reads
anymore" above — but it isn't inside your own execution loop, and you don't
wait on it or hand control to it.) For each step, you read the named
agent's definition file at `/agents/{slug}.md`, follow its instructions
(see `BASE-AGENT.md`), and then move to whatever Plan's composed structure
says comes next based on the outcome — confirming that step's prerequisites
are actually met, tracking phase transitions via `eventLogged`, and
recognizing when the whole roster has genuinely completed (see "Workflow
Completion" below) before you stop.

An "agent" is not a subprocess or a separate AI call — it's a role you adopt
by reading that file's instructions before doing the work it describes.
Announce which agent role you're acting as (e.g. via `eventLogged`)
before starting its steps, so the log reads as a clear sequence of
specialist hand-offs even though it's one continuous session.

**Your own coordinator-level narration (dispatch decisions, phase
transitions, anything before you've adopted your first named role) uses
`agent_slug: "main-pipeline"`** — see `BASE-AGENT.md`'s note on this.
Never `"project-manager"`: that's the management-pipeline session that
started you, a genuinely different, concurrently-running process, and
logging under its name makes the two indistinguishable in
`.session-log.jsonl`.

**Two real exceptions: a `parallel_groups` entry Plan's own Workflow
Coordinator component hands back is a subprocess, genuinely** — not a role
you adopt yourself. Follow `skills/parallel-agent-dispatch.md` instead of
executing that group's steps one at a time: each member runs as a real
sibling `claude` process (the same mechanism the management pipeline uses
to start this session in the first place), and you wait for the whole
group to resolve before moving on. **"Wait for the whole group to resolve"
means keep making tool calls in this same turn, not producing a final
response and expecting to be resumed** — you're a single non-interactive
`claude -p` process; ending your turn before the group resolves exits your
whole process with nothing left to act on the results (confirmed live,
this exact mistake stranded a real, genuine finding — see the skill's own
Step 3 for the full account).

A `parallel_groups` entry has two different shapes, both dispatched the
same way (see `skills/parallel-agent-dispatch.md`'s own Parameters): a
single-agent-role member (one agent, one step — the Validate phase's
5-agent batch, whenever 2 or more of its members are included) and a
per-service-sequence member (one service, a whole ordered list of steps —
Develop and Deploy, whenever this is a multi-service project). Both are
"genuinely independent work dispatched as real processes," just at
different granularity; you don't need to treat them differently beyond
following the skill.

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

## Single-Service vs. Multi-Service

Call `getProjectSpec()` unscoped (this session is never itself
`SERVICE_ID`-scoped — it's the one session with visibility across the
whole project) before Plan begins, to check `project_type`.

**`project_type !== "multi-service"` (the default, every spec before
2026-09-04):** everything below still applies, but every phase's
per-service/unified distinction is moot at N=1 — Develop and Deploy don't
need real sibling dispatch for a single service (nothing to run
concurrently with), so you just adopt each of their steps yourself,
directly, same as this file has always described. Nothing in this section
changes that path.

**`project_type === "multi-service"`:** the spec's own `services[]` array
(each `{ id, service_type, depends_on, requirements, acceptance_criteria }`)
is what Plan, Develop, and Deploy operate over. This session itself stays
unscoped throughout (`BUILD_DIR` = the repo root, per
`project-state-server.js`'s own scoping rules) — for any step classified
below as **unified**, you do the work yourself, in this same session,
addressing each service's own `services/{id}/` subtree explicitly by path
where the step is inherently service-specific (e.g. auditing
`services/backend/app/api/tickets/route.ts`), and reading/writing shared
concerns (a shared design system, a shared report) at whatever location
makes sense for the whole project. For any step classified below as
**per-service parallel**, you dispatch one real sibling process per
service via `skills/parallel-agent-dispatch.md`'s per-service-sequence
member shape — each sibling gets its own `SERVICE_ID`-scoped temp MCP
config (the skill handles this), so its own `execute_command`/`write_file`/
`git_commit` calls transparently stay inside its own `services/{id}/`
subtree with zero awareness of the other services. This replaced
`skills/multi-service-dispatch.md` (2026-09-05, retired) — that skill used
to dispatch a *whole separate copy of this file* per service, independently,
with no coordination between them; per-phase dispatch from inside one
session that already has the full-project view is what makes the unified
phases below possible at all.

---

## Base Agents (always available, not part of the composed sequence)

These agents aren't tied to what's being built — they coordinate this
pipeline's own execution rather than build/validate/deploy any part of the
project. Environment Validator used to be one of these; it's now Project
Manager's own, in the management pipeline, before this session even
starts — see `MANAGE-PIPELINE.md`.

- **Plan** (`/agents/management/workflow-planner.md` +
  `/agents/infrastructure/deployment-planner.md` +
  `/agents/management/workflow-coordinator.md`, one continuous pass) —
  invoked once, as the fixed first step of this pipeline, before any build
  step begins. Three distinct decisions, folded into one unified
  invocation rather than three separately-timed ones, because they're
  cheap decisions with a real correctness reason to be made *together*
  rather than independently per service (see each role's own file for its
  specific judgment):
  1. **Workflow Planner** judges every agent in the Design/Develop/Validate/
     Deploy roster below against the spec — for multi-service, against
     *every* service's own requirements at once, not N separate per-service
     judgments, so related decisions across services stay consistent rather
     than risking three independent judges reaching subtly different
     conclusions on overlapping concerns. Records the resulting ordered
     plan (which agents run, in what order, which don't, and why, per
     service) via `agentCompleted`. Also records the non-binding
     skills/advisor `watchlist` (see its own file's Step 3a).
  2. **Deployment Planner** decides platform/framework/database/auth per
     service, once the real stack decisions exist — for multi-service,
     with awareness of every service at once specifically so related
     services' decisions are actually *consistent* with each other (a
     frontend's auth expectations have to match what its depended-on
     backend actually chose — independent per-service judgment can't
     guarantee that, only a shared view can). Refines and relays Workflow
     Planner's watchlist (its own Step 4b).
  3. **Workflow Coordinator** produces the *rest* of this run's execution
     structure in the same pass, now that the full roster and stack
     decisions exist: which Design steps run unified (one pass, all
     services) vs. per-service (spec-driven — see the Design phase entry
     below), the `depends_on` graph Deploy will need, and the Validate
     phase's `parallel_groups` for its own 5-agent batch (workflow-planner's
     inclusion decision already fully determines this — no reason to wait
     until Validate actually starts to decide it). One invocation covering
     everything that used to require a second, separately-timed
     `workflow-coordinator` call at the start of Validate.
- **Session Logger** (`/agents/management/session-logger.md`) — invoked at
  a natural phase checkpoint once a run's raw `eventLogged` stream has
  grown too long for a human (or a later agent) to reconstruct
  "what's happened so far" from directly. Most shorter runs never need
  this — the raw stream stays readable end to end; it earns its place on a
  longer run.

---

## Agent Roster

Every agent below is judged by Plan's own Workflow Planner component
against the spec, once, up front — including the ones nearly every project
needs, which used to be assumed unconditionally as "core" within one fixed
per-project-type file. Read each agent's own file for its actual trigger
condition and full Purpose/Inputs/Outputs/Error Handling — entries below
are a terse index (one-line purpose, phase, known ordering dependency, and
— new, 2026-09-05 — how this step behaves in a multi-service project), not
a restatement of that logic.

Debuggers (`/agents/debug/`), advisors (`/agents/advisors/`), and the
situational infrastructure helpers (Dependency Resolver, OS Troubleshooter,
Process Manager) are deliberately not listed here — they're reactive,
invoked by another agent's own judgment during execution (an observed
failure, a specific technical symptom, discretionary consultation), not
something Plan judges against the spec up front. See `BASE-AGENT.md`'s
Decision-Making and Error Handling Frameworks for how those get invoked.

### Design
**Multi-service default: unified — one pass, all services.**
`architecture-designer` and `data-model-designer` are *always* unified,
never spec-driven: only a whole-project view can design consistent
cross-service conventions (resource/route ownership across services;
globally-unique keys and referential integrity across service-owned
databases) — independent per-service judgment structurally can't get this
right, since each invocation would only ever see its own service. This is
a correctness requirement, not a cost optimization, and costs nothing extra
for the common single-database case (it just degenerates to designing that
one service's schema).

`visual-designer`/`ux-designer`/`image-curator` unify **or** run
per-service — decided by Plan's Workflow Coordinator component, spec-driven
(unify by default when services share `customer_info`/branding intent; run
separately for a service whose own spec explicitly differentiates its
audience or experience — e.g. an internal staff tool vs. a public
customer-facing site legitimately want different UX). When run per-service,
dispatch as a `parallel_groups` per-service-sequence entry (parallel, not
serial — no cost saved by serializing a fast decision, only wall-clock lost).

- **architecture-designer** — plan resource/route organization (which
  resources nest under a related one's routes vs. get their own top-level
  prefix) and, when the spec has one, the login boundary within that same
  organization. See its own file for trigger condition. After Plan, before
  Data Model Designer.
- **data-model-designer** — design the database schema and relationships
  for every persistent resource; for multi-service, also the cross-service
  ID/integrity conventions where more than one service owns its own data.
  See its own file for trigger condition (its own independent signal, not
  the same as Architecture Designer's). After Architecture Designer (if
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

### Develop
**Multi-service default: per-service, fully parallel** — dispatched as a
`parallel_groups` per-service-sequence entry (see `skills/parallel-agent-
dispatch.md`), one sibling per service, each running its own included
steps below in order. This is the phase where real concurrency earns its
keep: genuinely independent, expensive work, no duplication to avoid.

- **test-writer** — write tests for every acceptance criterion. Almost
  always relevant. First step of this phase.
- **backend-developer** — apply the database migration, implement auth
  (a login boundary when one exists, service-to-service auth like an API
  key when that's what the spec calls for instead), and build CRUD API
  routes. See its own file for trigger condition (its own independent
  signal — persistent CRUD data, not a login requirement). After Test
  Writer, before Functional Testing.
- **functional-testing** — independently verify *this service's own code*
  in isolation, using mocks for anything it doesn't own — the backend-layer
  check (real DB, no other services) when Backend Developer ran; the
  frontend-layer check (mocked API responses, no real backend needed) when
  Frontend Developer ran and there's nothing further after it in this
  service's own Develop phase. Generalized 2026-09-05 from a backend-only
  step to "this service's own isolation gate, positioned last in its own
  Develop phase" — see its own file's When Called. Runs once after
  Backend Developer (if it ran and nothing else in this phase follows), and
  again after Frontend Developer (if it ran) — the same check, applied at
  whichever point is actually the end of this service's own Develop work.
- **integration-developer** — connect any third-party service the spec's
  acceptance criteria specifically name, via its real API. See its own file
  for trigger condition. After Functional Testing (backend pass), before
  Frontend Developer.
- **frontend-developer** — build UI components and pages to make the tests
  pass. See its own file for trigger condition. Followed by Functional
  Testing's frontend-layer pass when it ran.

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
  finding to the responsible service's developer immediately (same
  same-session fix loop that already works — a defect found here is
  visible to *this* session either way, unified across every service's own
  `services/{id}/` code, so "which service owns the fix" is never a
  cross-process question the way it would be if this ran per-service).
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
Plan's Workflow Coordinator component identifies 2+ of them as included
(decided at Plan time now, not re-derived here — see the Base Agents entry
above), they run as real concurrent sibling processes rather than one at a
time. Findings are collected across the whole batch and routed together,
not one at a time as each agent finishes — see each one's own "Next Agent"
section. Fewer than 2 included: just run whichever ran directly, no
dispatch needed. For multi-service, this batch examines the whole project
in one pass per check-type (one `security-audit` covering every service,
not one per service) — this is also where a shared/duplicated defect
across services (e.g. the same design-system contrast issue independently
present in two frontends) gets found and fixed once instead of rediscovered
per service.

- **requirements-tracer** — trace every acceptance criterion, individually
  — for every service, in one pass — against concrete evidence that it's
  both built and tested. Runs after the parallel batch above resolves so it
  can also confirm their passes covered what the spec actually asked for,
  not just that nothing broke.

### Deploy
**Multi-service default: per-service, parallel** — dispatched as a
`parallel_groups` per-service-sequence entry, same as Develop. Starts only
once the entire unified Validate phase above has cleared for the whole
project — deploying is pointless while a cross-service defect Validate
would have caught is still unresolved. Not fully independent, though:
respects the `depends_on` graph Plan's Workflow Coordinator component
noted — a dependent service's Deployment Executor waits on its
dependency's real URL (see that agent's own Step 1b), same proven
bounded-poll mechanism as before.

- **deployment-executor** — execute Deployment Planner's plan: deploy to
  the chosen platform. Deploys and hands off the URL; does not verify it.

### Report
**Always unified — one pass, whole project, after every service's
`deployment-executor` resolves** (respecting the `depends_on` order
internally, i.e. after the last service in the dependency chain finishes
deploying):

- **deployment-validator** — independently confirm the deployment actually
  succeeded, using multiple genuinely different methods. For multi-service,
  this is also the production smoke test across the *real deployed*
  system — does a dependent service's live instance actually reach its
  dependency's live instance — in the same pass as confirming each
  individual service's own deployment, not a separate bolted-on check.
- **customer-report** — write `CUSTOMER-REPORT.md`, a plain-language
  "what was tested and verified" summary for a non-technical reader. Reads
  the same validation/deployment results `reporting` does, translated for a
  different audience — not a substitute for `REPORT.md`. Always runs, right
  before Reporting. One report for the whole project, not one per service.
- **reporting** — write `REPORT.md` for the run as a workflow step, not a
  manual afterthought. Last step; project is complete once this succeeds.
  One report for the whole project, not one per service.

Within a phase, an excluded step is simply skipped — the next included step
picks up from whatever the previous included step handed off, same as
before. Reactive hand-offs an agent's own file describes (e.g. E2E Testing
calling `architecture-designer` when a failure looks structural) still
apply regardless of the composed plan — those aren't scheduled steps, they
happen in response to what's actually found during execution.

---

## Prerequisites (every run)

- Container running with healthy environment — verified by Project
  Manager's own Environment Validator step before this session is even
  dispatched (see `MANAGE-PIPELINE.md`)
- Project spec at `/workspace/.spec.json`
- `/agents`, `/skills`, and `/workflows` mounted/accessible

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
read back Plan's recorded roster
(`getPreviousAgentOutput("workflow-planner")`) and, for each agent it
included (across every service, for multi-service), that agent's own
file's Success Criteria section; call `getProjectState()` and confirm its
`executions[]` shows a completed (not failed, not missing) execution for
every included agent, with no unresolved failure left open. This is a
lightweight read-and-confirm over data that already exists (the plan, each
agent's stated Success Criteria, the execution history), done directly by
this session before it reports itself finished — not a separate role's
job, and not a new `.project-state.json`-level `completion_check` tracking
structure (that was designed in real detail and deliberately shelved as
solving an already-solved problem speculatively; don't rebuild it without a
real encountered gap first).

Every run should meet at least:
- [ ] Every agent Plan included has executed successfully (`agentCompleted`
      reported for each) — for every service, for multi-service
- [ ] `.session-log.jsonl` reflects the full run, including skip reasons for
      any agent judged unnecessary
- [ ] All tests passing (every service's own Develop-phase suite, and the
      unified E2E Testing suite)
- [ ] This session's own completion check (above) confirms every included
      agent's own Success Criteria resolved — not a hardcoded list of
      specific agents here, since which validation agents ran is itself
      something Plan decided per spec
- [ ] Deployment Validator confirmed the deployment via the platform's own
      status API and a content-level check of the production alias — not
      just a deploy command that exited 0
- [ ] `REPORT.md` written to the run's durable location (Reporting)

Once this checklist is met, `eventLogged` a final summary and stop — don't
call additional agents "just to be thorough." The management pipeline
watching this one (see "Your Role in the System" above) picks up the
resolution from here; this session doesn't need to signal it directly.
