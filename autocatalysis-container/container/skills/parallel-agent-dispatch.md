# Skill: Parallel Agent Dispatch

## Purpose
Run a genuinely independent group of agent roles as real concurrent
sibling `claude` processes — not same-session interleaving — and collect
every outcome before handing control back. This is always the Validate
phase's 5-agent batch (`code-review`, `visual-validation`,
`performance-testing`, `accessibility-testing`, `security-audit`, whichever
subset Plan included) — confirmed independent of each other (none reads
another's own output via `getPreviousAgentOutput`), so they were only ever
sequenced because one continuous session processes things one at a time.
Design, Develop, and Deploy run sequentially instead — see `WORKFLOW.md`'s
own phase entries.

## Parameters
- `group` — the agent-role units to dispatch concurrently: `{ slug, path }`,
  e.g. `{ slug: "code-review", path: "validation/code-review" }` — from
  Plan's own Workflow Coordinator component's `parallel_groups` output.
  Runs unscoped (no `SERVICE_ID`) — this is unified, whole-project work.
- `caller_agent_slug` — the calling session's own slug, for `eventLogged`
  attribution while dispatching/polling (this skill doesn't `agentStarted`
  on its own behalf — it's a procedure the caller follows, not an agent).
- `poll_interval_seconds` — how often to check in on the group (env var
  override `PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS`). Agent-role members
  are individually fast (one agent, one step) — tens-of-seconds default is
  fine; this loop only needs to notice completion promptly, not supervise
  for stuck conditions — see Error Handling.

## Preconditions
Called from a session that already has `/agents`, `/skills`, `/mcp`
mounted (true for any session executing `WORKFLOW.md` — no new mounts
needed, same container). The calling session is never itself
`SERVICE_ID`-scoped (per `WORKFLOW.md`'s own "Single-Service vs.
Multi-Service" — there's exactly one session with whole-project
visibility, and it's always the one calling this skill).

## Procedure (current — `dispatch_group`)

Call `dispatch_group(caller_agent_slug, members, max_wait_seconds,
poll_interval_seconds)`, where `members` is this skill's own `group`
parameter above. The tool constructs each member's
isolated prompt and per-member mcp-config itself (the same "Act as the
`{slug}` agent ONLY..." shape Step 1 below describes by hand), spawns each
one detached, and waits — internally, in the tool call, not as repeated
LLM turns — for up to `max_wait_seconds` before returning.

It returns `{ complete: boolean, members: [{ id, status, result_or_error }] }`.
If `complete` is `false`, some members are still `"pending"` — call
`dispatch_group` again with the **exact same `members` array** to keep
waiting; already-running members are just polled again, already-resolved
ones are read back from `.project-state.json` directly, and nothing gets
re-dispatched except a member that was never resolved and no longer has a
live process (this also covers resuming after a container restart, since a
fresh container has no PID files left in `/tmp` for anything that didn't
finish — see the tool's own header comment in `project-state-server.js` for
why this needed no new state file to get right).

`eventLogged`-equivalent narration happens automatically
(`parallel_dispatch_started` / `parallel_dispatch_resolved`) — no separate
call needed for that.

### Historical manual procedure (superseded, kept for the reasoning)

The steps below describe what `dispatch_group` now does internally. Left
here because the *why* behind each one is still worth knowing — this is the
same set of hard-won constraints the tool was built to satisfy, not
independent guidance to follow instead of it.

#### 1. Launch each instance
Construct that agent's isolated prompt — reuse `run-single-agent.sh`'s own
`AGENT_PROMPT` construction exactly: "Act as the `{slug}` agent ONLY. Read
`/agents/BASE-AGENT.md` and `/agents/{path}.md` and follow their
instructions exactly, including calling the MCP tools they specify. Do not
proceed to any other agent, and do not read the workflow file. Stop after
this agent's final report step and summarize what you found." Write a temp
mcp-config to `/tmp/.mcp-config-agent-{slug}.json`, mirroring
`/mcp/mcp-config.json` but with `USAGE_LOG_PATH` added to `env` (no
`SERVICE_ID` — this shape always runs unscoped):
```json
{
  "mcpServers": {
    "project-state": {
      "command": "node",
      "args": ["/mcp/project-state-server.js"],
      "env": { "WORKSPACE_DIR": "/workspace", "USAGE_LOG_PATH": "/workspace/.usage-logs/agent-{slug}-<timestamp>.json" }
    }
  }
}
```

`mkdir -p /workspace/.usage-logs` (once, before the first dispatch in this
group), then `execute_command` a backgrounded `claude-run` invocation per
instance, mirroring `run_claude()`'s own flags in
`container-tests/lib/common.sh` (`--mcp-config <the config above>
--add-dir /agents --add-dir /skills --allowedTools "<same ALLOWED_TOOLS
list>"`), redirecting its own `--output-format stream-json --verbose`
output to the *same* path named in `USAGE_LOG_PATH` above — durable, so
this instance's real token usage survives container teardown instead of
vanishing with it. PID captured in the *same* call per
`skills/pid-file-backgrounding.md`'s discipline, to its own PID file
**under `/tmp`** (`/tmp/.parallel-{slug}.pid`, one per instance, never a
shared file, and never under `/workspace`). **Never track the PID file
under `/workspace`** — a dispatched instance, exploring its own workspace
(entirely legitimate — that's the one directory it has every reason to
look at), could find a sibling's PID file, see via `ps` that the PID is
alive, and wrongly conclude a sibling is already doing this work, then
defer and do nothing. `/tmp` isn't part of any `--add-dir` grant a
dispatched instance receives, so it's structurally outside what any of
them would ever legitimately encounter. **This risk is specific to PID
files, not the usage-log file above** — a telemetry dump carries no PID
for anything to misread as "a sibling is already running," so putting it
under `/workspace` is safe, and necessary for durability. **One
`execute_command` call per instance, not
one call chaining all N with a shell `wait`** — a single call blocking for
the whole group's duration risks approaching `execute_command`'s own
timeout on a slow group; N short, immediately-returning calls don't.

`eventLogged(caller_agent_slug, event_type: "parallel_dispatch_started",
message: "Dispatched N parallel instances: <slugs>")`.

#### 2. Confirm each actually started
After a short grace period, confirm each tracked PID is alive and its
`agent_start` has landed in `.session-log.jsonl` — don't assume
backgrounding worked from the command's exit code alone.

#### 3. Poll until every instance resolves — in this same turn, not "later"
**This is not a real background task from your own perspective, and this
is the single most important thing in this skill.** You are running as a
single non-interactive `claude -p` process. A `-p` process has no "later":
the moment you produce a final text response, your turn ends and your
whole process exits immediately — there is no session left to come back
and check on anything. Two rules follow directly from that:
- **Never write anything like "monitoring continues in the background" or
  "I'll check back once the batch resolves" as a way of wrapping up** — the
  instant you do, nothing is monitoring anything, and the dispatched
  instances (which keep running independently, since they're real separate
  processes) will finish their real work with nobody left to read the
  results or act on a finding.
- **Do not use a background-task/monitor-style tool for this either, even
  if one is available and looks like exactly the right tool** for "wait and
  notify me when these finish." That model only works for an interactive
  session with a human or harness on the other end to deliver the
  notification to; a headless `claude -p` process has nobody there once its
  own turn ends, so the notification has nothing left to reach — the
  process has already exited by the time it would fire.

**The only correct mechanism is the bounded `execute_command` polling loop
below** — it works specifically because it keeps you making tool calls, and
therefore keeps your own turn (and your whole process) alive, for the
entire wait.

The actual loop: a single bounded `execute_command` per check
(`sleep "${PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS:-45}" && ps -p
<pid1>,<pid2>,... && cat /workspace/.project-state.json` — well under
`execute_command`'s own timeout, self-terminating). Check whether each
instance's tracked execution has reached `complete`/`failed`, or whether
its PID has exited without a matching resolution (treat as `failed` with
"process died without reporting" — don't wait on a dead process
indefinitely). **Keep making these tool calls, one after another, within
this same continuous reasoning** — the loop is a sequence of tool calls you
make, not a job you hand off — until every instance in the group has
resolved one way or the other. Only once Step 4's aggregation is fully
complete is it correct to produce a final response for this part of the
work and move on to whatever comes next.

#### 4. Aggregate — don't stop at the first failure
Wait for *every* instance to resolve before acting on any single one's
result, even if an early instance fails while others are still running —
each one already did real, independent work worth collecting, and a
single aggregated hand-off to whichever developer(s) own the findings
means one fix-and-rerun cycle addresses everything the batch found, not
one cycle per finding. Collect every `agentFailed`/`requestEscalation` (or
dead-process) outcome's error/finding into one list.

## Output
`{ resolved: [{ slug, status: "complete" | "failed" | "died" | "escalated", result_or_error }, ...], findings: [...] }`
— every instance's outcome, plus the aggregated finding list for the
caller to route onward, per each dispatched agent's own "Next Agent"
section (usually the owning developer for a failure, or the phase's own
next sequential step).

## Error Handling
- An instance's process never starts at all (the backgrounding call itself
  fails) → treat that instance as `failed`/`died` with the concrete error,
  don't block the rest of the group waiting on it.
- An instance's PID exits without ever reaching a resolved state → treat
  as `failed`/`died`, same as any other aggregated finding — don't retry it
  silently or leave the group hanging on a dead process.
- The whole group is taking unusually long (several poll intervals with no
  instance resolving) → this skill's own polling is for prompt completion
  detection, not stuck-condition judgment — that's Stuck Detector's own job
  (self-invoked by this same session at its own checkpoints, per
  `WORKFLOW.md`'s Base Agents entry), not something to duplicate here.

## Used By
The session executing `WORKFLOW.md`, for the Validate phase's independent
5-agent batch (`code-review`/`visual-validation`/`performance-testing`/
`accessibility-testing`/`security-audit`, whichever subset Plan included) —
see that phase's own entry in `WORKFLOW.md`.
