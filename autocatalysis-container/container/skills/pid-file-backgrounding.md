# Skill: PID-File Backgrounding

## Purpose
Safely start, stop, and clean up a long-running/foreground process (a dev
server, a build watcher — anything without a natural exit) across separate
`execute_command` calls. Every `execute_command` call runs in its own
fresh subshell (see `project-state-server.js`'s `execAsync`) — no state,
including shell variables, survives between calls, so a naive
`SOME_PID=$!` in one call is gone by the time a later call tries to use
it. There is no generic `stop` command for a Unix long-running server
(nginx, postgres, redis included, absent an init-system wrapper) — the
only real shutdown mechanism is sending the right signal to the right
PID, so capturing that PID durably (to a **file**, the one thing that
does survive between calls) is the actual mechanism, not an optional
nicety.

## Parameters
- `start_command` — the command that starts the process (e.g. `./node_modules/.bin/next start`). **Invoke the real binary directly, not an `npm run` wrapper** — `npm run start &` interposes npm's own wrapper process between the shell and the actual server, so `$!` often captures *npm's* PID, not the real one; killing it can leave the actual server running.
- `pid_file_path` — where to capture the PID (e.g. `/tmp/next-server.pid`).
- `orphan_process_name` — the process name to match for orphan cleanup, when no PID file exists. **This may differ from `start_command`** — e.g. `next start`'s process renames itself to `next-server` once actually running, so `pkill -f "next start"` issued later won't match anything; the correct fallback name is `next-server`. Get the real post-start name (`ps aux` after starting once, or documentation) rather than assuming it matches the start command.
- `port` — the port to verify free/listening against, for confirming a start or stop actually worked.

## Procedure

### Starting
Capture the PID to `pid_file_path` in the *same* call that starts the
process: `<start_command> & echo $! > <pid_file_path>`. Confirm it's
actually listening on `port` (retry a lightweight check, don't just trust
the command returned) before reporting success.

### Stopping a known process
`kill "$(cat <pid_file_path>)"` (plain `SIGTERM`), confirm `port` is
actually free afterward (don't assume the kill worked from its exit code
alone), then `rm -f <pid_file_path>`.

### Cleaning up an unknown orphan
Only when no PID file exists for the process in question (the one
situation where a name-based fallback is appropriate): `pkill -f
"[<first-char-of-name>]<rest-of-name>"` (e.g. `pkill -f "[n]ext-server"`,
not `pkill -f "next-server"`) — using the real, possibly-renamed process
name, not the original start command — then confirm `port` is free
afterward. **The bracket around the first character is load-bearing, not
cosmetic**: `pkill -f` matches against the full command line of every
process, including the `pkill` invocation's own argv — a plain
`pkill -f "next-server"` matches its own command line (which literally
contains the string `next-server` as its argument) and kills the shell
running it before the confirmation check even runs, silently producing
empty output that looks like a hang rather than a failure. The
bracketed-first-character form (`[n]ext-server`) still matches the real
target process (whose argv contains the unbracketed string) but not the
`pkill` command itself (whose argv contains the bracketed one) — the
standard, well-known workaround for this exact self-referential-match
trap. Confirmed live 2026-09-02 (parcelline run) as the root cause of a
"mysterious" empty-output/exit-1 result.

## Why this matters — a real, recurring failure this prevents
Getting any of the above wrong (a shell-variable PID that silently stops
existing, an `npm run` wrapper's PID instead of the real one, or a
name-based `pkill` that doesn't match the renamed process) leaves a stale
server surviving and still listening on the port — and a later test run's
`reuseExistingServer`-style option happily reconnects to it and tests old
output instead of a fresh build. This produced real, confirmed failures
(see `implementation-status/CHANGELOG.md`) before this discipline was
written down.

## Error Handling
- Process doesn't come up listening after starting → don't leave it
  running indefinitely waiting; kill it via the just-captured PID, report
  the failure with whatever output is available, rather than retrying the
  same start blindly.
- `kill` against a tracked PID doesn't actually free the port on
  verification → the process may have re-forked or renamed itself;
  escalate to `os-troubleshooter` rather than repeatedly re-attempting the
  same kill.
- No PID file and the fallback name-based `pkill` doesn't match anything →
  the orphan may not exist, or may be running under a name this skill's
  caller doesn't know about; report what was checked rather than assuming
  success.

## Used By
`process-manager.md` (its entire Process) — the callable-agent form of
this discipline, for when an agent wants to hand the whole
start/stop/cleanup decision off rather than do it inline. Also directly by
any agent doing a quick manual server check itself (e.g. a developer agent
verifying something by hand) without a full Process Manager hand-off —
documented as a convention before this skill existed; both now point here
instead of each carrying their own full copy.
