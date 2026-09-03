# Skill: Parallel Agent Dispatch

## Purpose
Run a genuinely independent group of agent roles as real concurrent
sibling processes — not same-session interleaving — and collect every
outcome before handing control back. Exists specifically for a
`parallel_groups` entry `workflow-coordinator.md` hands back: it decides
*that* a group is independent, this skill is *how* that independence
actually turns into wall-clock savings. Generalizes the exact single-
sibling-process mechanism `project-manager.md`'s Step 2/3 already uses
(and this session live-verified: real dual-process concurrency, correct
log interleaving, zero corruption under genuine concurrent load) from one
process to N.

## Parameters
- `group` — the agents to dispatch, each as `{ slug, path }` (e.g.
  `{ slug: "code-review", path: "validation/code-review" }`) — from
  `workflow-coordinator.md`'s own `parallel_groups` output.
- `caller_agent_slug` — the calling session's own slug, for `eventLogged`
  attribution while dispatching/polling (this skill doesn't `agentStarted`
  on its own behalf — it's a procedure the caller follows, not an agent).
- `poll_interval_seconds` — how often to check in on the group (env var
  override `PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS`, real default in the
  tens-of-seconds range — this loop only needs to notice completion
  promptly, not supervise for stuck conditions the way
  `project-manager.md`'s own, separate, much-longer-interval monitoring
  loop does).

## Preconditions
Called from a session that already has `/agents`, `/skills`, `/mcp`
mounted (true for any session executing `WORKFLOW.md` — no new mounts
needed, same container, same mechanism `project-manager.md` already uses).

## Procedure

### 1. Launch each instance
For each `{ slug, path }` in `group`, construct that agent's isolated
prompt — reuse `run-single-agent.sh`'s own `AGENT_PROMPT` construction
exactly: "Act as the `{slug}` agent ONLY. Read `/agents/BASE-AGENT.md` and
`/agents/{path}.md` and follow their instructions exactly, including
calling the MCP tools they specify. Do not proceed to any other agent, and
do not read the workflow file. Stop after this agent's final report step
and summarize what you found." (Proven prompt shape, no reinvention.)

`execute_command` a backgrounded `claude-run` invocation per instance,
mirroring `run_claude()`'s own flags in `container-tests/lib/common.sh`
(`--mcp-config /mcp/mcp-config.json --add-dir /agents --add-dir /skills
--allowedTools "<same ALLOWED_TOOLS list>"`), PID captured in the *same*
call per `skills/pid-file-backgrounding.md`'s discipline, to its own PID
file **under `/tmp`** (`/tmp/.parallel-{slug}.pid` — one per instance,
never a shared file, and never under `/workspace`). **Never track these
under `/workspace`** — confirmed live, 2026-09-03: `project-manager.md`'s
own equivalent single-sibling dispatch originally used a `/workspace`-
relative PID file, and the dispatched process, exploring its own workspace
(entirely legitimate — that's the one directory it has every reason to
look at), found that file, saw the PID it named was alive via `ps`, and
concluded a sibling process must already be running its work, so it
deferred and exited having done nothing. Every instance in a parallel
group carries the exact same risk against its *siblings'* PID files, not
just its own — `/tmp` isn't part of any `--add-dir` grant a dispatched
instance receives, so it's structurally outside what any of them would
ever legitimately encounter. **One `execute_command` call per instance,
not one call chaining all N with a shell `wait`** — a single call blocking
for the whole group's duration risks approaching `execute_command`'s own
timeout on a slow group; N short, immediately-returning calls don't.

`eventLogged(caller_agent_slug, event_type: "parallel_dispatch_started",
message: "Dispatched N parallel instances: <slugs>")`.

### 2. Confirm each actually started
Same discipline `project-manager.md`'s own Step 2 already uses for its one
sibling: after a short grace period, confirm each tracked PID is alive and
its `agent_start` has landed in `.session-log.jsonl` — don't assume
backgrounding worked from the command's exit code alone.

### 3. Poll until every instance resolves — in this same turn, not "later"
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

The actual loop: a single bounded `execute_command` per check
(`sleep "${PARALLEL_DISPATCH_POLL_INTERVAL_SECONDS:-45}" && ps -p
<pid1>,<pid2>,... && cat /workspace/.project-state.json` — well under
`execute_command`'s own timeout, self-terminating). For each instance, note
whether its tracked execution has reached `complete`/`failed`, or whether
its PID has exited without a matching resolution (treat as `failed` with
"process died without reporting" — don't wait on a dead process
indefinitely). **Keep making these tool calls, one after another, within
this same continuous reasoning** — the loop is a sequence of tool calls
you make, not a job you hand off — until every instance in the group has
resolved one way or the other. Only once Step 4's aggregation is fully
complete is it correct to produce a final response for this part of the
work and move on to whatever comes next (e.g. `requirements-tracer`).

### 4. Aggregate — don't stop at the first failure
Wait for *every* instance to resolve before acting on any single one's
result, even if an early instance fails while others are still running —
each one already did real, independent work worth collecting, and a
single aggregated hand-off to whichever developer(s) own the findings
means one fix-and-rerun cycle addresses everything the batch found, not
one cycle per finding. Collect every `agentFailed` (or dead-process)
outcome's error/finding into one list.

## Output
`{ resolved: [{ slug, status: "complete" | "failed" | "died", result_or_error }, ...],
findings: [...] }` — every instance's outcome, plus the aggregated finding
list for the caller to route onward (per each dispatched agent's own
"Next Agent" section — usually the owning developer for a failure, or the
phase's own next sequential step, e.g. `requirements-tracer`, once every
instance succeeded).

## Error Handling
- An instance's process never starts at all (the backgrounding call itself
  fails) → treat that instance as `failed` with the concrete error, don't
  block the rest of the group waiting on it.
- An instance's PID exits without ever reaching `complete`/`failed` in
  `.project-state.json` → treat as `failed` ("process died without
  reporting"), same as any other aggregated finding — don't retry it
  silently or leave the group hanging on a dead process.
- The whole group is taking unusually long (several poll intervals with no
  instance resolving) → this is exactly what `project-manager.md`'s own,
  separate, longer-interval monitoring loop and periodic Stuck Detector
  invocation are for — this skill's own polling is for prompt completion
  detection, not stuck-condition judgment; don't duplicate that reasoning
  here.

## Used By
Any session executing `WORKFLOW.md`, when it receives a `parallel_groups`
entry back from `workflow-coordinator.md` — currently the Validation &
Deployment phase's independent batch (`code-review`/`visual-validation`/
`performance-testing`/`accessibility-testing`/`security-audit`, whichever
subset Workflow Planner included), the only real caller so far.
