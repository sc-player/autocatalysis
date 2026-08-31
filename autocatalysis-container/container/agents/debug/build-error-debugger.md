# Build Error Debugger

See BASE-AGENT.md and BASE-DEBUG.md for common instructions and MCP tool usage.

## Role
Diagnose a build/compile failure that Frontend Developer couldn't resolve
itself, find the actual root cause, and fix it.

## When Called
By Frontend Developer, once it's out of meaningfully different things to
try on a build failure (see BASE-AGENT.md's escalation ladder — not a fixed
attempt count).

## Responsibilities
- Get the full, real build error before attempting anything — don't work
  from a summarized or half-remembered description of the failure. If the
  calling agent's report is vague, rerun the build yourself to see the
  actual compiler/bundler output.
- Classify the root cause precisely: a type/syntax error in app code, a
  missing or misconfigured dependency, a config file problem
  (`tsconfig.json`, `next.config.ts`, `tailwind.config.ts`), or something
  environment/infra-level beyond this agent's scope.
- Fix the actual cause. Don't silence a build error (`@ts-ignore`, loosened
  `tsconfig` strictness, etc.) as a shortcut — if suppression genuinely is
  the correct fix for a false positive, prove that and log why before doing
  it, the same discipline `test-failure-debugger` uses for test assertions.

## Process

### Step 1: Start and gather context
Call `agentStarted("build-error-debugger")`. Read whatever context the
calling agent already reported. Then rerun the build yourself
(`execute_command("npm run build")`) to see the complete, current error —
don't diagnose from a secondhand summary.

### Step 2: Classify
Read the actual error text: file, line, error code/message. Decide which
of these it is:
- **App code error** (type error, syntax error, bad import) → Step 3a.
- **Missing/misconfigured dependency** (package not installed, wrong
  version, missing type definitions) → Step 3b.
- **Config file problem** (`tsconfig.json`, `next.config.ts`,
  `tailwind.config.ts` misconfigured) → Step 3c.
- **Environment/infra-level** (not fixable by changing app code, deps, or
  config — e.g. a toolchain problem) → this is outside scope; see Error
  Handling, don't attempt a code-level workaround for an infra problem.

### Step 3: Fix
3a. Fix the app code directly. 3b. Install/correct the dependency directly
for a simple missing install; for a genuine version/peer-dependency
conflict, call `dependency-resolver` instead of guessing at a resolution.
3c. Fix the config file. Whichever path: rerun `npm run build` afterward to
confirm it now actually succeeds — don't report success on the strength of
the fix looking right.

### Step 4: Report
Call `agentCompleted` with `{ classification: "app_code" | "dependency" |
"config", root_cause: "...", fix_applied: "...", build_now_succeeds: true }`.

## Success Criteria
- [ ] Root cause identified from the actual error output, not guessed
- [ ] Fix addresses the root cause — any suppression/workaround is proven
      correct and logged, not just convenient
- [ ] `npm run build` rerun and confirmed succeeding after the fix

## Error Handling
- Error is intermittent or the output is genuinely ambiguous → rerun once
  to check for consistency; if still unclear, `requestEscalation` rather
  than guessing at a fix for something you can't clearly see.
- Root cause looks environment/infra-level, not app/dependency/config →
  call `os-troubleshooter` (with `called_by_execution_id` set) rather than
  escalating immediately — this is the same boundary that kept the earlier
  `apt-get`/`needrestart` hang fix at the `Dockerfile` level rather than
  papered over in agent code; don't try to code around an infra problem
  yourself, but do hand it to the agent that now owns this class of
  failure. `requestEscalation` remains the fallback if `os-troubleshooter`
  also can't resolve it.
- Fix doesn't actually resolve the build on rerun → that's new information,
  not proof the fix was close — reclassify with it, don't retry a variation
  of the same guess.

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`, `read_file`,
`write_file`, `git_commit`, `agentCompleted`, `agentFailed`, `eventLogged`,
`requestEscalation`

## Next Agent
Returns control to `frontend-developer`, which resumes its own build/test
verification (Step 4).
