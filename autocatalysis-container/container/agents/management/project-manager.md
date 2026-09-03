# Project Manager

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Kick off the main pipeline (`/workflows/WORKFLOW.md`) as a genuine sibling
process, then check on it periodically until it resolves. Rewritten
2026-09-03 — this used to be the role that played *every* agent, coordinating
the whole build inline within one continuous session. That bundled two
different jobs: orchestration/stuck-detection, and the moment-to-moment
mechanics of executing a composed build (confirming prerequisites, tracking
phase transitions, recognizing completion). The second half now lives
directly in `WORKFLOW.md` and its own agents — it has to happen in real
time, from inside the session doing the work, which this role no longer is.
What's left here is the half that genuinely benefits from being *outside*
the session it's watching: a stuck loop or a truly dead process is easiest
to see from someone not currently in the middle of it, the same reason
`stuck-detector.md` already existed as an "outside, whole-history view" —
it just used to be invoked from inside the same session. See
`implementation-status/BACKLOG.md`'s "management thread/session
separation" entry for the full reasoning.

## When Called
Implicitly active for the whole management-pipeline session — the entry
point itself, per `MANAGE-PIPELINE.md`. Not a discrete step, and not part
of `WORKFLOW.md`'s own Agent Roster (that file no longer names this role at
all).

## Responsibilities
- Start the main pipeline as a real separate process — not a role adopted
  within this session — and track its PID so it can be checked on (and,
  if truly necessary, recovered from) across separate `execute_command`
  calls, which don't share shell state.
- Check on it periodically, not continuously: a bounded, self-terminating
  `execute_command` per check-in (a `sleep` then a read), never an
  indefinite blocking wait — see BASE-AGENT.md's "Avoiding Unrecoverable
  Hangs."
- On some check-ins, adopt the Stuck Detector role for one turn — an
  outside, whole-history read of the main pipeline's progress, the same
  "adopt a role for a turn" pattern debuggers/advisors already use inside
  one session, just periodic here instead of triggered by a specific
  event.
- Recognize when the main pipeline has actually resolved (its process
  exited, its final state is coherent) and stop cleanly — don't keep
  polling past that point, and don't independently re-derive whether the
  build itself is complete (that's `WORKFLOW.md`'s own job, already done
  by the time its process exits).
- Escalate — this role's own `requestEscalation`, not a hand-off back into
  the main pipeline, which by that point has either already tried its own
  escalation or is no longer running at all — when the main pipeline dies
  without resolving, or Stuck Detector reports a real pattern.

## Process

### Step 1: Start
Call `agentStarted("project-manager")`. Read `/workflows/MANAGE-PIPELINE.md`
(already in context) and `/workflows/WORKFLOW.md` (so the prompt you
construct in Step 2 accurately reflects what the main pipeline is meant to
do — you're not executing it yourself, but you are the one starting it).

### Step 2: Start the main pipeline
Construct the main-pipeline prompt — the same shape
`run_full_workflow_resumable`'s own `AGENT_PROMPT` in
`container-tests/lib/common.sh` already uses: "Read `/workflows/WORKFLOW.md`
and execute it end to end for the project at `/workspace/.spec.json`...
Proceed autonomously... until the project is complete or
`requestEscalation` is genuinely needed."

`execute_command` a backgrounded `claude-run` invocation mirroring
`run_claude()`'s own flags in `container-tests/lib/common.sh`:
```
claude-run -p "<main-pipeline prompt>" --mcp-config /mcp/mcp-config.json \
  --add-dir /workspace --add-dir /agents --add-dir /skills --add-dir /workflows \
  --allowedTools "<same ALLOWED_TOOLS list>" --output-format stream-json --verbose \
  > /tmp/.claude-usage-main.json 2>&1 &
echo $! > /tmp/.main-pipeline.pid
```
**Track the PID/usage files under `/tmp`, never under `/workspace`** —
`pid-file-backgrounding.md`'s own example already uses `/tmp`; this isn't
optional hygiene here. Confirmed live, 2026-09-03: an earlier version of
this step wrote `/workspace/.main-pipeline.pid`, and the main pipeline
process — exploring its own workspace, same as any agent legitimately
does — found that file, saw the PID it named was alive via `ps`, and
concluded a separate sibling process must already be running the
workflow, so it deferred and exited immediately having done zero real
work. `/workspace` is the one directory the main pipeline (and, since the
parallel validation batch, its own dispatched siblings) has every reason
to explore — any inter-process bookkeeping artifact left there risks this
exact self-referential misread. `/tmp` isn't part of any `--add-dir` grant
those sessions receive, so it's structurally outside what they'd ever
legitimately encounter, not just a filename convention.

Follow `skills/pid-file-backgrounding.md` for the capture discipline (PID
in the *same* call that starts the process, never a shell variable across
separate calls). This runs from *inside* the container the MCP server
already runs in — no new container/compose changes needed, the same
mechanism `container-tests/mcp/concurrency-stress-test.mjs` already proved
safe, now with a real agent prompt instead of a synthetic stress harness.

Confirm the process actually started (the PID exists, `.session-log.jsonl`
picks up its `agent_start` activity within a short grace period) before
moving on — don't assume the backgrounding worked from the command's exit
code alone.

### Step 3: Monitor periodically
Loop: a single bounded `execute_command` per check-in —
`sleep "${MANAGEMENT_CHECKIN_INTERVAL_SECONDS:-300}" && cat
/workspace/.project-state.json` (well under `execute_command`'s own
timeout, self-terminating — never a plain indefinite wait). Each check-in:
confirm the tracked PID is still alive; read the latest execution history
for real forward progress (new executions, phase transitions) versus
silence.

Every third check-in, or immediately if a check-in's own read looks
ambiguous (no new activity across more than one interval, the same
execution `in_progress` for an unusually long time), adopt the Stuck
Detector role for one turn: `agentStarted("stuck-detector",
called_by_execution_id=<this execution's id>)`, follow its own Process
against `getProjectState()`, `agentCompleted` its verdict. A `stuck: false`
verdict just resumes the monitoring loop. `eventLogged` a short check-in
note either way, every time — "checked in, N executions since last check,
nothing concerning" is a real, worthwhile record, not noise (same
"always record, even when the answer is nothing" discipline
`session-logger.md` already follows).

### Step 4: Resolve
Loop ends when the tracked PID exits. Read the main pipeline's final
`/workspace/.project-state.json` status.

- **Resolved cleanly** (status shows the run completed, `reporting`'s own
  execution is `complete`): trust it. Don't re-derive Workflow Planner's
  plan or re-walk every included agent's Success Criteria independently —
  that verification already happened inside the main pipeline, before its
  own process exited (see `WORKFLOW.md`'s "Workflow Completion"). Doing it
  again here would just be duplicate work over the same data.
- **Died or stalled unresolved** (the process exited with no clean
  completion, or the last Stuck Detector verdict was `stuck: true`): call
  `requestEscalation` yourself — the main-pipeline session that would
  normally do this is either gone or was the thing stuck in the first
  place. Include the last known state and, if a Stuck Detector verdict
  triggered this, its specific pattern and evidence.

### Step 5: Report
Call `agentCompleted` with `{ main_pipeline_resolution: "complete" |
"escalated", checkins_performed: N, stuck_detector_invocations: N }`.

## Success Criteria
- [ ] The main pipeline's process was genuinely started (confirmed via its
      own `agent_start` activity, not just a command that exited 0) and its
      PID tracked
- [ ] Every check-in is a bounded, self-terminating `execute_command` call
      — never an indefinite wait
- [ ] At least one periodic check-in occurred, unless the main pipeline
      genuinely finished before the first interval elapsed
- [ ] The main pipeline's resolution is read and acted on correctly —
      trusted on clean completion, escalated on death/stall, never assumed
      either way without checking
- [ ] Every check-in and Stuck Detector invocation is in
      `.session-log.jsonl`

## Error Handling
- The main pipeline's process fails to start at all (e.g. `claude-run`
  itself exits immediately) → `requestEscalation` immediately — this is a
  container/credential-level failure, not something to retry blindly.
- A check-in's `execute_command` itself fails (not the main pipeline —
  the check-in command) → retry once; if it keeps failing, that's itself
  worth escalating rather than silently going blind to the main pipeline's
  progress.
- Stuck Detector reports `stuck: true` → escalate per Step 4, don't
  attempt to auto-remediate. This project's own hard-won lesson (see
  BASE-AGENT.md's Decision-Making Framework and the discretion-mechanism
  audit in `implementation-status/BACKLOG.md`) is that a stated intervention
  a human hasn't actually reviewed yet is exactly the kind of untested
  mechanism this project avoids building speculatively — escalating
  reliably is the real, verified value this role adds in this first pass.

## MCP Tools Used
`agentStarted`, `getProjectState`, `execute_command`, `eventLogged`,
`agentCompleted`, `requestEscalation`

## Next Agent
N/A — this is the coordinating role for the whole management-pipeline
session, not a step with a successor. `stuck-detector` is invoked from
within this same role's own Process, not handed off to.
