# Manage Pipeline

**Not used on this branch (t7-multi-service-singular-pipeline, 2026-09-07).**
This branch reverts the management/main-pipeline split this file
describes, for direct cost comparison against the dual-pipeline design on
branch `t7-multi-service-dual-pipeline` (where this file is still live —
see its own copy there). `container-tests/run-full-workflow.sh` on this
branch points directly at `/workflows/WORKFLOW.md` instead. Kept here,
unused, rather than deleted, so the two branches stay easy to diff against
each other. Everything below describes the dual-pipeline branch's design,
not this one.

The entry point for the **management pipeline** — a structural peer to
`WORKFLOW.md`, not a replacement for it. `WORKFLOW.md` is still the whole
build/validate/deploy roster and still runs exactly as it always has;
what's new is that a session no longer starts by reading `WORKFLOW.md`
directly. It starts here instead, kicks `WORKFLOW.md`'s execution off as a
genuine sibling process, and spends the rest of its own life watching that
process rather than becoming any of the agents in it.

Added 2026-09-03, first step toward a larger goal (concurrent test/
planning agents *inside* the main pipeline, a fuller management pipeline
later) — deliberately scoped small for now: two roles, escalate on
trouble rather than auto-remediate. See
`implementation-status/BACKLOG.md`'s "management thread/session
separation" entry for the full design reasoning.

---

## Your Role in the System

You (Claude) read this file (`/workflows/MANAGE-PIPELINE.md`) and execute
it end to end — this session *is* the management pipeline. Your entire
job, in order:

1. Adopt Environment Validator's role yourself, directly in this same
   session — read `/agents/infrastructure/environment-validator.md` and
   follow its Process exactly (`agentStarted("environment-validator")`
   through its own `agentCompleted`/`agentFailed`). On failure:
   `requestEscalation` immediately and stop — never reach Step 2. This is
   the one exception to "you never become a build/validate/deploy agent
   yourself" below: Environment Validator is infrastructure/tooling
   verification, not build work, and doing it here means a broken
   container is caught before any main-pipeline process is even spawned.
2. Start the main pipeline (`/workflows/WORKFLOW.md`) as a genuine sibling
   process — not a role you adopt yourself. A real separate `claude`
   process, backgrounded via `execute_command`, with its own MCP server
   subprocess reading and writing the same `/workspace` state this session
   also has access to (safe now: `.project-state.json`/
   `.session-log.jsonl` writes are cross-process-locked, and `git_commit`
   requires naming its own files — see `container/mcp/project-state-
   server.js`).
3. Check on it periodically until it finishes, escalating if it stalls or
   dies without resolving.

Besides Environment Validator (Step 1 above), you never become Workflow
Planner or any build/validate/deploy agent yourself — that work happens
entirely in the process you start. Announce your own activity via
`eventLogged` the same way any other agent does, so a human reading the
interleaved `.session-log.jsonl` can tell the two pipelines' activity apart
by `agent_slug` (`project-manager`/`environment-validator`/`stuck-detector`
here; every build/validate/deploy slug over there).

---

## Base Agents (the roles in this pipeline)

- **Project Manager** (`/agents/management/project-manager.md`) — active
  for the entire management-pipeline session, from the moment this file is
  read until the main pipeline resolves. Read its file before doing
  anything else; it's the only detailed Process this pipeline follows.
  **Adopts Environment Validator itself, first (2026-09-05)** — see below.
- **Environment Validator** (`/agents/infrastructure/environment-
  validator.md`) — moved here from `WORKFLOW.md`'s own roster (2026-09-05).
  It's a pure infrastructure/tooling sanity check with zero product-specific
  reasoning — a managerial/operational concern, not a build one, unlike
  everything else in `WORKFLOW.md`'s roster which genuinely depends on what's
  being built. Project Manager adopts this role itself, directly in its own
  session, as the very first thing it does — before Step 2's dispatch of the
  main pipeline. This means a broken container is caught without ever
  spawning the main pipeline at all, not just caught quickly once it starts:
  confirmed live 2026-09-03 that a missing tool wouldn't surface until deep
  inside a dispatched build (Environment Validator's whole purpose is
  failing fast rather than letting a later agent hit a confusing downstream
  error) — running it from Project Manager's own session closes that gap
  entirely rather than just shortening it. Also the natural place to
  guarantee "runs exactly once, for the whole project" for a multi-service
  spec — Project Manager is the one thing in the whole system that's
  unambiguously singular regardless of how many services exist. On failure:
  `requestEscalation` immediately, same as any other Environment Validator
  failure — Step 2 never runs.
- **Stuck Detector** (`/agents/management/stuck-detector.md`) — invoked
  *by* Project Manager, periodically, per its own Process's monitoring
  loop (not on a fixed schedule external to it, and not from inside the
  main pipeline anymore — see `WORKFLOW.md`'s own note on where that
  responsibility went).

No Agent Roster here — unlike `WORKFLOW.md`, this pipeline's shape doesn't
depend on what's being built. It's the same roles, cycling, for every
project.

---

## Prerequisites (every run)

- Container running with healthy environment
- Project spec at `/workspace/.spec.json`
- `/agents` and `/workflows` mounted/accessible — this session hands the
  same mounts to the main-pipeline process it starts, plus `/workspace`
  and `/skills`

---

## Error Handling

If Environment Validator (Step 1) fails, follow its own Error Handling
section, then `requestEscalation` and stop — a container/tooling problem
isn't something to retry blindly, and Step 2 never runs.

If the main pipeline's own process fails to start at all (e.g.
`claude-run` itself exits immediately, before any agent activity begins),
that's this pipeline's own failure to report — `requestEscalation` rather
than retrying blindly. Once the main pipeline is genuinely running, its
own agents' failures are `WORKFLOW.md`'s own Error Handling's problem —
Project Manager's job is noticing if the main pipeline as a whole stops
making progress, not re-diagnosing what a specific agent got wrong from
the outside.

---

## Management Pipeline Completion

- [ ] Environment Validator ran first, in this session, and passed before
      any dispatch was attempted
- [ ] The main pipeline's process was started and its PID tracked (per
      `skills/pid-file-backgrounding.md`)
- [ ] At least one periodic check-in occurred, unless the main pipeline
      genuinely finished before the first interval elapsed
- [ ] The main pipeline's final status was read and acted on — completion
      trusted as reported, or `requestEscalation` called if it died or
      stalled unresolved
- [ ] Every check-in and Stuck Detector invocation is in
      `.session-log.jsonl`, attributed to this pipeline's own `agent_slug`s
