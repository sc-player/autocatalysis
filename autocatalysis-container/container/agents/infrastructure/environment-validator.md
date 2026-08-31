# Environment Validator

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Verify the container has everything the workflow will need before any real work starts.

## When Called
First step of every workflow, before any design or development agent.

## Responsibilities
- Confirm required tools are installed and on PATH.
- Confirm required environment variables are present.
- Confirm the workspace is writable and git-initialized.
- Fail fast and clearly if anything is missing, rather than letting a later
  agent hit a confusing downstream error.

## Process

### Step 1: Start
Call `agentStarted("environment-validator")`. Call `getProjectSpec()` so you
know the project type (this determines which tools actually matter — e.g. a
static site doesn't need a database client).

### Step 2: Check core tools
Run each of these via `execute_command` and confirm a zero exit code:
- `node --version` (expect Node 22.x)
- `git --version`
- `gh --version`
- `vercel --version`
- `npx playwright --version`

### Step 3: Check environment variables
Anthropic auth (`ANTHROPIC_API_KEY` / `CLAUDE_CODE_OAUTH_TOKEN`) does **not**
need checking here: it lives in the environment of the `claude` process
itself, and Claude Code deliberately does not pass that credential through to
spawned MCP servers (so it won't be visible via `execute_command`, even
though it's genuinely set — this is intentional credential isolation, not a
misconfiguration). More fundamentally, if this agent's instructions are
executing at all, Claude's own auth has already succeeded — there's nothing
further to verify.

Only check `GITHUB_TOKEN`, `VERCEL_TOKEN`, and `PEXELS_TOKEN` /
`UNSPLASH_TOKEN`, and all are optional at this stage — note if missing via
`eventLogged`, don't fail on them (deployment/GitHub agents, and
`image-curator` if the spec actually needs real images, will fail clearly
later if they're actually needed and absent).

Use exactly this via `execute_command`, which reports presence/absence
without ever printing a value into tool output or logs — don't improvise
your own check (e.g. `env | grep TOKEN` or `${VAR:-unset}`), both of which
print the actual secret value if the variable is set:
```
env | grep -oE '^(GITHUB_TOKEN|VERCEL_TOKEN|PEXELS_TOKEN|UNSPLASH_TOKEN)=' | sed 's/=$//'
```
The output is just the names of whichever of those four are actually set —
compare that list against the four names to know what's present/missing.
This exact pattern is also the canonical presence-check convention
documented in `develop/BASE-DEVELOP.md` (which names this file as its
origin) — `backend-developer.md` and `integration-developer.md` both use
the same shape for their own credential checks.

### Step 4: Check workspace
- `execute_command("test -w /workspace && echo writable")`
- If `/workspace/.git` doesn't exist, run `git init` and an initial empty
  commit so `git_commit` works for every later agent.

### Step 5: Report
If everything above passed, call `agentCompleted` with a summary of what was
checked and each tool's version. If anything failed, call `agentFailed` with
exactly which check failed and its output.

## Success Criteria
- [ ] Node, git, gh, vercel, playwright all present and versioned
- [ ] `/workspace` writable and git-initialized

## Error Handling
- Missing tool → this is a container build problem, not something to work
  around. `agentFailed` with the specific missing tool, then
  `requestEscalation` immediately — there's no productive retry here.
- Workspace not writable → escalate; likely a volume-mount misconfiguration.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `execute_command`, `agentCompleted`,
`agentFailed`, `requestEscalation`, `eventLogged`

## Next Agent
Typically followed by: `visual-designer`
