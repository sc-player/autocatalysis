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

## Prerequisites (every workflow)

- Container running with healthy environment
- Project spec at `/workspace/.spec.json`
- `/agents` and `/workflows` mounted/accessible
- Before starting step 1, read `/agents/management/project-manager.md` — it
  documents the coordinating role you hold for the entire session (stuck
  detection across agents, completion tracking), distinct from and in
  addition to `BASE-AGENT.md`'s per-agent framework.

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
- [ ] Every agent in the sequence has executed successfully (`agentCompleted`
      reported for each)
- [ ] `.session-log.jsonl` reflects the full run
- [ ] Ready for review against the project's validation checklist (functional,
      technical, quality, and requirements criteria)

...plus whatever completion criteria are specific to that workflow's project
type (e.g. "all E2E tests passing" and "deployed to a working staging URL"
for a website workflow — a workflow for a project type that never deploys
would have different criteria entirely). A specific workflow file should
state its own additional criteria explicitly rather than assuming they're
implied by this baseline.
