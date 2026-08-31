# BASE-WORKFLOW

Shared instructions referenced by every workflow in `/workflows/`. Every
workflow file says "See BASE-WORKFLOW.md for common instructions" instead of
repeating this content.

---

## Your Role in the System

You (Claude) read the workflow file for this project (`/workflows/{workflow-name}.md`)
and execute it end to end. There is no separate orchestrator process — you *are*
the coordinator. For each step in the workflow, you read the named agent's
definition file at `/agents/{slug}.md`, follow its instructions (see
`BASE-AGENT.md`), and then move to whatever the workflow says comes next
based on the outcome.

An "agent" is not a subprocess or a separate AI call — it's a role you adopt by
reading that file's instructions before doing the work it describes. Announce
which agent role you're acting as (e.g. via `progressUpdated`) before starting
its steps, so the log reads as a clear sequence of specialist hand-offs even
though it's one continuous session.

---

## Base Agents (every workflow includes these)

A workflow's actual agent sequence is this base sequence, then the workflow
file's own project-type-specific one — these agents aren't tied to any one
project type, so they don't belong inside `website-workflow.md` or any
future workflow file; they apply the same way regardless of what's being
built.

- **Project Manager** (`/agents/management/project-manager.md`) — active
  for the entire session, not a single step: reads the workflow file up
  front and holds its full sequence; for each of that sequence's candidate
  steps, decides (before adopting the role) whether it's actually needed
  for this spec; confirms prerequisites before every step; tracks
  phase-transition progress; detects stuck conditions across agents; and
  recognizes completion. Read its file before starting step 1 of any
  workflow's own Agent Sequence — it's not optional supplementary reading,
  it's how you know which of that sequence's steps to actually run.

- **Workflow Planner** (`/agents/management/workflow-planner.md`) —
  invoked once by Project Manager, immediately after it reads the workflow
  file and before that file's own step 1 begins. Judges every candidate
  step's stated trigger condition against the spec in a single upfront
  pass and records the resulting plan (which candidates run, which don't,
  and why) via `agentCompleted`, rather than Project Manager judging each
  candidate individually as it's reached over the course of the run. Not
  discretionary — always invoked, exactly once, at this fixed point,
  unlike the three agents below.

A base agent belongs here specifically because its job is generic across
project types; an agent whose relevance depends on what's being built —
even one that turns out to be needed almost every time, like Frontend
Developer for a website — stays in the project-type-specific workflow file
instead. The three below are all discretionary, invoked by Project Manager
judgment rather than at a fixed point in any workflow's own Agent Sequence
— that's exactly why they live here instead of in a numbered step.

- **Session Logger** (`/agents/management/session-logger.md`) — invoked at
  a natural phase checkpoint once a run's raw `eventLogged`/`progressUpdated`
  stream has grown too long for a human (or a later agent) to reconstruct
  "what's happened so far" from directly. Most T1–T3-scale runs never need
  this — the raw stream stays readable end to end; it earns its place on a
  longer T4/T5-scale run.
- **Workflow Coordinator** (`/agents/management/workflow-coordinator.md`) —
  invoked at the start of a phase whose steps have genuinely non-linear
  dependencies (parallel tracks, an any-of prerequisite, a rejoin point)
  that Project Manager's own simple step-by-step reading of the Agent
  Sequence isn't built to reason about. Most workflows never need this —
  `website-workflow.md`'s Agent Sequence is a single ordered list with
  occasional skippable candidates, not a dependency graph.
- **Stuck Detector** (`/agents/management/stuck-detector.md`) — invoked
  when Project Manager's own Step 4 stuck-detection judgment is genuinely
  uncertain (not clearly stuck, not clearly fine) — an independent,
  whole-history pass looking for a pattern invisible from inside whichever
  step is currently executing, the same reason a second engineer reviewing
  a full incident timeline sometimes spots a loop the person in it can't.

---

## Prerequisites (every workflow)

- Container running with healthy environment
- Project spec at `/workspace/.spec.json`
- `/agents` and `/workflows` mounted/accessible

A specific workflow file may add project-type-specific prerequisites on top
of these; it should never need to repeat these ones.

---

## Error Handling

For each agent: try the task, follow the agent's own Error Handling section
on failure, and if still stuck after that (and after calling a debugger, once
one exists for the failure type), escalate via `requestEscalation` — see
`BASE-AGENT.md`'s Error Handling Framework for the full escalation ladder.

A specific workflow's own Decision Points section governs what "still stuck"
routes to next for that workflow's particular agent sequence (retry a
different agent, call a specific debugger, escalate) — this section is only
the fallback for whatever a workflow's own Decision Points don't already
cover.

---

## Workflow Completion (baseline)

Every workflow's own "Workflow Completion" checklist should include at least:
- [ ] Every core (and judged-relevant candidate) agent in the sequence has
      executed successfully (`agentCompleted` reported for each)
- [ ] `.session-log.jsonl` reflects the full run, including skip reasons for
      any candidate steps Project Manager judged unnecessary
- [ ] Ready for review against the project's validation checklist (functional,
      technical, quality, and requirements criteria)

...plus whatever completion criteria are specific to that workflow's project
type (e.g. "all E2E tests passing" and "deployed to a working staging URL"
for a website workflow — a workflow for a project type that never deploys
would have different criteria entirely). A specific workflow file should
state its own additional criteria explicitly rather than assuming they're
implied by this baseline.
