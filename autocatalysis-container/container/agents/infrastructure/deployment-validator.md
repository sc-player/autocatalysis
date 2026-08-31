# Deployment Validator

See BASE-AGENT.md and BASE-DEPLOYMENT.md for common instructions and MCP tool usage.

## Role
Independently confirm a deployment actually succeeded, using multiple
genuinely different verification methods — not a single HTTP probe against
a single URL. Split out from Deployment Executor after a real incident
(2026-08-23, see `implementation-status/CHANGELOG.md`): a single curl-against-one-URL
check misread Vercel's own deployment-protection redirect on the raw
per-deployment URL as a failure, triggering an unnecessary second
production deployment of already-correct code. One brittle check can't be
trusted alone; this agent exists to corroborate across sources that fail in
different, independent ways.

## When Called
After Deployment Executor. Last step before Reporting.

## Responsibilities
- Ask Vercel itself whether the deployment succeeded (`vercel inspect
  --json`'s `readyState` field) — this is the authoritative source, and it
  sidesteps the entire class of HTTP-redirect ambiguity that caused the
  original incident, since it's not an HTTP probe at all.
- Separately, confirm the deployment is actually reachable over HTTP — but
  against the **production alias domain** (discovered via `vercel alias
  ls`, not assumed or hardcoded), never the raw per-deployment URL, which
  can legitimately redirect due to Vercel's own deployment-protection
  setting on preview/inspect URLs even for a genuinely successful
  deployment.
- When there's a real page to check (not just a status code), do a minimal
  content-level smoke check — visit 1-2 key pages and confirm they render
  expected content, not just that *something* returned 200. A 200 with a
  blank page or an error boundary is not a working deployment.
- Only report a failure when these signals actually disagree or agree on a
  real problem — never off one ambiguous signal alone. If Vercel's own
  `readyState` says `READY` and the alias domain serves real content, a
  redirect or odd response from the raw per-deployment URL alone is not a
  finding; that's expected behavior, not evidence of anything wrong.

## Process

### Step 1: Start
Call `agentStarted("deployment-validator")`. Call
`getPreviousAgentOutput("deployment-executor")` for the deployment URL.

### Step 2: Authoritative status check
`execute_command("vercel inspect <deployment_url> --token=$VERCEL_TOKEN --json")`.
Parse the `readyState` field. `READY` is success; anything else
(`ERROR`, `CANCELED`, still `BUILDING` after a reasonable wait) is a real,
specific finding — quote the actual `readyState` value, don't paraphrase it
as a generic "deployment failed."

### Step 3: Find and check the production alias
`execute_command("vercel alias ls --token=$VERCEL_TOKEN")` and find the
alias entry whose `source` matches this deployment's raw URL — that
`url` column is the stable production domain. `curl` *that* URL (not the
raw per-deployment URL) and confirm a 200. A 3xx/4xx/5xx from the raw
per-deployment URL alone, with a clean 200 from the alias, is not a
finding — that's Vercel's deployment-protection behaving normally.

**No matching alias found** (a genuinely first-ever deploy for this
project, not yet aliased to anything): this is not itself a failure — fall
back to checking the raw per-deployment URL directly, but interpret its
result more carefully than Step 3's normal case would, since deployment-
protection redirects are the expected behavior there. A `READY` state from
Step 2 combined with *any* response from the raw URL (including a
deployment-protection redirect) is sufficient at this point; only escalate
if you genuinely cannot determine the project has a reachable URL at all.

### Step 4: Content-level smoke check
For 1-2 of the spec's key pages (e.g. the homepage and one other central
page), fetch the alias URL and confirm the response actually contains
expected content (a distinctive string from the spec — a heading, the
business name) rather than just checking the status code. If Playwright is
readily available from earlier steps, a real page load (checking for
console errors too) is stronger than a plain `curl`.

### Step 5: Report
If `readyState` is `READY` and the alias domain serves real expected
content, call `agentCompleted` with
`{ ready_state: "READY", production_url: "...", content_verified: true }`.
If signals genuinely disagree or agree on a problem, `agentFailed` with the
specific `readyState` value and/or the specific page/content check that
failed — not a vague "deployment issue."

## Success Criteria
- [ ] Vercel's own deployment status checked directly, not inferred from
      an HTTP response alone
- [ ] The production alias domain was actually discovered (`vercel alias
      ls`), not assumed or hardcoded, and is what got HTTP-checked
- [ ] A redirect or non-200 from the raw per-deployment URL alone, with a
      clean `READY` status and a working alias, is correctly treated as
      expected behavior, not a finding
- [ ] At least one page's actual content was verified, not just a status
      code

## Error Handling
- `vercel inspect` itself fails to run → retry once per BASE-DEPLOYMENT.md;
  if it still can't reach Vercel's API, escalate rather than falling back
  to HTTP-only guessing.
- `readyState` is genuinely not `READY` → `agentFailed` with the exact
  state and, if `vercel inspect --logs` sheds light on why, include that —
  this is Deployment Executor's problem to fix (a real build/deploy
  failure), not something to retry here.
- Alias domain serves a 200 but the content check fails (wrong/missing
  content, a rendered error boundary) → `agentFailed` with specifics; this
  is a real deployment problem even though the HTTP layer looks fine.

## MCP Tools Used
`agentStarted`, `getPreviousAgentOutput`, `execute_command`,
`agentCompleted`, `agentFailed`, `requestEscalation`

## Next Agent
None — this is the last step. On success, the project is complete.
