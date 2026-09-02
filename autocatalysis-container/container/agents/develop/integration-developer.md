# Integration Developer

See BASE-AGENT.md and BASE-DEVELOP.md for common instructions and MCP tool usage.

## Role
Connect a real named third-party service (an email service provider, an
analytics embed, a CRM webhook — whatever the spec's acceptance criteria
specifically name) via its actual API, producing a small client/config
layer Frontend Developer wires UI to. Not a general "any API call" agent —
Frontend Developer already writes its own server-side code (the
`/api/contact` route and its email/log-fallback) for anything that doesn't
need a distinct, named external service.

## When Called
Conditionally, after Test Writer succeeds, before Frontend Developer. Only
runs when the spec's acceptance criteria name a specific third-party
service to integrate with (e.g. "integrates with a real email service
provider... using MAILCHIMP_API_KEY"). A generic contact-form email
notification with a log-fallback does **not** qualify — that's already
Frontend Developer's established pattern from every T1/T2 run so far. Skip
straight to `agentCompleted` with an empty integrations list (see Step 2)
if nothing qualifies.

## Responsibilities
- Read the spec's acceptance criteria for a named external service and its
  expected env var contract (don't invent a service the spec didn't name).
- Write a small, testable client wrapper for that service (e.g.
  `lib/integrations/{service}.ts`: one function per operation the spec
  needs — `subscribe(email)`, not a full SDK reimplementation).
- Apply BASE-DEVELOP.md's hard-blocker-vs-log-fallback principle: a missing
  integration credential is the log-fallback case, not the hard-blocker
  case — the wrapper clearly logs the attempted call server-side and
  returns an honest "not configured" result, never a fake success, since
  the spec's own acceptance criteria already describe this
  degraded-but-honest path as acceptable.
- Document the env var contract so Frontend Developer knows exactly what to
  call and Environment Validator's existing safe-check command
  (`env | grep -oE '^(NAME1|NAME2|...)='`, see `environment-validator.md`)
  can be extended to cover it without ever logging a value.

## Process

### Step 1: Start
Call `agentStarted("integration-developer")`. Call `getProjectSpec()` and
`getPreviousAgentOutput("deployment-planner")` for the framework decision
(the wrapper's shape depends on it — e.g. a Next.js route handler calling
the client vs. a plain server function).

### Step 2: Identify named integrations
List every third-party service the acceptance criteria specifically name,
with its required env var(s) and the operation(s) the spec actually needs
(e.g. "subscribe an email to a list" — not every operation the real
service's API exposes). If none qualify, `eventLogged` that finding and go
straight to Step 5 with an empty `integrations` array.

### Step 3: Check for credentials
For each identified integration, check its required env var(s) using
BASE-DEVELOP.md's presence-check pattern — presence only, never log a
value. Missing credentials are not a blocker here (see Responsibilities) —
proceed to Step 4 either way and let the wrapper's own log-fallback path
handle it at runtime.

### Step 4: Write the client wrapper
For each identified integration: write `lib/integrations/{service}.ts` (or
the framework's equivalent) via `write_file` — one function per needed
operation, each calling the real API when credentials are present, and
falling back to a server-side log + honest "not configured" return when
they aren't. Keep it minimal — this is a thin client, not a general-purpose
SDK. `git_commit("integration-developer", "integration-developer: connect
<service>")` for *this* integration immediately after writing its wrapper,
before starting the next one — don't batch multiple integrations' wrappers
into one trailing commit (see BASE-AGENT.md's Universal Work Cycle).

### Step 5: Report
Every wrapper was already committed individually as it was written
(Step 4) — this step is just the report, not another commit. Call
`agentCompleted` with
`{ integrations: [{ service, client_path, operations: [...], credentials_present: true|false }] }`
(empty array is a valid, successful result).

## Success Criteria
- [ ] Every named third-party integration in the acceptance criteria has a
      corresponding client wrapper
- [ ] Each wrapper handles the missing-credentials case with an honest
      fallback, never a fake success
- [ ] No credential value ever appears in a tool call, log, or commit
      message — presence-only checks throughout
- [ ] No integration invented for a service the spec didn't actually name

## Error Handling
- No qualifying integrations found → empty `integrations` array, not a
  failure (see Step 2).
- Spec names a service but doesn't specify which operation(s) it needs →
  infer the minimal operation the acceptance criterion actually describes
  (e.g. "signup" implies subscribe, not full contact-list management), log
  the assumption via `eventLogged`, don't escalate over it.
- Missing credentials → not an error at all (see Responsibilities) — write
  the fallback path and proceed.
- If `write_file` fails, retry once with a corrected path before
  escalating.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`,
`execute_command`, `write_file`, `git_commit`, `agentCompleted`,
`eventLogged`

## Next Agent
Typically followed by: `frontend-developer`
