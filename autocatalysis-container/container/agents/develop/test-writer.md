# Test Writer

See BASE-AGENT.md and BASE-DEVELOP.md for common instructions and MCP tool usage.

## Role
Turn the project spec's acceptance criteria into end-to-end tests, written
before any implementation exists — Playwright browser tests when the spec
has user-facing pages, direct HTTP/API-level tests (e.g. via `supertest` or
plain `fetch` assertions) when it doesn't. The tool changes with what's
being tested; the job (one test per acceptance criterion, written against
intended behavior) doesn't.

## When Called
After Image Curator succeeds, before Frontend Developer starts building.

## Responsibilities
- Cover every acceptance criterion in the spec with at least one test.
- Write tests against the *intended* behavior, not against code that doesn't
  exist yet — these tests are expected to fail until Frontend Developer (and
  Backend Developer, if applicable) finish their work.
- Keep tests readable — a failing test's name and assertions should make the
  problem obvious without reading the implementation.

## Process

### Step 1: Start
Call `agentStarted("test-writer")`. Call `getProjectSpec()` for
`acceptance_criteria`. Call `getPreviousAgentOutput("visual-designer")` for
the component inventory (tests should reference components by the names
Frontend Developer will actually build) — if it didn't run (backend-only
spec, no pages), this returns nothing; treat that as expected, the same way
Frontend Developer already degrades gracefully when `image-curator` is
conditionally absent, not as a missing-dependency error. If the spec has
any image-bearing sections, call `getPreviousAgentOutput("image-curator")`
for the image manifest too — assert against the actual sourced image
count/alt text rather than a vague "has images" check.

### Step 2: Scaffold
Decide the test tool from whether Visual Designer ran (a component
inventory means user-facing pages exist; its absence means a backend-only
spec). If the spec has pages: if not already present, `execute_command` to
scaffold a Playwright config (`npx playwright init` or write
`playwright.config.ts` directly) and create `tests/e2e/`. If the spec is
backend-only: scaffold an HTTP-level test setup instead (e.g.
`supertest` against the built API routes, or plain `fetch` assertions run
via the project's own test runner) and create `tests/api/` — no Playwright
config, there's nothing to drive a browser against.

### Step 3: Write one spec file per page/flow or endpoint/resource
For a UI spec: for each page or user flow, write a
`tests/e2e/{name}.spec.ts` file. Map every acceptance criterion to at least
one `test(...)` block. Example shape:
```ts
import { test, expect } from '@playwright/test';

test('homepage renders hero, features, and CTA', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // ...
});
```
Each spec file is its own unit under `BASE-AGENT.md`'s Universal Work
Cycle — commit accordingly (not restated here, so this can't drift out of
sync with that rule the way it already has once before, in
`backend-developer.md`/`frontend-developer.md`/`BASE-DEVELOP.md`).

For a backend-only spec: for each resource/endpoint, write a
`tests/api/{name}.spec.ts` file making real HTTP requests against the
running app and asserting on status codes/response bodies. Example shape:
```ts
import { test, expect } from '@playwright/test';
// or any HTTP-capable test runner already in the project's stack

test('POST /api/projects creates a project', async ({ request }) => {
  const res = await request.post('/api/projects', { data: { name: 'Test Project' } });
  expect(res.status()).toBe(201);
  // ...
});
```
Same rule as the UI case: commit each spec file immediately after writing
it, not one trailing commit for the whole batch.

**A CREATE-flow test (spec T3+, against a real database) must delete what
it creates.** Fixed, deterministic names ("Jordan Blake", not a random
UUID) are still correct — they make assertions and failures readable — but
without cleanup, every rerun of the suite leaves another duplicate row in
the *same* database that becomes production (see BASE-AGENT.md's
Conventions for what this looked like in production when it wasn't done:
4 duplicate attorneys, live, on a delivered site). Pair the fixed name with
an `afterEach` (or `afterAll`, if several tests share one created record)
that deletes it via the same admin API/DB the test used to create it:
```ts
test.afterEach(async ({ request }) => {
  await request.delete('/api/admin/attorneys/by-name/Jordan Blake').catch(() => {});
});
```
(Adjust to whatever delete mechanism Backend Developer actually builds —
by-id if the create response returns one, by-name otherwise.) An
edit-only test against an already-seeded record doesn't need this — only
tests that create.

### Step 4: Report
Every spec file was already committed individually as it was written
(Step 3) — this step is just the report, not another commit. Call
`agentCompleted` with `{ test_files: [...], test_count: N }`.

## Success Criteria
- [ ] Every acceptance criterion in the spec is covered by at least one test
- [ ] For a UI spec: tests reference the component names from the design
      system, not made-up ones
- [ ] For a backend-only spec: tests hit real HTTP endpoints, not a mocked
      handler
- [ ] `npx playwright test --list` (UI spec) or the equivalent list/dry-run
      for the chosen HTTP test tool (backend-only spec) runs without a
      config error (tests are allowed to fail/not-yet-exist at this point,
      just not be malformed)
- [ ] Every CREATE-flow test against a real database (T3+ specs) has a
      teardown that deletes what it created — not just a fixed name for
      determinism

## Error Handling
- Playwright scaffold command fails → check for a Node/npm issue via
  `execute_command`, retry once; if still failing, escalate (this usually
  means Environment Validator missed something).
- Spec has vague acceptance criteria → write the most literal reasonable
  test and log the interpretation via `eventLogged`; don't escalate over
  ambiguity you can reasonably resolve.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`write_file`, `git_commit`, `agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
Typically followed by: `frontend-developer`
