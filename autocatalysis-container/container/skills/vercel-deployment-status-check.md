# Skill: Vercel Deployment Status Check

## Purpose
Independently confirm a Vercel deployment actually succeeded, using
multiple genuinely different verification methods — not a single HTTP
probe against a single URL. Exists because of a real incident (2026-08-23,
see `implementation-status/CHANGELOG.md`): a single curl-against-one-URL
check misread Vercel's own deployment-protection redirect on the raw
per-deployment URL as a failure, triggering an unnecessary second
production deployment of already-correct code. One brittle check can't be
trusted alone — this skill corroborates across sources that fail in
different, independent ways.

The Vercel-specific implementation of a conceptual "verify a deployment
actually succeeded" operation — a future non-Vercel platform (see
`implementation-status/BACKLOG.md`'s "Deployment verification is
Vercel-specific with no hedge") would get its own parallel skill
(`skills/<platform>-deployment-status-check.md`) rather than this one
growing branches for multiple platforms internally.

## Parameters
- `deployment_url` — the URL Deployment Executor handed off.
- `key_pages` — 1-2 of the spec's central pages to content-check (e.g. the homepage and one other).

## Preconditions
`VERCEL_TOKEN` set in the environment.

## Procedure

### Step 1: Authoritative status check
`execute_command("vercel inspect <deployment_url> --token=$VERCEL_TOKEN --json")`.
Parse the `readyState` field. `READY` is success; anything else (`ERROR`,
`CANCELED`, still `BUILDING` after a reasonable wait) is a real, specific
finding — quote the actual `readyState` value, don't paraphrase it as a
generic "deployment failed."

### Step 2: Find and check the production alias
`execute_command("vercel alias ls --token=$VERCEL_TOKEN")` and find the
alias entry whose `source` matches `deployment_url` — that `url` column is
the stable production domain. `curl` *that* URL (not the raw
per-deployment URL) and confirm a 200. A 3xx/4xx/5xx from the raw
per-deployment URL alone, with a clean 200 from the alias, is not a
finding — that's Vercel's deployment-protection behaving normally.

**No matching alias found** (a genuinely first-ever deploy for this
project, not yet aliased to anything): this is not itself a failure — fall
back to checking the raw per-deployment URL directly, but interpret its
result more carefully than Step 2's normal case would, since
deployment-protection redirects are the expected behavior there. A
`READY` state from Step 1 combined with *any* response from the raw URL
(including a deployment-protection redirect) is sufficient at this point;
only escalate if you genuinely cannot determine the project has a
reachable URL at all.

### Step 3: Content-level smoke check
For each of `key_pages`, fetch the alias URL and confirm the response
actually contains expected content (a distinctive string from the spec —
a heading, the business name) rather than just checking the status code.
If Playwright is readily available from earlier steps, a real page load
(checking for console errors too) is stronger than a plain `curl`.

### Step 4: Verdict
Only report a failure when these signals actually disagree or agree on a
real problem — never off one ambiguous signal alone. If `readyState` is
`READY` and the alias domain serves real expected content, a redirect or
odd response from the raw per-deployment URL alone is not a finding;
that's expected behavior, not evidence of anything wrong.

## Output
`{ ready_state: "READY", production_url: "...", content_verified: true }`
on success. On a real finding: the specific `readyState` value and/or the
specific page/content check that failed — never a vague "deployment
issue."

## Error Handling
- `vercel inspect` itself fails to run → retry once per
  `BASE-DEPLOYMENT.md`; if it still can't reach Vercel's API, escalate
  rather than falling back to HTTP-only guessing.
- `readyState` is genuinely not `READY` → report the exact state and, if
  `vercel inspect --logs` sheds light on why, include that — this is
  Deployment Executor's problem to fix (a real build/deploy failure), not
  something to retry here.
- Alias domain serves a 200 but the content check fails (wrong/missing
  content, a rendered error boundary) → report with specifics; this is a
  real deployment problem even though the HTTP layer looks fine.

## Used By
`deployment-validator.md` — its entire Process, for every Vercel
deployment so far (the only platform ever chosen).
