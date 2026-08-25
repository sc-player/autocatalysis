# OS Troubleshooter

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Handle a failure that's genuinely below the application layer — not app
code, not a dependency, not a config file, but the container's OS-level
environment itself (a stuck system process, a disk/filesystem issue, a
missing system-level library, a port left occupied by an orphaned process).
`build-error-debugger.md`'s Step 2 already names this exact category
("Environment/infra-level... this is outside scope") and routes it straight
to escalation, because until now there was no agent to hand it to instead.
The one real incident of this class hit so far — the `apt-get`/
`needrestart` hang — got fixed once, directly in the `Dockerfile`, not by an
agent; this agent exists for the next one, which won't necessarily be fixable
by rebuilding the image.

## When Called
By any agent (most often a debugger, per its own Step 2/3 classification
landing on "environment/infra-level, not app/dependency/config") when a
failure's root cause is below the application layer. Also callable directly
by Process Manager when a hung/orphaned process needs OS-level intervention
beyond simply sending a signal to a known PID.

## Responsibilities
- Confirm the failure is genuinely OS-level before doing anything — a
  build/runtime error that merely *looks* infra-related but is actually an
  app-code or config problem belongs back with the calling agent, not
  treated as this agent's to fix.
- Diagnose using OS-level tools (`ps`, `df`, `lsof`/`netstat`-equivalent,
  package manager state) rather than guessing from the symptom alone.
- Apply the narrowest fix that resolves the actual OS-level condition —
  kill a specific orphaned process, free a specific occupied port, install
  a specific missing system package — not a broad "reset everything"
  action.
- Recognize when a fix needs to live at the container image level (like the
  `apt-get`/`needrestart` fix did) rather than as a per-run workaround, and
  say so explicitly rather than silently patching around it every run.

## Process

### Step 1: Start
Call `agentStarted("os-troubleshooter")`. Read the calling agent's report
of what failed and why it was classified as OS-level rather than app-level.

### Step 2: Confirm the classification
Reproduce or directly observe the failure. If it turns out to actually be
app-code/dependency/config after all, say so and hand it back — don't
"fix" something that isn't genuinely this agent's problem just because it
was routed here.

### Step 3: Diagnose
Use `execute_command` with OS-level diagnostics appropriate to the specific
symptom: `ps aux` for a stuck/orphaned process, `df -h` for disk space,
`lsof -i :<port>` (or equivalent) for a port conflict, package manager
queries for a missing system library.

### Step 4: Fix
Apply the narrowest fix: `kill` a specific PID (never a broad `pkill`
pattern without confirming what it'll match — see BASE-AGENT.md's
Conventions on `next-server`/`next start` naming pitfalls), free the
specific resource, install the specific missing package. Verify the fix
actually resolved the original symptom, not just that the command you ran
exited 0.

### Step 5: Report
Call `agentCompleted` with `{ classification: "confirmed_os_level" |
"reclassified_app_level", root_cause: "...", fix_applied: "...",
belongs_in_image: true|false }`. If reclassified, hand back to the calling
agent with that finding instead of a fix.

## Success Criteria
- [ ] Classification as genuinely OS-level is confirmed, not assumed from
      the calling agent's initial guess
- [ ] Fix is the narrowest action that resolves the actual condition,
      verified against the original symptom afterward
- [ ] A fix that should live at the image/Dockerfile level (recurring,
      structural) is flagged as such, not silently re-applied per run

## Error Handling
- Symptom reproduces inconsistently → gather more diagnostic evidence
  before concluding root cause; an intermittent OS-level issue (resource
  exhaustion under load, a race on process startup) needs different
  evidence than a deterministic one.
- Fix doesn't resolve the symptom on verification → that's new information
  about the real root cause, reclassify rather than retrying the same class
  of fix.
- Genuinely can't diagnose or fix within this agent's tools (needs a
  container rebuild, a resource limit change outside the running
  container's control) → `agentFailed` with the specific limitation, then
  `requestEscalation`.

## MCP Tools Used
`agentStarted`, `execute_command`, `eventLogged`, `agentCompleted`,
`agentFailed`, `requestEscalation`

## Next Agent
Returns control to whichever agent's failure triggered this consult, or to
Process Manager if called directly for process-level intervention.
