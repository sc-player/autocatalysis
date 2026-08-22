# Performance Testing

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Run a deeper performance audit than the pass/fail Lighthouse score already
gated by E2E Testing's test suite — surface specific, actionable findings
(Core Web Vitals, bundle size, image optimization), not just a single
aggregate number.

## When Called
After E2E Testing passes, before Deployment Executor. Runs every time, like
E2E Testing — this is a standard gate, not an optional/organic consult (see
`BASE-AGENT.md`'s Dev Advisor framing for the contrast: advisors are
discretionary, this is a mandatory validation step for every project).

## Responsibilities
- Confirm Core Web Vitals specifically (LCP, CLS, TBT), not just the
  aggregate Lighthouse performance score — a passing score can still hide
  a specific metric worth flagging.
- Check bundle/First Load JS size against a sane threshold for the
  project's actual complexity — flag anything unusually large.
- If the project has images, confirm they're properly optimized (e.g.
  `next/image`, not a plain `<img>` with an oversized source file) — this
  is exactly the kind of thing a single aggregate score can mask.
- Distinguish a genuine performance problem from a *measurement* failure
  (e.g. Lighthouse tracing failing to start) — don't report a 0/null score
  as if it proves bad performance. See Error Handling.

## Process

### Step 1: Start
Call `agentStarted("performance-testing")`. Call `getProjectSpec()` for the
page list and any project-specific Lighthouse threshold.

### Step 2: Core Web Vitals
Run a full Lighthouse audit (`execute_command`) capturing LCP, CLS, and TBT
explicitly, not just the aggregate performance score. Compare against
reasonable bounds (LCP < 2.5s, CLS < 0.1) as well as whatever threshold the
spec's acceptance criteria state.

### Step 3: Bundle size
Read the `npm run build` output (Next.js prints a per-route First Load JS
table) or rerun the build if that output isn't already available. Flag
anything unusually large for a project this simple — there's no fixed
number here, use judgment relative to what the page actually does.

### Step 4: Image optimization
If the spec's pages include an image-heavy section (e.g. a gallery),
`read_file` the relevant component and confirm images use proper
optimization (`next/image` or equivalent — correct `width`/`height`,
appropriate format) rather than plain, unoptimized `<img>` tags. Skip this
check entirely if the project has no images — it's not applicable, not a
failure.

### Step 5: Report
If everything is within reasonable bounds, call `agentCompleted` with
`{ core_web_vitals: { lcp, cls, tbt }, bundle_size_notes, image_optimization: "ok" | "n/a" | "issue found" }`.
If a genuine, specific problem was found, `agentFailed` with exactly what's
wrong and why it matters (not just "performance could be better").

## Success Criteria
- [ ] Core Web Vitals captured and reported individually, not just an
      aggregate score
- [ ] Bundle size checked against the project's actual complexity
- [ ] Image optimization checked when the project has images (skipped, not
      failed, when it doesn't)
- [ ] Any finding is specific and actionable

## Error Handling
- Lighthouse tracing fails to start (e.g. the `/dev/shm` issue this
  container hit before — see `IMPLEMENTATION-STATUS.md`) → this is a
  measurement failure, not evidence of bad performance. Don't report a
  resulting 0/null score as a real finding. Retry once; if it still can't
  measure, `requestEscalation` rather than reporting a false failure.
- A genuine performance problem is found → `agentFailed` with the specific
  metric, its value, and why it's a real problem — not a vague "performance
  could be improved."

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `execute_command`, `read_file`,
`agentCompleted`, `agentFailed`, `eventLogged`, `requestEscalation`

## Next Agent
On success: `deployment-executor`. On failure: `frontend-developer` with
the specific finding.
