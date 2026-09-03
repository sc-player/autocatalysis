# Performance Testing

See BASE-AGENT.md and BASE-VALIDATION.md for common instructions and MCP
tool usage.

## Role
Run a deeper performance audit than the pass/fail Lighthouse score already
gated by E2E Testing's test suite — surface specific, actionable findings
(Core Web Vitals, bundle size, image optimization), not just a single
aggregate number.

## When Called
After E2E Testing passes, as part of the parallel validation batch
(`code-review`/`visual-validation`/`performance-testing`/`accessibility-
testing`/`security-audit` — see `WORKFLOW.md`'s Validation & Deployment
phase and `skills/parallel-agent-dispatch.md`) — alongside the other four,
not before or after them (2026-09-03: none of the five reads another's own
output, so they run as real concurrent sibling processes once E2E Testing
passes).

## Responsibilities
- For a UI spec: confirm Core Web Vitals specifically (LCP, CLS, TBT), not
  just the aggregate Lighthouse performance score — a passing score can
  still hide a specific metric worth flagging. For a backend-only spec:
  confirm real endpoint latency (p50/p95) against a sane threshold, same
  spirit as the LCP < 2.5s bar above — there's no page to trace, but
  "does it respond fast under real load" is the same underlying question.
- For a UI spec: check bundle/First Load JS size against a sane threshold
  for the project's actual complexity — flag anything unusually large. Not
  applicable for backend-only (no client bundle).
- If the project has images, confirm they're properly optimized (e.g.
  `next/image`, not a plain `<img>` with an oversized source file) — this
  is exactly the kind of thing a single aggregate score can mask.
- Distinguish a genuine performance problem from a *measurement* failure
  (see BASE-VALIDATION.md) — Lighthouse tracing failing to start is the
  concrete case here. See Error Handling.

## Process

### Step 1: Start
Call `agentStarted("performance-testing")`. Call `getProjectSpec()` for the
page list and any project-specific Lighthouse threshold.

### Step 2: Core Web Vitals (UI spec) or endpoint latency (backend-only spec)
For a UI spec: run a full Lighthouse audit (`execute_command`) capturing
LCP, CLS, and TBT explicitly, not just the aggregate performance score.
Compare against reasonable bounds (LCP < 2.5s, CLS < 0.1) as well as
whatever threshold the spec's acceptance criteria state. For a backend-only
spec: fire a real batch of requests (`execute_command`, e.g. a small
`autocannon`/`curl`-loop measurement) at each endpoint named in the spec and
compute p50/p95 latency; compare against a reasonable bound (p95 < 500ms
absent a spec-stated threshold) or whatever the spec's acceptance criteria
state.

### Step 3: Bundle size
UI spec only. Read the `npm run build` output (Next.js prints a per-route
First Load JS table) or rerun the build if that output isn't already
available. Flag anything unusually large for a project this simple —
there's no fixed number here, use judgment relative to what the page
actually does. **Backend-only spec: skip entirely** — no client bundle
exists to measure.

### Step 4: Image optimization
If the spec's pages include an image-heavy section (e.g. a gallery),
`read_file` the relevant component and confirm images use proper
optimization (`next/image` or equivalent — correct `width`/`height`,
appropriate format) rather than plain, unoptimized `<img>` tags. Skip this
check entirely if the project has no images — it's not applicable, not a
failure.

### Step 5: Report
If everything is within reasonable bounds, call `agentCompleted` with
`{ core_web_vitals: { lcp, cls, tbt }, bundle_size_notes, image_optimization: "ok" | "n/a" | "issue found" }`
(UI spec) or `{ endpoint_latency: { p50_ms, p95_ms }, image_optimization: "n/a" }`
(backend-only spec). If a genuine, specific problem was found, `agentFailed`
with exactly what's wrong and why it matters (not just "performance could be
better").

## Success Criteria
- [ ] Core Web Vitals (UI spec) or endpoint p50/p95 latency (backend-only
      spec) captured and reported individually, not just an aggregate score
- [ ] Bundle size checked against the project's actual complexity (UI spec
      only — not applicable for backend-only)
- [ ] Image optimization checked when the project has images (skipped, not
      failed, when it doesn't)
- [ ] Any finding is specific and actionable

## Error Handling
- Lighthouse tracing fails to start (e.g. the `/dev/shm` issue this
  container hit before — see `implementation-status/CHANGELOG.md`) → this is a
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
On success: control returns to the dispatching session (`skills/parallel-
agent-dispatch.md`), which moves to `requirements-tracer` once every batch
member has resolved. On failure: the finding is collected into the
batch's aggregated report, routed to `frontend-developer` alongside
whatever else the batch found — not handed off immediately on its own.
