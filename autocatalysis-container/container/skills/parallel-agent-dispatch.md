# Skill: Parallel Agent Dispatch

**Branch note (t7-multi-service-singular-pipeline, 2026-09-07; updated
2026-09-12 to use `dispatch_group`)**: this branch's own `WORKFLOW.md` only
ever produces the agent-role-member shape below (the Validate phase's
5-agent batch) — Develop, Deploy, and per-service Design are sequential on
this branch, not dispatched, so the per-service-sequence member shape
described throughout this file is never actually invoked here. As of
2026-09-12, that one shape dispatches via the `dispatch_group` MCP tool
(ported from `t7-multi-service-subagent-dispatch`, where it replaced this
same hand-rolled dispatch+poll pattern to fix a measured cost bug — one
LLM turn per poll interval, not a bounded internal wait) instead of the
manual Procedure below — see "Procedure (current — `dispatch_group`)"
further down. The manual procedure stays fully documented anyway (not
stripped down), same reasoning as before: this file stays close to the
dual-pipeline branch's own copy wherever the underlying mechanism doesn't
differ, and a future run on this branch that *does* need real per-service
concurrency for some other reason has a proven mechanism already written
down.

## Purpose
Run a genuinely independent group of work as real concurrent sibling
processes — not same-session interleaving — and collect every outcome
before handing control back. Two different shapes of "genuinely
independent work" both use this same skill: a set of independent agent
*roles* against one shared codebase (the Validate phase's 5-agent batch),
and, for a multi-service project, a set of independent per-service *step
sequences* against each service's own subtree (Develop, Deploy, and Design
when the spec calls for differentiated per-service design). Generalized
2026-09-05 to cover the second shape — this absorbs what
`skills/multi-service-dispatch.md` used to do as a separate mechanism
(retired; see that file's own history in `implementation-status/
CHANGELOG.md`) — same underlying primitive (a real sibling `claude`
process, `SERVICE_ID`-scoped when the work is service-specific), just
invoked from inside the one session that already has visibility across the
whole project (see `WORKFLOW.md`'s "Single-Service vs. Multi-Service")
instead of from a separate whole-pipeline dispatcher. Generalizes the exact
single-sibling-process mechanism `project-manager.md`'s Step 3 already uses
(and this session live-verified: real dual-process concurrency, correct
log interleaving, zero corruption under genuine concurrent load) from one
process to N.

## Parameters
- `group` — the units to dispatch concurrently, each one of two shapes:
  - **Agent-role member** (the Validate batch): `{ slug, path }`, e.g.
    `{ slug: "code-review", path: "validation/code-review" }` — from
    Plan's own Workflow Coordinator component's `parallel_groups` output.
    Runs unscoped (no `SERVICE_ID`) — this shape is for unified,
    whole-project work.
  - **Per-service-sequence member** (Develop, Deploy, or per-service
    Design): `{ service_id, depends_on, steps: [{ slug, path }, ...] }` —
    `service_id`/`depends_on` from the spec's own `services[]`, `steps`
    the ordered list of included agents for *this service*, from Plan's
    own Workflow Planner component's per-service plan (e.g. for Develop:
    `test-writer` → `backend-developer` → `functional-testing` →
    `integration-developer` → `frontend-developer` → `functional-testing`,
    whichever this service actually includes). Runs `SERVICE_ID`-scoped to
    that one service.
  A single `group` is always one shape or the other, never mixed — the
  caller decides which shape it needs per `WORKFLOW.md`'s own phase
  entries, not this skill.
- `caller_agent_slug` — the calling session's own slug, for `eventLogged`
  attribution while dispatching/polling (this skill doesn't `agentStarted`
  on its own behalf — it's a procedure the caller follows, not an agent).
- `poll_interval_seconds` — how often to check in on the group (env var
  override `PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS`). Agent-role members
  are individually fast (one agent, one step) — tens-of-seconds default is
  fine. Per-service-sequence members can each run for a genuinely long
  time (a whole service's Develop phase) — use a longer interval for that
  shape, mirroring what `multi-service-dispatch.md` used to default to
  (low hundreds of seconds). Either way, this loop only needs to notice
  completion promptly, not supervise for stuck conditions — see Error
  Handling.

## Preconditions
Called from a session that already has `/agents`, `/skills`, `/mcp`
mounted (true for any session executing `WORKFLOW.md` — no new mounts
needed, same container, same mechanism `project-manager.md` already uses).
The calling session is never itself `SERVICE_ID`-scoped (per
`WORKFLOW.md`'s own "Single-Service vs. Multi-Service" — there's exactly
one session with whole-project visibility now, and it's always the one
calling this skill), so unlike this skill's pre-2026-09-05 version, there's
no need to check whether the *caller* is service-scoped before choosing an
mcp-config — only each dispatched *member* is, and only when it's a
per-service-sequence member.

## Procedure (current — `dispatch_group`)

Call `dispatch_group(caller_agent_slug, members, max_wait_seconds,
poll_interval_seconds)`, where `members` is this skill's own `group`
parameter above — on this branch, always the agent-role shape
(`{slug, path}` entries; the per-service-sequence shape is never invoked
here, per the branch note above). The tool constructs each member's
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
**Agent-role member**: construct that agent's isolated prompt — reuse
`run-single-agent.sh`'s own `AGENT_PROMPT` construction exactly: "Act as
the `{slug}` agent ONLY. Read `/agents/BASE-AGENT.md` and `/agents/{path}.md`
and follow their instructions exactly, including calling the MCP tools
they specify. Do not proceed to any other agent, and do not read the
workflow file. Stop after this agent's final report step and summarize
what you found." Write a temp mcp-config to
`/tmp/.mcp-config-agent-{slug}.json`, mirroring `/mcp/mcp-config.json` but
with `USAGE_LOG_PATH` added to `env` (no `SERVICE_ID` — this shape always
runs unscoped):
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

**Per-service-sequence member**: construct a scoped prompt: "You are
building the `{service_id}` service (`depends_on`: `{depends_on}`). Read
`/agents/BASE-AGENT.md`, then execute the following agents in order, for
this service only, adopting each one the way `WORKFLOW.md`'s own executing
session would: `{steps, as a numbered list of slug/path}`. Confirm each
step's own prerequisites before starting it, track progress via
`eventLogged`, and stop once the last step in this list resolves — or call
`requestEscalation` if a genuine problem needs one before that." Write a
temp mcp-config to `/tmp/.mcp-config-{service_id}.json`, mirroring
`/mcp/mcp-config.json` but with `SERVICE_ID` *and* `USAGE_LOG_PATH` added
to `env`:
```json
{
  "mcpServers": {
    "project-state": {
      "command": "node",
      "args": ["/mcp/project-state-server.js"],
      "env": { "WORKSPACE_DIR": "/workspace", "SERVICE_ID": "{service_id}", "USAGE_LOG_PATH": "/workspace/.usage-logs/service-{service_id}-<timestamp>.json" }
    }
  }
}
```
This is what makes every downstream `getProjectSpec`/`getProjectState`/
`getPreviousAgentOutput`/`execute_command`/`write_file`/`read_file`/
`list_files`/`git_commit` call inside that sibling's session transparently
scope to this one service — see `project-state-server.js`'s own
multi-service scoping. No agent file this sibling reads needs to know
`services/` prefixing or `SERVICE_ID` exist. `USAGE_LOG_PATH` (2026-09-06)
is the same idea applied to usage attribution instead of file scoping — see
its own "Usage-log attribution" section — and applies identically to the
agent-role shape above, just without `SERVICE_ID` alongside it.

Either shape: `mkdir -p /workspace/.usage-logs` (once, before the first
dispatch in this group), then `execute_command` a backgrounded `claude-run`
invocation per instance, mirroring `run_claude()`'s own flags in
`container-tests/lib/common.sh` (`--mcp-config <the config chosen above>
--add-dir /agents --add-dir /skills --allowedTools "<same ALLOWED_TOOLS
list>"` — per-service-sequence members also need `--add-dir /workflows`,
since their prompt references how `WORKFLOW.md`'s own session adopts a
role, even though they don't read that file directly), redirecting its own
`--output-format stream-json --verbose` output to the *same* path named in
that instance's own `USAGE_LOG_PATH` above (`/workspace/.usage-logs/
agent-{slug}-<timestamp>.json` or `.../service-{service_id}-<timestamp>.json`)
— durable, so this instance's real token usage survives container teardown
instead of vanishing with it. PID captured in the *same* call per
`skills/pid-file-backgrounding.md`'s discipline, to its own PID file
**under `/tmp`** — `/tmp/.parallel-{slug}.pid` for an agent-role member,
`/tmp/.parallel-service-{service_id}.pid` for a per-service-sequence
member, one per instance, never a shared file, and never under
`/workspace`. **Never track the PID file under `/workspace`** — confirmed
live, 2026-09-03: `project-manager.md`'s own equivalent single-sibling
dispatch originally used a `/workspace`-relative PID file, and the
dispatched process, exploring its own workspace (entirely legitimate —
that's the one directory it has every reason to look at), found that file,
saw the PID it named was alive via `ps`, and concluded a sibling process
must already be running its work, so it deferred and exited having done
nothing. Every instance in a parallel group carries the exact same risk
against its *siblings'* PID files, not just its own — `/tmp` isn't part of
any `--add-dir` grant a dispatched instance receives, so it's structurally
outside what any of them would ever legitimately encounter. **This risk is
specific to PID files, not the usage-log file above** — a telemetry dump
carries no PID for anything to misread as "a sibling is already running,"
so putting it under `/workspace` is safe, and necessary for durability.
**One `execute_command` call per instance, not one call chaining all N with a
shell `wait`** — a single call blocking for the whole group's duration
risks approaching `execute_command`'s own timeout on a slow group; N short,
immediately-returning calls don't.

`eventLogged(caller_agent_slug, event_type: "parallel_dispatch_started",
message: "Dispatched N parallel instances: <slugs or service_ids>")`.

#### 2. Confirm each actually started
Same discipline `project-manager.md`'s own Step 3 already uses for its one
sibling: after a short grace period, confirm each tracked PID is alive and
its `agent_start` has landed in `.session-log.jsonl` (per-service-sequence
member: the *first* step's own `agent_start`, tagged with that service's
`service_id`) — don't assume backgrounding worked from the command's exit
code alone.

#### 3. Poll until every instance resolves — in this same turn, not "later"
**This is not a real background task from your own perspective, and this
is the single most important thing in this skill (confirmed live,
2026-09-03, by this exact mistake stranding a real, genuine finding — see
below).** You are running as a single non-interactive `claude -p`
process. A `-p` process has no "later": the moment you produce a final
text response, your turn ends and your whole process exits immediately —
there is no session left to come back and check on anything, unlike the
top-level management-pipeline session, which genuinely does survive a
turn ending (a real, separate `--resume` mechanism at the launcher-script
level). **Never write anything like "monitoring continues in the
background" or "I'll check back once the batch resolves" as a way of
wrapping up — the instant you do, nothing is monitoring anything, and the
dispatched instances (which keep running independently, since they're
real separate processes) will finish their real work with nobody left to
read the results or act on a finding.** Confirmed exactly this happening
live: all 5 batch members finished correctly — including a genuine WCAG
failure with a concrete fix suggestion — but the dispatching process had
already exited, so nothing routed that finding anywhere; only the
management pipeline's own, separate periodic check-in eventually noticed
the main pipeline had died and escalated.

**If a background-task/monitor-style tool is available to you in this
session, do not use it for this, even though it looks like exactly the
right tool for "wait and notify me when these finish."** Confirmed live
2026-09-06 (a second, differently-shaped instance of the same underlying
mistake): a main-pipeline session used exactly such a tool to watch two
dispatched siblings' PIDs, reported "I've dispatched the two sibling
processes and am now waiting for both to complete via a background
monitor. I'll resume once notified," and ended its turn — exactly the
prohibited pattern above, just backed by a real tool call instead of an
unfounded sentence, which makes it feel more legitimate, not less
dangerous. That tool's "notify me later" model only works for an
interactive session with a human or harness on the other end to deliver
the notification to; a headless `claude -p` process has nobody there once
its own turn ends, so the notification has nothing left to reach — the
process has already exited by the time it would fire, same as the plain
prose version of this mistake. **The only correct mechanism is the bounded
`execute_command` polling loop below** — it works specifically because it
keeps you making tool calls, and therefore keeps your own turn (and your
whole process) alive, for the entire wait.

The actual loop: a single bounded `execute_command` per check
(`sleep "${PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS:-45}" && ps -p
<pid1>,<pid2>,... && cat /workspace/.project-state.json` — well under
`execute_command`'s own timeout, self-terminating). For an agent-role
instance, check whether its tracked execution has reached
`complete`/`failed`, or whether its PID has exited without a matching
resolution (treat as `failed` with "process died without reporting" —
don't wait on a dead process indefinitely). For a per-service-sequence
instance, filter `.project-state.json`'s `executions` by that service's own
`service_id` and check whether the *last* step in its list resolved (or an
`escalation` event fired for that service), same "PID exited with neither
→ treat as died" rule. **Keep making these tool calls, one after another,
within this same continuous reasoning** — the loop is a sequence of tool
calls you make, not a job you hand off — until every instance in the group
has resolved one way or the other. Only once Step 4's aggregation is fully
complete is it correct to produce a final response for this part of the
work and move on to whatever comes next.

This session's own outer supervision (Project Manager's periodic check-ins
and Stuck Detector invocations, from `MANAGE-PIPELINE.md`) continues to
apply the whole time this loop runs, since the top-level PID it tracks
never changes while this skill's own polling happens inside the same
session — this skill's own polling stays purely for completion detection,
same as it always has, without needing to duplicate stuck-condition
judgment for the (potentially much longer-running) per-service-sequence
case.

#### 4. Aggregate — don't stop at the first failure
Wait for *every* instance to resolve before acting on any single one's
result, even if an early instance fails while others are still running —
each one already did real, independent work worth collecting, and a
single aggregated hand-off to whichever developer(s) own the findings
means one fix-and-rerun cycle addresses everything the batch found, not
one cycle per finding. Collect every `agentFailed`/`requestEscalation` (or
dead-process) outcome's error/finding into one list.

## Output
`{ resolved: [{ slug | service_id, status: "complete" | "failed" | "died" | "escalated", result_or_error }, ...], findings: [...] }`
— every instance's outcome, plus the aggregated finding list for the
caller to route onward: for an agent-role group, per each dispatched
agent's own "Next Agent" section (usually the owning developer for a
failure, or the phase's own next sequential step); for a per-service-
sequence group, the caller (`WORKFLOW.md`'s own session) decides per
`WORKFLOW.md`'s own phase entry — e.g. trust Develop's completion only
once every service resolved `"complete"`, same "don't treat partial
success as the group succeeding" judgment `multi-service-dispatch.md` used
to make at the top level, now made here instead.

## Error Handling
- An instance's process never starts at all (the backgrounding call itself
  fails) → treat that instance as `failed`/`died` (agent-role/per-service-
  sequence respectively) with the concrete error, don't block the rest of
  the group waiting on it.
- An instance's PID exits without ever reaching a resolved state → treat
  as `failed`/`died`, same as any other aggregated finding — don't retry it
  silently or leave the group hanging on a dead process.
- The whole group is taking unusually long (several poll intervals with no
  instance resolving) → this is exactly what `project-manager.md`'s own,
  separate, longer-interval monitoring loop and periodic Stuck Detector
  invocation are for — this skill's own polling is for prompt completion
  detection, not stuck-condition judgment; don't duplicate that reasoning
  here, for either member shape.

## Used By
Any session executing `WORKFLOW.md`: the Validate phase's independent
batch (`code-review`/`visual-validation`/`performance-testing`/
`accessibility-testing`/`security-audit`, whichever subset Plan included —
agent-role members), and, for a multi-service project, Develop, Deploy,
and per-service Design (per-service-sequence members) — see each phase's
own entry in `WORKFLOW.md` for which member shape applies.
