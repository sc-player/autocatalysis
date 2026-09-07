# Project Manager

**Not used as a separate role/file on this branch
(t7-multi-service-singular-pipeline, 2026-09-07).** This branch reverts the
management/main-pipeline split this file's Process describes — Environment
Validator and everything downstream now live directly in `WORKFLOW.md`'s
own roster, executed by one continuous session, for direct cost comparison
against the dual-pipeline design on branch `t7-multi-service-dual-pipeline`
(where this file is still live). `agent_slug: "project-manager"` is still
used on this branch, but only as the label for that one session's own
coordinator-level narration (see `WORKFLOW.md`'s "Your Role in the
System") — not a separate process or file-defined role. Kept here, unused,
rather than deleted, so the two branches stay easy to diff against each
other. Everything below describes the dual-pipeline branch's design, not
this one.

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Verify the environment is sane, kick off the main pipeline
(`/workflows/WORKFLOW.md`) as a genuine sibling process, then check on it
periodically until it resolves. Rewritten 2026-09-03 — this used to be the
role that played *every* agent, coordinating the whole build inline within
one continuous session. That bundled two different jobs: orchestration/
stuck-detection, and the moment-to-moment mechanics of executing a composed
build (confirming prerequisites, tracking phase transitions, recognizing
completion). The second half now lives directly in `WORKFLOW.md` and its
own agents — it has to happen in real time, from inside the session doing
the work, which this role no longer is. What's left here is the half that
genuinely benefits from being *outside* the session it's watching: a stuck
loop or a truly dead process is easiest to see from someone not currently
in the middle of it, the same reason `stuck-detector.md` already existed
as an "outside, whole-history view" — it just used to be invoked from
inside the same session. See `implementation-status/BACKLOG.md`'s
"management thread/session separation" entry for the full reasoning.

**Environment Validator folded in here too (2026-09-05)** — a pure
infrastructure/tooling sanity check has more in common with this role's own
"is there a viable environment to work in at all" concern than with any
build/validate/deploy agent's product-specific reasoning. Running it from
this session, before the main pipeline is ever dispatched, means a broken
container is caught without spending a dispatch on it at all — not just
caught quickly once one starts. See `MANAGE-PIPELINE.md`'s own Base Agents
entry for the full reasoning.

**Multi-service dispatch is no longer this role's own concern (2026-09-05)**
— `skills/multi-service-dispatch.md` is retired. `WORKFLOW.md`'s own
executing session now handles a multi-service project's per-phase parallel
dispatch (Develop, Deploy, and Design when the spec calls for it) directly,
from inside itself, since it's the one session with visibility across every
service already. This role always dispatches exactly one main-pipeline
sibling, single-service or multi-service alike — see `WORKFLOW.md`'s own
"Single-Service vs. Multi-Service" section for what that one sibling does
internally.

## When Called
Implicitly active for the whole management-pipeline session — the entry
point itself, per `MANAGE-PIPELINE.md`. Not a discrete step, and not part
of `WORKFLOW.md`'s own Agent Roster (that file no longer names this role at
all).

## Responsibilities
- Verify the container's own environment is sane (tools, env vars,
  workspace) before spending anything on a dispatch that would only fail
  downstream anyway — adopting Environment Validator's role directly.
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
  escalation or is no longer running at all — when Environment Validator
  fails, when the main pipeline dies without resolving, or Stuck Detector
  reports a real pattern.

## Process

### Step 1: Start
Call `agentStarted("project-manager")`. Read `/workflows/MANAGE-PIPELINE.md`
(already in context) and `/workflows/WORKFLOW.md` (so the prompt you
construct in Step 3 accurately reflects what the main pipeline is meant to
do — you're not executing it yourself, but you are the one starting it).

### Step 2: Verify the environment
Adopt Environment Validator's role directly, in this same session — read
`/agents/infrastructure/environment-validator.md` and follow its Process
exactly: `agentStarted("environment-validator")`, its own Steps 2-4
(tools, env vars, workspace + shared-repo `git init`), then
`agentCompleted`/`agentFailed`. **Do this yourself; don't dispatch it as a
separate process** — there's nothing to parallelize (it's one check) and
the whole point is catching a broken container before spending a dispatch
on anything. On failure, follow its own Error Handling, then
`requestEscalation` and stop — do not proceed to Step 3.

### Step 3: Start the main pipeline
Construct the main-pipeline prompt — the same shape
`run_full_workflow_resumable`'s own `AGENT_PROMPT` in
`container-tests/lib/common.sh` already uses: "Read `/workflows/WORKFLOW.md`
and execute it end to end for the project at `/workspace/.spec.json`...
Proceed autonomously... until the project is complete or
`requestEscalation` is genuinely needed." Always the same prompt,
single-service or multi-service alike — `WORKFLOW.md`'s own session
decides internally how to handle whichever the spec turns out to be (see
its own "Single-Service vs. Multi-Service" section).

Before launching, `mkdir -p /workspace/.usage-logs` and write a temp
mcp-config to `/tmp/.mcp-config-main-pipeline.json`, mirroring
`/mcp/mcp-config.json` but with `USAGE_LOG_PATH` added to `env` (no
`SERVICE_ID` — this session stays unscoped):
```json
{
  "mcpServers": {
    "project-state": {
      "command": "node",
      "args": ["/mcp/project-state-server.js"],
      "env": { "WORKSPACE_DIR": "/workspace", "USAGE_LOG_PATH": "/workspace/.usage-logs/main-pipeline-<timestamp>.json" }
    }
  }
}
```
This is what lets the main pipeline's own real token usage survive
container teardown and be correctly attributed later (2026-09-06 — see
`project-state-server.js`'s own "Usage-log attribution" section and
`container/bin/compute-agent-report.js`): every `agentStarted` call this
session's own MCP server records gets tagged with exactly which file its
real usage data lives in, instead of that data only ever existing in a
`/tmp` file lost the moment the container tears down. Use a fresh
timestamp per dispatch attempt (including a recovery re-dispatch after an
interruption) — never overwrite a prior attempt's file.

`execute_command` a backgrounded `claude-run` invocation mirroring
`run_claude()`'s own flags in `container-tests/lib/common.sh`, using the
temp config just written and redirecting its own stream to the *same* path
named in that config's `USAGE_LOG_PATH`:
```
claude-run -p "<main-pipeline prompt>" --mcp-config /tmp/.mcp-config-main-pipeline.json \
  --add-dir /workspace --add-dir /agents --add-dir /skills --add-dir /workflows \
  --allowedTools "<same ALLOWED_TOOLS list>" --output-format stream-json --verbose \
  > /workspace/.usage-logs/main-pipeline-<timestamp>.json 2>&1 &
echo $! > /tmp/.main-pipeline.pid
```
**Track the PID file under `/tmp`, never under `/workspace`** —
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
legitimately encounter, not just a filename convention. **This risk is
specific to PID files, not the usage-log file above** — a
`.usage-logs/main-pipeline-*.json` telemetry dump carries no PID for
anything to misread as "a sibling is already running," so it's safe (and
necessary, for durability) to put it under `/workspace` even though the
PID file itself must stay under `/tmp`.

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

### Step 4: Monitor periodically
Loop: a single bounded `execute_command` per check-in —
`sleep "${MANAGEMENT_CHECKIN_INTERVAL_SECONDS:-300}" && cat
/workspace/.project-state.json` (well under `execute_command`'s own
timeout, self-terminating — never a plain indefinite wait). Each check-in:
confirm the tracked PID is still alive; read the latest execution history
for real forward progress (new executions, phase transitions) versus
silence. For a multi-service project, this history will show multiple
distinct `service_id`s once `WORKFLOW.md`'s own session reaches a
per-service parallel phase (Develop, Deploy, or per-service Design) —
that's its own internal dispatch, not a sign of anything unusual; read
progress per-service same as you'd read progress per-step otherwise.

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

### Step 5: Resolve
Loop ends when the tracked PID exits. Read the main pipeline's final
`/workspace/.project-state.json` status.

- **Resolved cleanly** (status shows the run completed, `reporting`'s own
  execution is `complete`): trust it. Don't re-derive Plan's roster or
  re-walk every included agent's Success Criteria independently — that
  verification already happened inside the main pipeline, before its
  own process exited (see `WORKFLOW.md`'s "Workflow Completion"). Doing it
  again here would just be duplicate work over the same data.
- **Died or stalled unresolved** (the process exited with no clean
  completion, or the last Stuck Detector verdict was `stuck: true`): call
  `requestEscalation` yourself — the main-pipeline session that would
  normally do this is either gone or was the thing stuck in the first
  place. Include the last known state and, if a Stuck Detector verdict
  triggered this, its specific pattern and evidence. For a multi-service
  project, name which service(s) were affected if the state distinguishes
  that — but the resolution judgment itself (clean vs. died/stalled) is
  still made against the *one* main-pipeline process's own final status,
  same as the single-service case; `WORKFLOW.md`'s own session already did
  the work of deciding whether the whole project (every service) is
  actually done before its process exits.

### Step 6: Report
Call `agentCompleted` with `{ main_pipeline_resolution: "complete" |
"escalated", checkins_performed: N, stuck_detector_invocations: N }`.

## Success Criteria
- [ ] Environment Validator ran, in this session, before anything was
      dispatched — and passed, or this run stopped there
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
- Environment Validator fails → follow its own Error Handling, then
  `requestEscalation` immediately — a container/tooling problem is not
  something to retry blindly, and there's no main pipeline to dispatch
  until this is fixed by a human.
- The main pipeline's process fails to start at all (e.g. `claude-run`
  itself exits immediately) → `requestEscalation` immediately — this is a
  container/credential-level failure, not something to retry blindly.
- A check-in's `execute_command` itself fails (not the main pipeline —
  the check-in command) → retry once; if it keeps failing, that's itself
  worth escalating rather than silently going blind to the main pipeline's
  progress.
- Stuck Detector reports `stuck: true` → escalate per Step 5, don't
  attempt to auto-remediate. This project's own hard-won lesson (see
  BASE-AGENT.md's Decision-Making Framework and the discretion-mechanism
  audit in `implementation-status/BACKLOG.md`) is that a stated intervention
  a human hasn't actually reviewed yet is exactly the kind of untested
  mechanism this project avoids building speculatively — escalating
  reliably is the real, verified value this role adds in this first pass.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getProjectState`, `execute_command`,
`eventLogged`, `agentCompleted`, `agentFailed`, `requestEscalation`

## Next Agent
N/A — this is the coordinating role for the whole management-pipeline
session, not a step with a successor. `stuck-detector` is invoked from
within this same role's own Process, not handed off to.
