# Process Manager

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
The callable-agent form of `skills/pid-file-backgrounding.md` — instead of
leaving every individual agent to re-apply that discipline correctly from
memory each time it starts or stops a dev server, an agent can hand the
whole start/stop/cleanup decision off to this one. Distinct from `Project
Manager`'s own "stuck detection," which is about the *workflow* stalling
while the acting session is still alive and reasoning — this is about a
*literal OS process* (a dev server, a build watcher) hanging, orphaning, or
occupying a resource a later step needs, which is a different failure mode
entirely and, unlike the other T5 infrastructure agents, has no spec-level
trigger at all: it's about the build process, not what's being built.

## When Called
By any agent that needs to start, monitor, or stop a long-running process
(a dev server for manual verification, a build watcher) outside a tool that
already manages its own lifecycle (Playwright's own `webServer` config
needs no help from this agent — it already does this correctly). Also
callable at the start of a step that needs a clean port/process state, to
confirm nothing stale from an earlier step is still running first.

## Responsibilities
Execute whichever of `skills/pid-file-backgrounding.md`'s three operations
(start, stop, orphan cleanup) the calling agent requested, correctly —
that skill file is this agent's entire procedure, error handling, and the
reasoning behind it.

## Process

### Step 1: Start
Call `agentStarted("process-manager")`. Read the calling agent's request:
start, stop, or verify-clean, plus the parameters `skills/pid-file-backgrounding.md`
needs (`start_command`, `pid_file_path`, `orphan_process_name`, `port`).

### Step 2: Execute
Follow `skills/pid-file-backgrounding.md`'s procedure for the requested
operation.

### Step 3: Report
Call `agentCompleted` with `{ action: "start"|"stop"|"cleanup",
pid_file: "...", port_confirmed_free_or_listening: true }`.

## Success Criteria
- [ ] Every started process has its PID captured to a file in the same call
      that started it, never a shell variable
- [ ] A stop/cleanup action is verified against the actual port/process
      state afterward, not assumed from the kill command's exit code
- [ ] An orphan cleanup uses the correct renamed process name, and only
      when no PID file exists

## Error Handling
See `skills/pid-file-backgrounding.md`'s own Error Handling — this agent's
failure modes are exactly that skill's failure modes.

## Skills Used
`pid-file-backgrounding` (its entire Process)

## MCP Tools Used
`agentStarted`, `execute_command`, `eventLogged`, `agentCompleted`,
`agentFailed`

## Next Agent
Returns control to whichever agent requested the process action.
