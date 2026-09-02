# Changelog — Autocatalysis

Chronological, append-only record of what was built, found, and fixed
during Phase 1. Split out from the old monolithic `IMPLEMENTATION-STATUS.md`
(2026-08-30) — this file is history and is never rewritten in place, only
appended to. For current state, see `STATUS.md` and `AGENT-STATUS.md` in
this same folder; for open/forward-looking items, see `BACKLOG.md`.

Two threads run through the earliest entries in parallel, covering the same
2026-08-21 → 2026-08-23 date range from different angles, exactly as they
were originally written: "Built" (what got added) and "Resolved" (what got
found and fixed). Later entries (2026-08-24 onward) merge into a single
chronological thread.

---

## Built, 2026-08-21 → 2026-08-23

- **Repo scaffold** — `Dockerfile`, `docker-compose.yml`, `.env.example`,
  directory layout (`container/` = ships in the image, `container-tests/` =
  validates it — see `README.md` for why).
- **Dockerfile** — Ubuntu 22.04, Node 22, git, gh, vercel CLI, Claude Code CLI,
  Playwright + Chromium, non-root user. **Built successfully 2026-08-21**
  (`docker compose build`, image `autocatalysis:local`) — no breaks. Verified
  inside the container: Node 22.23.2, npm 10.9.8, Claude Code CLI 2.1.239,
  gh 2.98.0, Playwright 1.62.1.
- **`container/mcp/project-state-server.js`** — Local MCP server (stdio)
  implementing an event-driven tool surface (14 tools: 5 event, 3
  context, 5 file op, + `requestEscalation`) against local JSON files
  (`.project-state.json`, `.session-log.jsonl`). **Runtime-verified
  2026-08-21** — `npm install` succeeded (SDK 1.30.0), and
  `container-tests/mcp/smoke-test.mjs` (a real MCP client over stdio, own
  package.json/deps, kept in the repo as a regression check) exercises all
  14 tools against a scratch workspace: all pass. `.project-state.json` and
  `.session-log.jsonl` are written correctly. `git_commit` wasn't exercised
  (needs a git-initialized workspace) but the implementation is a thin
  `git add -A && git commit` wrapper.
- **`container/agents/BASE-AGENT.md`** — Shared MCP tool reference, error
  handling ladder, decision framework, conventions.
- **7 priority agents**: `environment-validator`, `visual-designer`,
  `test-writer`, `frontend-developer`, `e2e-testing`, `deployment-agent`
  (originally combined; split 2026-08-22 into `deployment-planner` +
  `deployment-executor` — see below), `project-manager`.
- **`container/agents/debug/test-failure-debugger.md`** — First debugging
  agent, added 2026-08-22 after chained testing hit a real case for it (see
  `container-tests/TEST-LOG.md`, Step 5). Classifies a failing test as an
  app bug or a test-authoring bug and fixes whichever is actually wrong;
  reachable from `frontend-developer` (out of ideas) or directly from
  `e2e-testing` (previously-diagnosed failure, skips a pointless bounce
  through `frontend-developer`).
- **4 more T1 agents, 2026-08-22:**
  `container/agents/infrastructure/deployment-planner.md` (new — decides
  platform/framework early, before design/implementation start; Frontend
  Developer now reads its decision instead of silently defaulting) and
  `deployment-executor.md` (the old `deployment-agent.md`'s content,
  executing the planner's decision) replace the single combined
  `deployment-agent.md`. `container/agents/debug/build-error-debugger.md`
  (new — same isolated-repro discipline as `test-failure-debugger`, scoped
  to compile/build failures; already referenced in `frontend-developer.md`).
  `container/agents/validation/performance-testing.md` (new — a mandatory
  gate, not an optional consult like the Dev Advisors: Core Web Vitals,
  bundle size, image optimization, deliberately deeper than the pass/fail
  Lighthouse check already in the E2E suite). None of these 4 have been run
  yet — written but unverified.
- **`container/workflows/website-workflow.md`** — Now an 8-step sequence
  (was 6): `environment-validator` → `deployment-planner` → `visual-designer`
  → `test-writer` → `frontend-developer` → `e2e-testing` →
  `performance-testing` → `deployment-executor`, plus `test-failure-debugger`
  and `build-error-debugger` on the error path. Covers test project #1 only
  (see below).
- **`specs/`** (repo root) — reorganized 2026-08-22 into
  `specs/tier-0-smoke-test/consulting-firm.json` (the original spec, 2
  successful runs so far — see `container-tests/TEST-LOG.md` — kept as a
  pure pipeline sanity check, not meant to exercise the full T1 agent
  roster) and `specs/tier-1-simple-static-page/` (3 variants designed to
  actually exercise T1's agents — `artisan-bakery.json`,
  `fitness-studio.json`, `photography-studio.json`; none run yet). See
  `container-tests/TESTING-CONVENTIONS.md`, "Spec variety within a test
  tier," for the reasoning.
- **`container/agents/design/image-curator.md`** — First T2 agent, added
  2026-08-22. Sources real stock photography (`PEXELS_TOKEN` preferred —
  keys issue instantly; `UNSPLASH_TOKEN` fallback, since Unsplash now
  gates even Demo-tier keys behind a ~5-day review, discovered mid-session
  when actually trying to register one) for every image-bearing spec
  section instead of the placeholder graphics `frontend-developer` shipped
  for T1's `photography-studio` gallery. Wired into `website-workflow.md`
  right after `visual-designer`, before `test-writer` (now a 9-step
  sequence); hands off `design-system/images.json` (paths, alt text,
  licensing/attribution), which `test-writer` and `frontend-developer` were
  both updated to read. `environment-validator` and `.env.example` updated
  for the new optional `PEXELS_TOKEN`/`UNSPLASH_TOKEN`. **Validated live
  2026-08-22** — see the T2 run result below.
- **The remaining 5 T2 candidate agents, all added 2026-08-22 as a
  deliberate exception to "build against encountered need"** —
  `website-workflow.md` rewired from 9 steps to 13 (3 marked **candidate**)
  to actually call them. **Validated live 2026-08-22** — 4 of the 5
  (`UX Designer`, `Integration Developer`, `Visual Validation`,
  `Accessibility Testing`) ran for the first time on the
  `riverbend-conservation-trust` run and worked correctly, including
  Accessibility Testing catching 2 genuine WCAG AA defects (a contrast
  failure, a missing landmark) that were fixed and re-verified within the
  same autonomous run — see
  `../autocatalysis-runs/run-2026-08-22_231048-tier2-riverbend-conservation-trust/REPORT.md`.
  `Runtime Error Debugger` still unexercised — no genuine runtime crash
  occurred in that run.
  - **`container/agents/design/ux-designer.md`** — candidate, after
    Visual Designer, before Image Curator. Designs the concrete state
    machine (steps, per-step validation, transitions) for any genuinely
    multi-step/stateful flow the spec names, writing
    `design-system/flows.json` (empty `flows` array — a valid, successful
    result — when nothing qualifies, which is most specs including every
    T1 run so far).
  - **`container/agents/develop/integration-developer.md`** — candidate,
    after Test Writer, before Frontend Developer. Connects a real named
    third-party service (an ESP, an analytics embed — whatever the spec's
    acceptance criteria specifically name) via a thin client wrapper under
    `lib/integrations/`, applying the same missing-credential
    log-fallback discipline already established for `ContactForm` rather
    than treating it as a hard blocker. A generic contact-form
    email/log-fallback doesn't qualify — that's Frontend Developer's own
    existing pattern.
  - **`container/agents/debug/runtime-error-debugger.md`** — reactive, not
    a fixed workflow step (like `test-failure-debugger`/
    `build-error-debugger`). Called by Frontend Developer's own existing
    Error Handling entry ("app crashes at runtime") or by E2E Testing on an
    already-diagnosed uncaught exception; classifies a crash as an app bug
    vs. an environment/config issue and fixes whichever is actually true.
  - **`container/agents/validation/visual-validation.md`** — core (always
    runs), after E2E Testing (whose own bounding-box responsive check
    explicitly disclaims being "a full visual regression tool"), before
    Performance Testing. Depth scales with actual layout complexity — a
    baseline smoke-test pass for every project, real depth only when the
    component inventory has something worth checking (masonry/
    variable-height grids, sticky-nav mobile collapse, lightbox/overlay
    open-dismiss behavior, active-state visual distinction).
  - **`container/agents/validation/accessibility-testing.md`** — core
    (always runs), after Performance Testing, before Deployment Executor.
    Same depth-scaling shape as Visual Validation: baseline contrast/
    keyboard-nav/heading-structure checks for every project (not just
    Lighthouse's aggregate score — the aperture run's Performance Testing
    already found a real 3.48:1 pairing that passed anyway since the
    aggregate score cleared 90), real depth only when the project has
    custom interactive components or an explicit stricter accessibility
    bar to check.
- **Project Manager restructured as a `BASE-WORKFLOW.md` "base agent,"
  2026-08-22 (prompted by the "candidate" tagging above needing an actual
  decision-maker).** Previously scoped only implicitly via a Prerequisites
  pointer in `website-workflow.md`; now declared in `BASE-WORKFLOW.md`'s
  new "Base Agents" section as included in every workflow regardless of
  project type — parallel to how `BASE-AGENT.md` is shared infrastructure,
  except Project Manager stays a real, distinct, counted agent file (still
  formally adopted as a role), not dissolved into prose the way an earlier
  pass of this same change wrongly tried. `project-manager.md` gained the
  actual step-selection responsibility: for each **candidate** step in a
  workflow file's own Agent Sequence, judge it against its stated trigger
  condition *before* adopting that role (before reading the full agent file
  or calling `agentStarted`) — same judgment quality as the agent's own
  self-check, since it's the same continuous session either way, just
  skipping the cost of a full role adoption for a step that was never going
  to do real work. Biased to invoke when uncertain (a wrongly-invoked
  candidate costs one cheap self-report-empty turn; a wrongly-skipped one
  costs a missed requirement surfacing much later as a real failure) and
  required to log every skip via `eventLogged` rather than a silent
  omission. `website-workflow.md`'s 13 steps are now explicitly marked
  **core** (10) or **candidate** (3: Image Curator, UX Designer, Integration
  Developer) instead of the previous ad hoc "conditional" language.
  **Validated live 2026-08-22–23, both directions.** The
  `riverbend-conservation-trust` run's very first log lines, before
  Environment Validator even started, are Project Manager stating its
  candidate judgment for all 3 (UX Designer, Image Curator, Integration
  Developer: all correctly judged needed), each later confirmed correct by
  that agent's own work. The `marrow-and-vine-bistro` run then exercised
  the complementary case: Project Manager correctly **skipped** both UX
  Designer and Integration Developer (no multi-step flow, no named
  third-party service in that spec — see its entry below), invoking only
  Image Curator, with real stated reasoning logged at each decision either
  way.
- **`specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`**
  — First T2 spec, added 2026-08-22. 6 real pages + `/spec-input`
  (Home/Portfolio/About/Services/Blog/Contact) with site-wide nav, a static
  blog listing, and a genuine 10+ image Portfolio gallery specifically to
  exercise `image-curator` and give `photography-studio`'s T1 weak spot a
  real retry. **Passed live 2026-08-22** — 9/9 agents, zero escalations,
  deployed to `workspace-wine-omega-70.vercel.app`; see
  `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
- **`specs/tier-2-multi-page-marketing-site/riverbend-conservation-trust.json`**
  and **`marrow-and-vine-bistro.json`** — T2's 2nd and 3rd spec variants,
  added 2026-08-22.
  - `riverbend-conservation-trust.json` (nonprofit, `brand_colors: null` —
    the "no colors given" path aperture didn't test) targets
    `Integration Developer` (a real Mailchimp newsletter signup, not a
    static form), `UX Designer` (a 3-step Volunteer signup flow with its
    own step validation), and `Accessibility Testing` (an explicit
    keyboard-nav/ARIA/heading-hierarchy bar beyond the existing Lighthouse
    a11y gate, plus a real FAQ accordion needing correct `aria-expanded`/
    `aria-controls` state). **Passed live 2026-08-22** — all 13 applicable
    steps complete, zero escalations, Visual Designer chose its own palette
    (spec left `brand_colors: null`), UX/Integration Developer both
    correctly judged needed and ran cleanly, Accessibility Testing caught
    and Frontend Developer fixed 2 genuine WCAG AA defects (a contrast
    failure, a missing footer landmark) within the same autonomous run,
    deployed to `workspace-wine-omega-70.vercel.app`. First `.claude-usage.json`
    cost data ever captured: $7.06, cache-read:cache-creation ratio ~137:1
    (strong evidence the single-session design gets real prompt-cache
    reuse). See
    `../autocatalysis-runs/run-2026-08-22_231048-tier2-riverbend-conservation-trust/REPORT.md`.
  - `marrow-and-vine-bistro.json` (bistro, `customer_info: null` — the
    "no business identity given" path not yet tested at T2) targets
    `Runtime Error Debugger` (two independent dynamic detail-page routes,
    `/journal/[slug]` and `/events/[slug]`, generated from
    Frontend-Developer-invented content, with an explicit 404-not-crash
    requirement) and `Visual Validation` (a masonry gallery with a
    keyboard-dismissible lightbox, category tabs, and a sticky nav that
    must collapse correctly on mobile). **Passed live 2026-08-23** — first
    attempt died mid-`frontend-developer` to a Claude account session-limit
    429 (not a bug in anything built this session); clean retry after the
    limit reset completed all applicable steps, zero escalations. Project
    Manager **correctly skipped both `UX Designer` and `Integration
    Developer`** this time — the first live confirmation of the "correctly
    skip" half of the step-selection logic. `Performance Testing` and
    `Accessibility Testing` each caught one genuine, independent defect
    (plain `<img>` tags with no `next/image` causing a 0.4629 CLS spike on
    the Gallery page; a systemic `muted`-token WCAG AA contrast failure) —
    both fixed and re-verified autonomously. Deployed to
    `workspace-wine-omega-70.vercel.app`. See
    `../autocatalysis-runs/run-2026-08-23_025853-tier2-marrow-and-vine-bistro-SUCCESS/REPORT.md`.
- **`container-tests/run-single-agent.sh`** — Reusable Phase A test runner:
  `./container-tests/run-single-agent.sh infrastructure/environment-validator`
  runs one agent standalone against the live MCP server via `claude-run`,
  with the correct scoped `--allowedTools`.
- **`container-tests/lib/common.sh`, `watch-run.sh`, `lib/format-log-line.mjs`**
  — added 2026-08-22 during T2 debugging. `common.sh` (`ensure_mcp_deps`,
  `run_claude`, `ALLOWED_TOOLS`) is now sourced by both `run-full-workflow.sh`
  and `run-single-agent.sh`, deduping what used to be duplicated verbatim
  across them. `watch-run.sh` tails `workspace/.session-log.jsonl` (through
  `format-log-line.mjs`, since `jq` isn't assumed present) for live progress.
- **`container/workflows/BASE-WORKFLOW.md`** — added 2026-08-22, parallel to
  `BASE-AGENT.md`: holds the coordinator-role framing plus baseline
  Prerequisites, Error Handling, and a Workflow Completion template.
  (Superseded 2026-08-30 — see "Workflow Planner generalized" below.)
- **All 6 T3 agents, added 2026-08-23 as the new standing build-ahead
  methodology** — built and wired into `website-workflow.md` before any T3
  spec ran. **Not yet validated live** (as of 2026-08-23).
  - **`container/agents/design/architecture-designer.md`** — candidate,
    after Deployment Planner, before Data Model Designer. Plans route
    groups, the public/admin split, and how the auth boundary is enforced
    when the spec has a login-gated admin section plus at least one CRUD
    resource.
  - **`container/agents/design/data-model-designer.md`** — candidate, after
    Architecture Designer, before Visual Designer. Designs the Prisma
    schema/relationships for every persistent, admin-managed resource.
  - **`container/agents/develop/backend-developer.md`** — candidate, after
    Test Writer, before Functional Testing. Applies the DB migration,
    implements login/session issuance, and builds CRUD API routes.
  - **`container/agents/validation/functional-testing.md`** — candidate,
    same trigger as Backend Developer, runs immediately after it. Reruns
    its test suite independently and directly probes every CRUD route
    before Frontend Developer builds UI on top of the API.
  - **`container/agents/debug/logic-debugger.md`** — reactive, not a
    workflow step. Classifies a reported behavior as a genuine logic bug vs.
    a requirement misunderstanding, proven via reproduction either way.
  - **`container/agents/validation/security-audit.md`** — core (always
    runs), after Accessibility Testing, before Deployment Executor.
    Baseline checks for every project, real depth (parameterized-query-only
    enforcement, session cookie security, an independently-verified
    rejection of an unauthenticated admin request) only when the project
    actually has a database or auth.
- **`container/agents/infrastructure/deployment-planner.md`** — extended
  2026-08-23 to also decide database and auth strategy per-project (default:
  `DATABASE_URL`-via-Postgres, Auth.js Credentials provider).
- **`container/workflows/website-workflow.md`** — extended 2026-08-23 from
  13 steps to 18 (11 core, 7 candidate) to wire in all 6 new T3 agents.
  Broadened framing: one workflow file handles every complexity level this
  project type covers, extended in place instead of forking a per-tier file.
- **`specs/tier-3-portfolio-with-admin/`** — 3 spec variants added
  2026-08-23, all at once (a deliberate departure from T1/T2's "prove the
  pipeline with 1 first" discipline).
  - `aldercrest-design-studio.json` — single CRUD resource (Project), no
    relationships. **Passed live 2026-08-23** on the *second* attempt (first
    hung inside Backend Developer — see "Resolved this session (2026-08-23)"
    below). All 18 applicable steps complete, zero escalations, first live
    validation anywhere for `Architecture Designer`, `Data Model Designer`,
    `Backend Developer`, `Functional Testing`, and `Security Audit` — all
    five passed. Real defects caught and fixed autonomously: a WCAG AA
    contrast failure (2 rounds), a schema mismatch against pre-existing live
    database state, and a bug where Next.js's `.env` loader silently mangled
    a bcrypt hash's `$` characters. Deployed to
    `workspace-wine-omega-70.vercel.app`. See
    `../autocatalysis-runs/run-2026-08-23_133726-tier3-aldercrest-design-studio-SUCCESS/REPORT.md`.
  - `marlowe-finch-law-partners.json` — a real foreign-key relationship
    (Case Study belongs to Practice Area) plus a third, unrelated resource
    (Attorney) with a rich-text bio field that must be sanitized before
    rendering.
  - `salt-and-ember-supper-club.json` — two independent resources (Menu
    Item, Event) with no relationship, compound visibility logic, and an
    explicit, stricter acceptance criterion requiring every admin-mutating
    API route to be independently verified against an unauthenticated
    request.
- **`container/agents/validation/BASE-VALIDATION.md`** — added 2026-08-23,
  drafted live during the aldercrest T3 run: parallel to `BASE-AGENT.md` and
  `BASE-WORKFLOW.md`, this is what's specifically shared within the
  Validation category. Consolidates 3 patterns confirmed genuinely
  duplicated across the validation agent files: "standard gate, not
  organic/optional" + depth-scales-with-complexity self-scoping, "distinguish
  a genuine finding from a measurement/tooling failure," and "you are a
  gate, not a fixer." **Explicitly not yet done at the time**: a parallel
  `BASE-DEVELOP.md`, and the test-data-hygiene-against-shared-persistent-state
  lesson from this same run — spans Develop and Validation both, didn't fit
  a category file cleanly.

---

## Resolved this session (2026-08-21)

- **Claude Code CLI invocation and auth.** `--bare` mode strictly requires
  `ANTHROPIC_API_KEY` and never reads OAuth/keychain auth (confirmed via
  `claude --help`) — a plain `claude --bg --bare` invocation would have
  silently forced metered API billing. For personal testing without buying
  API credits, `container/bin/claude-run.sh` (baked into the image as
  `/usr/local/bin/claude-run`) reads a single `CLAUDE_AUTH_TOKEN` from
  `.env`, routes it to `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` by
  prefix (`sk-ant-oat*` = OAuth/subscription, else = API key), and execs
  `claude` without `--bare`. Verified end-to-end inside the built image.
- `environment-validator.md` updated to check for either
  `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` rather than hard-requiring
  the former, to match.

---

## Resolved this session (2026-08-22)

- **`apt-get` could hang forever inside the container — fixed at the root
  cause.** Found during chained agent testing (see
  `container-tests/TEST-LOG.md`, Step 4): a workspace-local
  `npx playwright install --with-deps chromium` triggered `apt-get install`
  of service-affecting libraries, and Ubuntu 22.04's `needrestart` package
  prompted interactively with no tty to answer it — `DEBIAN_FRONTEND=noninteractive`
  doesn't reliably survive the `su root -c "..."` escalation used here (no
  `sudo` in this image). Result: an indefinite hang with zero automatic
  recovery. Fixed by adding `/etc/needrestart/conf.d/no-prompt.conf`
  (`$nrconf{restart} = 'a'`) plus `NEEDRESTART_MODE=a`/`NEEDRESTART_SUSPEND=1`
  to the `Dockerfile` — verified with a full rebuild. `BASE-AGENT.md` also
  updated so agents never need `--with-deps` in the first place.
- **Deliberately not fixed:** `execute_command` still has no timeout, so
  any *other* cause of a hung command would still block indefinitely. This
  was a conscious call — fix root causes as they're actually found rather
  than build generic defensive infrastructure pre-emptively.
- **Removed fixed retry counts ("3 attempts") from the escalation ladder.**
  Found via chained testing: a numeric threshold encourages mechanically
  repeating the same fix rather than reasoning about whether there's
  anything meaningfully different left to try. `BASE-AGENT.md`'s escalation
  ladder, `frontend-developer.md`, `project-manager.md`'s stuck detection,
  and `website-workflow.md`'s decision points all updated to a qualitative
  trigger ("out of meaningfully different things to try") instead.
- **Added `test-failure-debugger`** — the first debugging agent. First real
  run: correctly diagnosed and fixed the `contact-form.spec.ts` bug via a
  proper isolated-repro proof.
- **Fixed a second real infra bug: Chromium invisible to the `dev` user.**
  The build-time global Playwright install runs as `root`, caching browsers
  under `/root/.cache/ms-playwright` — invisible to `dev`. Fixed by setting
  `PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers` before the install
  step plus `chmod -R a+rX` after. Verified: 36 passed (1.2m), zero install
  step needed.
- **First live agent run: `environment-validator`, via `container-tests/run-single-agent.sh`.**
  Passes cleanly end to end. Two real findings along the way:
  - **Auth env vars aren't visible to `execute_command`.** Claude Code
    deliberately doesn't pass its own auth through to spawned MCP servers —
    `environment-validator.md` Step 3 rewritten to drop that check entirely.
  - **`git init` needs `safe.directory` + a committer identity.** The
    bind-mounted `/workspace` has a different owning UID than the `dev`
    user. `Dockerfile` now runs `git config --global --add safe.directory
    /workspace` plus a default `user.name`/`user.email` at build time.
- **Standard pattern for running an agent against the live MCP server:**
  use `--allowedTools` scoped to the exact `mcp__project-state__*` tool
  names, not `--permission-mode bypassPermissions`. The broad bypass gets
  blocked by Claude Code's own safety classifier when invoked from within a
  session; the scoped allowlist doesn't, and enforces `BASE-AGENT.md`'s rule
  that agents only use MCP tools.
- **Root-caused 4 consecutive `run-full-workflow.sh` failures on the first
  T2 attempt: `container/mcp/node_modules` doesn't exist in a fresh git
  worktree.** `container/mcp/` is bind-mounted from the host, not baked into
  the image, and its `node_modules` is gitignored — a worktree only carries
  git-tracked files. Fixed two ways: `npm install --prefix container/mcp`
  run once to unblock this worktree, and (the durable fix) both launcher
  scripts now auto-install it via a shared `ensure_mcp_deps` check before
  any container starts.
- **Refactored `container-tests/run-*.sh` to dedupe shared setup, and added
  `container/workflows/BASE-WORKFLOW.md`.** `ALLOWED_TOOLS`, the
  `node_modules` pre-flight check, and the `docker compose run ... claude-run`
  invocation shape were duplicated verbatim across both launcher scripts;
  extracted into `container-tests/lib/common.sh` (`ensure_mcp_deps`,
  `run_claude`), which both scripts now source.
- **Fixed a real (second occurrence of the same class of) secret-leak bug
  in `environment-validator.md`.** Step 3 never specified an exact command
  for checking optional env vars, so the agent improvised one each time —
  twice now producing a command that echoed actual token values into tool
  output/logs. Fixed by specifying the exact safe command directly in the
  agent's instructions.
- **No run has ever captured real token/cost data — fixed.** `run_claude()`
  called `claude-run -p` with default text output and never redirected or
  captured it. `run_claude()` now adds `--output-format json` and tees it to
  `/workspace/.claude-usage.json`. **Validated 2026-08-22**: the
  `riverbend-conservation-trust` run's `.claude-usage.json` showed a ~137:1
  cache-read:cache-creation ratio — strong real evidence the single-session
  design is in fact getting the cache reuse it was assumed to get, a point
  against restructuring toward per-step model tiering without a much
  stronger reason.
- **Stray `next-server` process caused two false test failures in the
  `riverbend-conservation-trust` run, fixed at the root.** Frontend
  Developer manually started the built app outside Playwright's own
  `webServer`-managed lifecycle, then tried to stop it via `pkill -f "next
  start"` — which doesn't match, since `next start`'s process renames
  itself to `next-server` once actually running. Took three review passes
  to get right: first-pass `pkill` pattern fix was still fragile
  (name-based matching); second-pass `$!` PID capture was broken because
  `execute_command` runs every call in its own fresh subshell, so no shell
  state survives between calls. Final fix: `BASE-AGENT.md` now specifies
  writing the PID to a **file** in the same call that starts the server and
  reading it back in the later call that stops it — the only thing that
  actually survives across calls.

---

## Resolved this session (2026-08-23)

- **Backend Developer hung for 20+ minutes on the first live T3 run
  (`aldercrest-design-studio`), froze the whole session with zero recovery
  possible, and the transcript is permanently unrecoverable — root cause
  found, three fixes made.** Reconstructed entirely from file timestamps: it
  correctly wrote everything (schema, auth config, API routes, migration
  applied to the live Neon database) then ran `npm exec next start -p 3000`
  to manually verify a real login — per its own instructions — and that's
  the last thing that ever happened. `next start` never exits on its own; a
  single `execute_command` call invoking it without backgrounding never
  returns, and `execute_command` had no timeout, so the entire session
  froze with no way to notice, report, or recover. Whether it skipped
  backgrounding entirely or hung on a *later* untimed call is unknown and
  now unknowable — this was explicitly anticipated in the 2026-08-22
  "apt-get could hang forever" entry above ("revisit if this class of
  problem recurs with a different underlying cause") — it just did, in a
  completely different agent. Three structural fixes:
  1. **`container-tests/lib/common.sh`**: `run_claude()` switched from
     `--output-format json` to `--output-format stream-json --verbose` —
     writes one JSON object per line as events actually happen instead of
     buffering the whole session into one object printed only at clean
     completion.
  2. **`container/mcp/project-state-server.js`**: `execute_command` now has
     a 10-minute backstop timeout (`COMMAND_TIMEOUT_MS`, override via env
     var).
  3. **`container/agents/BASE-AGENT.md`**: new "Avoiding Unrecoverable
     Hangs" section stating the general principle — a hung command is worse
     than any handled failure because it breaks the Error Handling
     Framework itself.
- **The aldercrest T3 run deployed twice — root cause found, fixed by
  splitting Deployment Executor into two agents.** `vercel ls` showed two
  "Production/Ready" deployments exactly ~1 minute apart, both inside a
  single Deployment Executor step. Root cause:
  `deployment-executor.md`'s own Step 3 curled the raw URL `vercel deploy`
  returned and treated any non-200 as a failure, retrying once — but
  Vercel's deployment-protection setting can legitimately redirect (302) the
  *raw per-deployment* URL even on a fully successful production deploy, a
  distinction already learned and written up in the aperture T2 REPORT.md
  but never fed back into the agent's own instructions. Fix, per an
  explicit user call — verification is now a separate agent with multiple
  independent methods, not one probe:
  - **`deployment-executor.md`** trimmed to execution only — no longer
    curls or retries based on what a curl returns.
  - **`deployment-validator.md`** — new, the actual last step. Uses three
    genuinely different signals: Vercel's own `readyState`, an HTTP check
    against the *discovered* alias domain (never the raw URL), and a
    content-level check of at least one real page.
  - **`website-workflow.md`** extended from 18 steps to 19 to add
    `Deployment Validator` as the final step.
  **Validated live 2026-08-23** via a targeted retest (restored the
  archived successful `aldercrest-design-studio` build and ran
  `deployment-executor` then `deployment-validator` standalone): exactly one
  new production deployment, all three validation methods confirmed
  correct.

---

## 2026-08-22: tier (T1–T5) assignment revisions

An earlier pass tagged 28 of 39 agents T1, which crammed almost everything
into the simplest tier with no real chance most of them would ever actually
trigger there. Revised: all 9 Dev Advisors moved to T5 (advisor consultation
is judgment-based, not tier-gated — nothing is lost by batching them since
T5 accumulates everything from T1–T4). Revised again the same day:
`Process Manager` moved T2 → T5 — unlike the other 5 T2 candidates, it has
no spec-level trigger at all (it's about the build *process*, not site
content).

**A deliberate exception to "build against encountered need," 2026-08-22:**
the remaining 5 T2 candidates (`UX Designer`, `Integration Developer`,
`Runtime Error Debugger`, `Visual Validation`, `Accessibility Testing`) were
all built *before* either new T2 spec variant was run — a conscious,
explicit decision to deviate from the discipline used for every other agent
(including `Image Curator`, built off real T1 evidence but still validated
live before being trusted), made after flagging the tradeoff: without
wiring, the new specs' deliberately-engineered acceptance criteria would
almost certainly have been absorbed entirely by Frontend Developer's
existing general-purpose scope, meaning the 5 agents could sit unbuilt
indefinitely with no workflow path that could ever reach them.

## T3, 2026-08-23: the build-ahead exception became the standing methodology

User's explicit reasoning: "we won't really be able to tell whether we
would have used them unless they are available to be picked up" — now that
Project Manager's step-selection logic exists, an unused candidate agent
costs nothing (skipped, logged, moves on), while an agent that's never
built at all can never be selected either. So the strategy going forward:
build the planned roster for a tier up front, wire it in, and let real runs
tell you whether the planning judgment was right. All 6 T3 agents were
built this way, before any T3 spec ran.

Two other T3 planning decisions, both explicit user calls: database/auth
strategy is a per-project judgment call owned by `deployment-planner.md`,
defaulting to `DATABASE_URL`-via-Postgres and Auth.js with the Credentials
provider — chosen specifically so Security Audit verifies the *usage* of a
well-audited library rather than a hand-rolled session mechanism. One
workflow file handles every project-type complexity level, not a fork per
tier.

## T3 fully validated live: marlowe-finch-law-partners and salt-and-ember-supper-club both passed (2026-08-24)

**Recovered from staleness 2026-08-31**: the original `IMPLEMENTATION-STATUS.md`
never recorded either run happening — it still said "not yet run" as of its
last edit, even though both completed the same day these T3 agents were
built. Reconstructed here from each run's own `REPORT.md`
(`../autocatalysis-runs/run-2026-08-24_002957-marlowe-finch-law-partners-t3-complete/`
and `run-2026-08-24_113807-salt-and-ember-supper-club-t3-complete/`), not
from memory.

**`marlowe-finch-law-partners`** — first live full run since the per-project
Vercel/Neon isolation work and the deployment-executor/deployment-validator
split landed, both confirmed working end to end on a real unattended run
(not just targeted single-agent probes). Full pass, all 19 steps, one
`agentFailed` (a real accessibility defect — skipped heading level on 2
pages, fixed and reverified), zero escalations. Deployed and independently
re-verified: a scratch probe logged in as the real admin against the live
site and confirmed a genuine server-side session, not just a locally-passing
test. Real findings, several with lasting consequences for the codebase:
- **Backend Developer discovered `NEXTAUTH_SECRET` was never set —
  reactively, via a failing Functional Testing gate.** This is the actual
  incident that motivated `backend-developer.md`'s standing fix (generate
  and `set_env_var` it proactively in Step 3) — this run is the "before"
  case.
- **Two test-mechanics bugs, both diagnosed and fixed by
  `test-failure-debugger`**: a `getByText` assertion against an
  inline-edit `<input>` (structurally can't match input *values*, fixed
  with `toHaveValue()`), and a strict-mode violation from duplicate
  `getByText('Jordan Blake')` matches after a second suite run — root
  cause, fixture-creating tests with fixed names and no cleanup, run
  multiple times against the database that becomes production. **This is
  the direct origin of `BASE-AGENT.md`'s test-data-hygiene convention and
  `test-writer.md`'s afterEach teardown instruction**, written after the
  user found the consequence live (see below).
- **Security Audit caught a genuinely new `NEXTAUTH_URL` production-domain
  gap and called Backend Developer as a reactive sub-task
  (`called_by_execution_id`) — the first live exercise of that mechanism
  in this project's history.** Backend Developer implemented a
  `VERCEL_PROJECT_PRODUCTION_URL`-derivation fallback in code, which is
  what `backend-developer.md` now does proactively (confirmed automatic,
  no reactive fix needed, on salt-and-ember below).
- **Found live by the user, not by any validation gate**: 4 duplicate
  "Jordan Blake" attorneys and 3 duplicate practice areas on the public
  deployed site, plus 5 hidden duplicate draft case studies — the direct
  consequence of the test-data-hygiene bug above. Per explicit user
  decision, left in place as a preserved real-world example rather than
  cleaned up; the fix that prevents recurrence was what got prioritized.

**`salt-and-ember-supper-club`** — hit the real 5-hour rate limit mid-run
(after Image Curator, before Test Writer); `run_full_workflow_resumable`'s
auto-resume loop didn't survive its own ~10-hour wait (see `BACKLOG.md`),
recovered via a manual `--resume`. Once resumed, full pass, all 19 steps,
one `agentFailed` (two real accessibility defects, both fixed and
reverified), zero escalations. $12.67 total cost (cumulative across the
resume), ~142:1 cache-read ratio, 267 turns. Deployed and independently
re-verified against the live production URL. First full run to confirm,
live, three fixes built the same day as marlowe-finch: the `agent_slug`-
required logging change (no `execution_id: null` attribution gaps
anywhere in this run's log), the container-stdout swap (Docker Desktop
showed the curated log tail, not the raw stream-json firehose), and the
test-data-hygiene convention (Test Writer proactively wrote its own
cleanup convention, unprompted, and genuinely left no leftover fixture
rows — unlike marlowe-finch). Other findings:
- **Backend Developer built the `NEXTAUTH_URL` fix in from the start —
  no reactive correction needed**, confirming marlowe-finch's fix actually
  generalized.
- **Functional Testing correctly distinguished a measurement failure from
  a genuine defect**: its own rerun errored on all 5 tests, root-caused to
  port contention from an orphaned `next-server` process left by an
  earlier session (the exact `npm run dev &`-captures-the-wrong-PID gotcha
  `BASE-AGENT.md`'s Conventions section documents) — not a backend defect,
  killed the orphan, reran clean 5/5.
- **Frontend Developer found and fixed two real, unrelated bugs during its
  own build/test loop**, both only reproducible against a real
  `next build && next start`: 6 DB-backed pages being statically
  prerendered (Next.js saw no dynamic API usage at build time — fixed with
  `export const dynamic = 'force-dynamic'`), and a post-login redirect
  hitting a stale unauthenticated prefetch in Next's client Router Cache
  (fixed with a hard `window.location.href` navigation).
- **E2E Testing's double-submit-protection check fired and passed for the
  first time live** — verified via `dispatchEvent`-based rapid
  double-clicks on two real mutating forms, no leftover test data
  afterward.
- **Accessibility Testing found two genuine WCAG AA contrast failures**
  (an event-date label at 2.41:1, every form/card border at 1.41:1, both
  needing higher ratios) — routed back, fixed, reverified clean.
- **Deployment Executor's env-var-push step correctly generalized beyond
  the two variables it was written against** — pushed 4 variables
  (`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `DATABASE_URL`,
  `NEXTAUTH_SECRET`) via the generic "discover every `set_env_var` name
  from the session log" mechanism, not a hardcoded list.

## 2026-08-24: all 17 remaining T4/T5 agents built

3 Management + 14 (9 Dev Advisors, Dependency Resolver, OS Troubleshooter,
Process Manager, Reporting, Requirements Tracer), same up-front methodology
used for T3's 6 agents — built before any T4/T5 spec exists or
`website-workflow.md` is wired to call them. `container/agents/advisors/`
is a new directory.

## 2026-08-24 (later the same day): wired into the workflow

Settled the open design question: T4 (Simple SaaS App) and T5
(Community/Forum) don't need a structurally different workflow file —
`website-workflow.md`'s own stated philosophy already covers them, since a
SaaS dashboard and a forum are still login-gated CRUD resources, the same
shape T3's admin section already exercises, just owned by end users instead
of an admin. Concretely:
- `website-workflow.md` became a **21-step** sequence (14 core, 7
  candidate, up from 19/12/7): `Requirements Tracer` inserted as step 18,
  `Reporting` inserted as step 21.
- Architecture Designer/Data Model Designer/Backend Developer/Functional
  Testing's purpose and trigger-condition text broadened from "admin
  section" to "any login-gated section, admin-only or user-owned."
- `BASE-WORKFLOW.md`'s Base Agents section documented `Session Logger`/
  `Workflow Coordinator`/`Stuck Detector` for real (was a placeholder).
- `BASE-AGENT.md`'s Decision-Making Framework gained a "Consult an
  infrastructure helper" bullet for `Dependency Resolver`/
  `OS Troubleshooter`/`Process Manager`.

## 2026-08-25: real per-agent cost/time reporting, built and verified against three actual past runs

The user asked Reporting to produce a table of agent/cost/time-taken plus
run totals — this turned out to need real engineering, not something
Reporting could plausibly re-derive correctly in-context each run (see
`container/bin/compute-agent-report.js`'s header comment for the full
method). Two non-obvious findings from building this against real data:
- **The Anthropic pricing ratios are exact, not approximate.** Derived
  `claude-sonnet-5`'s cache-write-1h (2x base input) and cache-read (0.1x
  base input) multipliers directly from real `total_cost_usd`, reconciling
  to the fraction of a cent.
- **Per-turn `output_tokens` in `--output-format stream-json` is not
  reliable** — every `assistant` line had `stop_reason: null`, and the max
  `output_tokens` on any one line was 33 against a real total of 161,692.
  Fixed by trusting only `input_tokens`/`cache_read`/`cache_write` per turn
  and allocating the run's one authoritative `output_tokens` total
  proportionally by each row's share of turns.
- **Known, documented, NOT fixed**: on a resumed session, the computed
  total came out ~9% *over* the authoritative total — `message.id`-based
  dedup isn't enough to prevent some kind of over-counting across the
  resume boundary. The script's `reconciliation` field exists specifically
  to catch this.

## 2026-08-25: validated live — T4 fully complete, first real end-to-end run of the whole 21-step workflow

`specs/tier-4-simple-saas-app/basecairn.json` ran via `run-full-workflow.sh`,
deployed, and was independently verified live in production. Full account:
`../autocatalysis-runs/run-2026-08-25_111227-tier4-basecairn-SUCCESS/REPORT.md`.
All 14 acceptance criteria traced and met. Six real bugs found and fixed
live (a NextAuth redirect-chain gap, a mobile nav overlap, two WCAG
contrast failures, a `typescript@^7.0.2` version-resolution crash, and —
caught only by Requirements Tracer's first-ever live run — `/spec-input`'s
unwrapped `<pre>` overflowing to 4887px at every breakpoint, plus the same
underlying flex-wrap defect class in three other components once
Requirements Tracer went looking).

**A real gap this run surfaced and worked around, not yet fixed
structurally**: the `.env` used for this run had no
`NEON_API_KEY`/`NEON_PROJECT_ID` — those credentials existed for the Aug 24
T3 runs but never made it back into the main checkout's `.env`, almost
certainly because they were added to a since-cleaned-up worktree's own copy
instead. `.env` is gitignored and per-checkout by design, so this recurs for
every fresh worktree unless something durable changes. The run itself
recovered cleanly: Backend Developer built and fully validated against a
local `embedded-postgres` instance rather than blocking, and once the user
added the credentials mid-run, the session resumed via `claude --resume`.

## Workflow Planner added (2026-08-28)

New `management` base agent (`container/agents/management/workflow-planner.md`),
declared in `BASE-WORKFLOW.md`'s Base Agents section alongside Project
Manager. Formalized a mechanism that already existed informally — Project
Manager judging each of `website-workflow.md`'s 7 candidate steps against
the spec, one at a time, as it reached each one (visible live on the T5
grainline run this same session: `"Skipping Integration Developer: no
acceptance criterion names a specific third-party service"`, logged
mid-sequence rather than up front) — into a single explicit pass: invoked
once by Project Manager right after it reads the workflow file and before
step 1 begins, it judges every candidate at once and records the full
include/exclude plan (with reasons) via `agentCompleted`.

Motivated by a broader discussion about generalizing past one
hand-authored workflow file per project type toward composing a sequence
from the full agent roster — needed for genuinely different project types
(mobile/desktop apps) and cross-cutting traits like a brownfield project
that the current one-file-per-type model doesn't represent well. This was
deliberately scoped narrower than that at the time: it still only selected
among `website-workflow.md`'s fixed 21 steps, not the full roster (see
"Workflow Planner generalized," 2026-08-30, below, for the resolution).
Chose to keep this in-session (no separate planner container/process)
rather than a standalone orchestrator, since `BASE-WORKFLOW.md` already
stated the design principle this would otherwise violate ("there is no
separate orchestrator process, you *are* the coordinator") and a process
split would cold-start context that the current single-session design gets
reused for free (~99.5% cache-read ratio, measured across 4+ runs).
Recording the plan via `agentCompleted` rather than a workspace file was
likewise deliberate: it's the same mechanism `deployment-planner` already
uses for its own decisions, and `mcp-server-spec.md`'s already-designed
`MCP_MODE=local`/`external` "Dual Mode Support" is meant to carry exactly
this kind of MCP-recorded state into Phase 2's database with no
container-side change.

Not yet exercised live at the time — the in-flight T5 grainline run (this
same session) started before this agent existed, so it used the old inline
per-step judgment end to end.

## `BASE-AGENT.md`'s Error Handling Framework tightened (2026-08-28), real incident behind it

On the T5 grainline run, Frontend Developer spent over 2 hours and 6 rounds
solo-debugging `nested-comments.spec.ts` before finally calling
`test-failure-debugger` — found and fixed 2 real bugs along the way (a
React crash from an API returning `comment.author` as an object instead of
a string; an onReply/onCreateTopLevel anti-pattern refetching via GET
instead of using its own POST's response), plus a genuine empirical finding
(this Neon branch has a measured several-second cross-connection
write-visibility window) — but never escalated, because the old rule ("no
fixed attempt count, run out of distinct ideas") never actually ran out:
each round was a genuinely different hypothesis, so by the letter of the
rule it was allowed to keep going indefinitely.

Manually killed and resumed with a prompt asking Frontend Developer to
explain, before continuing, why it hadn't escalated yet. It gave an honest,
specific accounting (logged via `eventLogged`, `event_type: self_critique`)
of exactly which rounds were distinct vs. which had stopped being —
including catching its own wrong hypothesis mid-stream (a proposed
`depth * 24` indentation fix would have made spacing compound
quadratically instead of linearly) — then correctly called `agentFailed`
and handed off to `test-failure-debugger` on its own, unprompted beyond the
one question.

Rule changed as a direct result: Step 2 of the Error Handling Framework
became a hard cap of one fix-and-retest attempt per observed failure, plus
an independent 30-minute backstop read from `getProjectState()`'s
`agentStarted` timestamp. The debugger gets the same budget one level up
before `requestEscalation`. The 30-minute figure is an explicit guess, not
derived from real data.

## Patchbay Collective (T5) ran live-validated (2026-08-30) — Workflow Planner's first real exercise

`specs/tier-5-community-forum/patchbay-collective.json` ran the full
21-step sequence end to end, deployed, independently verified live: 36 E2E
+ 5 backend tests passing, all 6 validation gates green
(E2E/Visual/Performance/Accessibility/Security/Requirements Tracer, 11/11
acceptance criteria), no rate-limit interruption, no escalation. Workflow
Planner correctly included architecture-designer/data-model-designer/
ux-designer/backend-developer/functional-testing and excluded
image-curator/integration-developer, exactly matching what Project
Manager's old inline piecemeal judgment would have decided — confirms the
consolidation-into-one-upfront-pass change didn't alter the actual
decisions, only when/where they're made. 3 real bugs found and fixed via
the normal validation gates (a stale-closure double-submit race across
every mutating form, a Nav session-loading CLS regression dragging
Lighthouse Performance to 86, 3 pages missing `<main>`/`<h1>` landmarks) —
each routed back to Frontend Developer and independently re-verified by the
gate that caught it. Archived:
`../autocatalysis-runs/run-2026-08-30_181330-tier5-patchbay-collective/REPORT.md`.

## Workflow Planner generalized to compose from the full agent roster (2026-08-30) — resolves "Per-project-generated workflows" at the scope actually built

Following patchbay-collective's clean run, moved from "filter the 7
candidate steps within one fixed pre-ordered `website-workflow.md`" to
"judge every one of the 21 build/validate/deploy agents against the spec
and compose the ordered plan directly." Concretely:
`container/workflows/BASE-WORKFLOW.md` and `website-workflow.md` are gone,
replaced by a single `container/workflows/WORKFLOW.md` holding an **Agent
Roster** (terse purpose + phase + ordering-dependency entries for all 21
agents, grouped into the same three phases the old file used) instead of a
per-project-type numbered sequence. `workflow-planner.md` now judges the
whole roster (not just 7 candidates) and reports
`{ phases: [...], excluded: [...] }` instead of a flat `{ steps, excluded }`.
`project-manager.md` reads `WORKFLOW.md` (one file, no per-type selection)
instead of `/workflows/{workflow-name}.md`. `deployment-planner.md`'s 2
`project_type: website` literal checks reworded to condition on "spec
describes a browser-facing app" instead — nothing in the spec schema itself
changed, since `project_type` was never validated as an enum anywhere to
begin with.

`website-workflow.md`'s "Decision Points" section (routing like "auth
bypass → back to Backend or Frontend Developer depending on finding type")
was dropped as redundant — confirmed by direct diff that
`security-audit.md`'s own "Next Agent" section already states this
verbatim, and by the fact all 42 agent files already carry their own
Purpose + trigger condition independently of the old workflow file (no
agent's own invocation logic was orphaned by deleting it). One real gap
*was* found during that check: `e2e-testing.md`'s own routing was missing
the `runtime-error-debugger` branch and had a stale "on success →
performance-testing" pointer (skipping Visual Validation) that only
existed correctly in the now-deleted Decision Points section — fixed in
`e2e-testing.md` itself before deleting anything, so no information was
actually lost.

**Explicitly not yet validated**: no project type other than "website" has
ever been run against this system. The phase-bucket ordering and
relative-dependency hints in `WORKFLOW.md`'s Agent Roster are real
technical constraints for a browser-facing app but are unverified for
anything structurally different (mobile/desktop, brownfield). Also
unverified: whether judging all 21 agents instead of 7 candidates
materially changes Workflow Planner's own turn/cost footprint at scale.

## Incremental-commit discipline wasn't happening — every dev-agent step was one giant commit (2026-08-31)

Noticed live during the `dice-and-ledger` T5 run: `backend-developer`'s
entire step (Next.js scaffold, Prisma migration, NextAuth auth + middleware
boundary, and all 8 CRUD routes across 4 resources) landed as a single
commit. Checked whether this was specific to this run by pulling the git
history out of every archived run with a backend/frontend-developer step
(`grainline`, `patchbay-collective`, `basecairn`, `marlowe-finch`,
`salt-and-ember`, `aldercrest`) — all 6 showed the identical pattern:
`backend-developer` and `frontend-developer` each produced essentially one
commit for their entire step (occasionally 2-4, still bundling multiple
routes/pages per commit, never the "one route/one component at a time"
`BASE-DEVELOP.md` already asked for). This predates every change made
2026-08-31 — `aldercrest` and `marlowe-finch` ran under the old inline
per-agent commit instructions (before `BASE-DEVELOP.md` existed), same
result.

Root cause: structural, not wording. Every dev-agent file had exactly one
numbered Process step that mentions `git_commit` (`backend-developer.md`
Step 6, `frontend-developer.md` Step 5), positioned after the entire
per-item build loop, titled "Commit and report." A numbered step read in
sequence reads as "do this once, here," regardless of the word
"incrementally" in that same step's body text — the structural position
wins over the adjacent prose. Fix: moved the `git_commit` call into each
per-item step itself (`backend-developer.md` Steps 2/3/4 — migration, auth,
each CRUD route; `frontend-developer.md` Steps 2/3 — scaffold, each
component), immediately after that piece is built and tested. The old
final step is now "Report" (not "Commit and report") and explicitly says
everything should already be committed by the time it runs.
`BASE-DEVELOP.md`'s shared discipline section now documents this finding
directly so a future develop-category agent isn't written with the same
trailing-commit-step shape. Not yet re-verified live — the next T5 run
(`switchback` or `terracotta-circle`) is the first real test of whether the
structural fix actually produces incremental commits, not just a better
worded instruction that fails the same way.

## Commit-on-development fix verified live on `terracotta-circle` (2026-09-01)

The commit-on-development fix below held on its first real test — the
fourth attempt is the one that worked. `backend-developer` produced **8**
commits (migration, auth, a schema fix, Thread CRUD, Thread tests+fix,
Comment CRUD, Comment tests, final suite pass) and `frontend-developer`
produced **8** (7 in the initial build — layout scaffold, auth pages,
Questions list, Question Detail, Search, Profile, Spec Verification — plus
1 accessibility fix), versus exactly 1 each in every prior run including
`switchback`. Every real bug the run hit along the way (a username-charset
issue, a test-harness cookie-extraction bug, two e2e race conditions, an
accessibility contrast failure) landed in its own scoped commit rather than
being silently absorbed into a batch. Not perfectly one-commit-per-atomic-
unit — some frontend commits still group a few closely related components
under one feature area — but categorically different from the single
giant commit every previous attempt (three different wordings) produced.

Run itself also passed clean: 18/18 planned agents, 34/34 e2e tests, 23/23
backend tests, all 12 acceptance criteria traced, deployed and validated.
This closes out T5 tier validation — all 5 written specs (`grainline`,
`patchbay-collective`, `dice-and-ledger`, `switchback`, `terracotta-circle`)
have now passed live, and with T1-T4 already fully validated, Phase 1 tier
validation is complete.

## Commit-on-development, not commit-on-verification — root cause found by directly interrogating the agent (2026-09-01)

Third iteration. The "Universal Work Cycle" fix below (2026-08-31) was
tested live on `switchback` and still failed identically — one giant
`backend-developer` commit for migration+auth+all 5 CRUD routes. Rather
than guess a fourth wording, restored `workspace/` to the exact commit
right before `backend-developer` ran in the archived `switchback` run,
reconnected to the same Neon branch via the API (never printing the
connection string), and re-ran `backend-developer` in isolation via
`run-single-agent.sh`'s harness (manually invoked, `DATABASE_URL` injected
through a docker-compose `-e` passthrough so the secret never appeared in
any tool output). Let it do its real work undisturbed, then resumed the
same CLI session (`claude --resume <session_id>`) afterward and asked it
directly why it hadn't committed incrementally.

Its answer, in full, is worth preserving: the migration got its own commit
because it happened to have a natural checkpoint (a direct DB query
confirming the seed landed) and the commit followed right after that
verification. Auth and the five CRUD routes never got an equivalent
moment — it wrote files back to back without stopping to verify any one in
isolation, then wrote *one* shared/batched test file covering all five
resources together instead of one per resource, so "this one route is done
and checked" never existed as a fact it could act on until the whole batch
passed at once. Critically: it confirmed it had read "The Universal Work
Cycle" — including the sentence naming `backend-developer.md` by name as a
repeat offender — immediately before doing the work the section warns
against, and still did it. Not an awareness gap. The section as written
tied the commit to "built *and verified*," and verification itself wasn't
happening per-unit, so the commit trigger never fired.

Fix: decoupled commit from verification everywhere. `BASE-AGENT.md`'s cycle
is now build → commit → verify (was build → verify → commit), with
verification failures producing their own separate fix-commit rather than
gating the original one. `backend-developer.md` Steps 2-4 and
`frontend-developer.md` Steps 2-3 each now say explicitly: commit
immediately after building one unit, *before* testing it — and
`backend-developer.md` Step 4 specifically calls out the mechanism found
live, requiring one test file per resource rather than one shared file
spanning several (a shared file is what erased the per-resource boundary
last time). This reintroduces inline commit language into the per-agent
files, reversing the "zero mentions anywhere" version from the entry
below — justified because the zero-mentions version is what was live-tested
and failed, and the interrogation showed *why*: the abstract rule needed a
concrete, correctly-ordered anchor at the point of use, same lesson as the
original trailing-step finding, just one layer deeper.

Not yet re-verified live — the next T5 run (`terracotta-circle`, the last
untested spec) is the real test of whether decoupling commit from
verification actually produces incremental commits where three prior
attempts (original wording, `BASE-DEVELOP.md` wording, fully-implicit
Universal Work Cycle) did not.

## Commit discipline rebuilt as a universal work-cycle, not a rule stated anywhere per-agent (2026-08-31)

Second iteration on the same day, superseding the entry directly below.
That first consolidation (moving the rule into `BASE-AGENT.md`'s
Conventions, keeping a bare `git_commit` cue inline in each
backend-developer/frontend-developer loop step) was itself replaced before
ever being tested live. Checked the actual git history first:
`backend-developer.md`'s *original* text, present since the file's
creation, already said "Commit incrementally as routes complete (not one
giant commit at the end)" — as explicit a warning as prose gets — and it
still failed identically across all 6 archived runs. The `BASE-DEVELOP.md`
consolidation restated the same rule differently; `dice-and-ledger`
(2026-08-31) ran under it and produced the identical one-giant-commit
result, live-confirmed the same day. Two different wordings, same
structural failure both times: a numbered step whose sole job is "commit,"
positioned last, gets treated as the commit point regardless of what its
own sentence says.

Rather than try a third wording, `BASE-AGENT.md` now has a new top-level
section, "The Universal Work Cycle," defining the generic shape every
agent's Process implicitly follows (start → determine work → do one unit
→ commit it → repeat → report) and stating directly that no agent's
Process should ever have a step whose sole content is "commit and
report" — commit is part of whichever step (or loop iteration) produced
something real, not a step of its own. `backend-developer.md` and
`frontend-developer.md` were stripped back to pure content in every Step —
zero mentions of `git_commit`/"commit" anywhere in either file's Process
section now; the generic cycle in `BASE-AGENT.md` is the only place commit
timing is described, for every agent, not just these two. `BASE-DEVELOP.md`
updated to point there instead of restating anything.

Not yet verified live — this is now the third wording tried for the same
underlying rule (after the original per-agent text and the `BASE-DEVELOP.md`
version, both of which failed), but the first one built on a genuinely
different structural premise rather than just better phrasing. The next T5
run (`switchback` or `terracotta-circle`) is the real test.

## Commit discipline consolidated into BASE-AGENT.md, not left as a Develop-only rule (2026-08-31)

Follow-up to the entry above. The commit-discipline paragraph just added to
`BASE-DEVELOP.md` was itself judged to be the wrong home for it — the
underlying rule ("commit each unit of work as it completes, never in a
trailing step") isn't actually Develop-specific, it's how every agent that
commits at all should behave, and having it live in one category's base
file invited a second, differently-worded copy to accumulate in another
category's base file later. Moved it to `BASE-AGENT.md`'s existing
"Commit style" Conventions bullet (previously a thin, unenforced one-liner
whose own example — `frontend-developer: build Hero, Features, CTA
components` — quietly modeled the same bundling this whole investigation
was about) and replaced it with the full rule plus the structural finding.
`BASE-DEVELOP.md` now just points there. `backend-developer.md` and
`frontend-developer.md` keep the mechanical `git_commit` call inline in
each per-item step (Steps 2/3/4 and 2/3 respectively) — that placement
isn't optional discipline text, it's the actual fix — but no longer repeat
the rationale, which now lives in one place.

## `git_commit` now logs to the session stream (2026-08-30)

It was the one state-changing MCP tool that never called `appendLog`
(compare `set_env_var`, which does) — every commit was invisible in
`.session-log.jsonl`'s tailed stream unless the calling agent separately
remembered to `eventLogged` it, which nothing required. Now takes
`agent_slug` (matching `set_env_var`'s existing pattern) and logs a
`git_commit` event with the message and short hash automatically.

## Backend-only ("no frontend") architecture support built (2026-09-02)

Follow-up to T5 tier validation closing out (all 3 remaining T5 specs
passed live, see the entries above/`AGENT-STATUS.md`). Before running the
first backend-only spec — a genuinely new project shape, every spec run so
far (T1-T5) has been a browser-facing website — 13 files were updated so
the roster can correctly build/validate/report on a spec with no
user-facing pages:

- `visual-designer.md`/`frontend-developer.md` gained a real trigger
  condition (previously unconditional "Almost always relevant"): skip when
  the spec describes no user-facing pages. `WORKFLOW.md`'s roster entries
  for both now point to "See its own file for trigger condition" instead of
  asserting relevance inline.
- `test-writer.md` no longer hardcodes Playwright — writes HTTP/API-level
  tests (`tests/api/`) for a backend-only spec instead of browser tests
  (`tests/e2e/`), and degrades gracefully when `visual-designer` didn't run
  (same pattern `frontend-developer` already used for `image-curator`).
- `e2e-testing.md`: Step 4 (console/runtime check) and Step 6 (double-submit
  protection) now have HTTP-native equivalents for backend-only (real
  requests watching for 5xx/uncaught exceptions; two concurrent raw HTTP
  requests at a mutating endpoint). Step 5 (responsive check) drops entirely
  for backend-only — no rendered layout exists to adapt the check to.
- `performance-testing.md`: Step 2 (Lighthouse Core Web Vitals) replaced
  with real endpoint p50/p95 latency measurement for backend-only, same
  spirit as the LCP < 2.5s bar. Step 3 (bundle size) drops entirely — no
  client bundle. Step 4 (image optimization) already self-skipped correctly
  with no images, unchanged.
- `visual-validation.md` and `accessibility-testing.md` now skip entirely
  for backend-only — pure visual/layout and Lighthouse-a11y audits with
  nothing backend-relevant to adapt.
- `security-audit.md` — confirmed to need **no change**: its real depth
  (Prisma injection checks, session cookie security, independently probing
  the auth boundary) is exactly backend-relevant already, and it already
  follows the established skip-don't-fail pattern for what doesn't apply.
- `BASE-VALIDATION.md`'s "You are a standard gate, not an organic consult"
  section rewritten — it previously said validation agents *"run every
  time... a mandatory step, not a discretionary one,"* which directly
  contradicted `workflow-planner.md`'s actual design (every roster agent,
  validation agents included, is judged the same way by Workflow Planner,
  with zero structural exemption). The real distinction preserved isn't
  "always runs regardless," it's *who decides*: Workflow Planner's upfront,
  auditable, one-time judgment (same as every other agent) versus an
  individual agent's in-the-moment discretionary call (how a Dev Advisor
  consult works).
- `WORKFLOW.md`'s "Workflow Completion" checklist no longer hardcodes a
  bullet naming 4 specific validation agents (Visual Validation, Performance
  Testing, Accessibility Testing, Security Audit) — replaced with a pointer
  to `project-manager.md`'s new Step 5 (below), since which validation
  agents actually ran is itself a per-spec Workflow Planner decision now.
- `project-manager.md` gained a new Step 5 ("Completion check"): before
  declaring the run done, read Workflow Planner's recorded plan plus each
  included agent's own Success Criteria, and confirm via
  `getProjectState()`'s `executions[]` that everything resolved. Deliberately
  a lightweight read-and-confirm over data that already exists, **not** a
  new `.project-state.json`-level `completion_check` tracking structure —
  that was designed in real detail across several iterations and
  deliberately shelved as solving an already-solved problem speculatively.
- `compute-agent-report.js` gained a `timeline` array: one row per
  *execution* (not collapsed by `agent_slug` the way `rows` is — an
  agent retried/consulted more than once now shows once per invocation),
  sorted chronologically. Reuses the per-execution cost/duration computation
  already done before folding into `rows`, adds no new attribution logic.
  `rows` is unchanged, it still answers a different question ("which agent
  cost the most overall").
- `reporting.md` now pulls `timeline` for a new per-invocation table (agent,
  duration, cost, what happened — the "what happened" pulled from matching
  `.session-log.jsonl` events: `git_commit` messages, `fix` entries,
  `agentFailed` reasons — replacing free-form narrative prose from memory).
- `reporting.md` Step 2 — **fixed a real, not hypothetical, bug**: it
  previously tried to `read_file` `.claude-usage.json` for "the last
  `result` line" to get turn count/cost/cache-read ratio, but that file has
  exactly one `result`-type line, written only when the whole `claude -p`
  process exits — and Reporting runs *inside* that same still-active
  process, so the line structurally cannot exist yet when Step 2 looked for
  it. Broken every time, not intermittently. Fixed by deleting the
  independent lookup and using `compute-agent-report.js`'s own `totals`
  object instead (it already falls back correctly:
  `authoritativeCost ?? computedTotalCost`), with the report noting the
  figure is "as of report generation."

Explicitly decided against (context if it resurfaces): a
`.project-state.json`-level `completion_check` structure (superseded by the
timeline-table approach above); `project_type` as a real dispatch mechanism
(confirmed via grep that nothing in `container/` reads it today — Workflow
Planner already judges everything from `requirements`/`acceptance_criteria`
text directly); a different framework/stack default for backend-only (stays
Next.js, API-routes-only, no pages — keeps Prisma/NextAuth skills working
unmodified).

Not yet run live — the backend-only spec itself hasn't been written or
executed yet. Neon branch quota was at 9/10 as of the last check before this
session's edits; check current usage before provisioning another branch
(manual cleanup only, see `BACKLOG.md`).

## First backend-only spec run live (Parcelline, T6, 2026-09-02): 22/22 acceptance criteria met, 3 real bugs found and fixed in-run

Spec: `specs/tier-6-backend-microservice/parcelline.json`, an e-commerce
order/tracking microservice built with the backend-only architecture from
the entry above. Genuinely new project shape, first non-website tier —
Workflow Planner correctly excluded every UI-only agent (visual-designer,
frontend-developer, architecture-designer — the last one because the
route surface was already fully specified by the spec's own
`data_contracts` block, leaving nothing structurally ambiguous for it to
decide) and ran the backend-only validation path built for it.

Hit the 5-hour session limit mid-run (`backend-developer`'s 66-minute
build step) — `run_full_workflow_resumable`'s own auto-resume never fired,
which led to actually root-causing that mystery for the first time (see
below). Manually resumed via a fix to the same mechanism, continued to
completion.

**3 real bugs found and fixed live, none reaching the user:**
1. Concurrency race on `POST /api/orders/{id}/cancel` and
   `POST /api/orders/{id}/tracking-events` — both read current status via
   a plain `findUnique` before a transaction instead of an atomic
   conditional update, so two genuinely concurrent requests could both
   pass the same stale check. Caught by `e2e-testing.md`'s new HTTP-native
   double-submit check (real concurrent raw requests, no browser) —
   direct validation that the backend-only e2e-testing design from the
   entry above actually catches what it was built to catch. Fixed with the
   same atomic-conditional-update pattern order creation already used
   correctly.
2. A data-integrity bug in `prisma/seed.js`: its variant-picker didn't
   track cumulative reservations across seed orders, so a low-stock
   variant could be driven negative by the seed script itself (not the
   production API, which was independently confirmed correct). Caught by
   `deployment-validator.md`'s content-level production check (a real GET
   against the deployed low-stock report), not a code review — direct
   validation that content-level deployment checks catch what pure status
   checks (`readyState: READY`) can't.
3. A Playwright test-fixture bug: a shared request-context config's
   default `X-Api-Key` header was silently inherited by a
   `noAuthHeaders()` helper meant to send none, which would have made the
   401-rejection tests for missing/invalid API key pass without actually
   testing anything. Found and fixed by `backend-developer` while
   independently verifying its own auth work (not by `test-writer`, whose
   file it was) — see BASE-AGENT.md's new Conventions bullet on commit
   attribution below.

**Real root cause found for a previously-undiagnosed mystery**
(`run_full_workflow_resumable`'s auto-resume "doesn't survive its own
wait" — open in `BACKLOG.md` since 2026-08-24/28): `run-full-workflow.sh`
has `set -euo pipefail`, and the retry loop's `docker compose run` call
had no error guard — a 429 exit tripped `set -e` and killed the entire
wrapper script immediately, before its own rate-limit-detection/wait/
resume logic ever ran. Not a Windows background-process survival issue as
originally suspected — a straightforward unguarded-exit-code bug. Fixed
in `container-tests/lib/common.sh` with `|| true` on the `docker compose
run` line. Also added `RESUME_SESSION_ID` env var support so a session
killed outside the loop (exactly what happened here) can be resumed
through the same protected retry path instead of a hand-rolled `docker
compose run --resume` command — used live to bring this run back.

**Also fixed this session:**
- `docker-compose.yml`: `~/.claude.json` (a file, not inside the
  already-mounted `~/.claude/` directory) is now mounted on its own —
  was regenerating and printing a "configuration file not found" warning
  on every single container start otherwise.
- The one-giant-commit pattern (previously fixed in
  `backend-developer.md`/`frontend-developer.md`) was found still present
  in `test-writer.md` and `image-curator.md`/`pexels-image-sourcing.md`
  (confirmed live: test-writer batched all of Parcelline's API test files
  into one trailing commit) and, on audit, `visual-designer.md` and
  `integration-developer.md` too. All four fixed to commit each unit
  immediately as it's written, matching backend/frontend-developer's
  existing shape. `ux-designer.md`, `architecture-designer.md`, and
  `data-model-designer.md` were audited and found NOT to have this bug —
  each writes exactly one atomic artifact, so a single commit there is
  actually correct.
- `project-manager.md`: added guidance to `eventLogged` the moment it
  starts investigating/fixing something noticed mid-run (e.g. a stray
  `node_modules` commit needing a `.gitignore`), not only once already
  fixed — a live-watcher was seeing multi-minute silent gaps that read as
  a stall but were actually Project Manager doing real, already-correctly-
  logged work, just logged too late to be visible as "in progress."
- `pid-file-backgrounding.md` skill: added to `backend-developer.md`'s
  Skills Used (it wasn't wired in at all, despite backend-developer being
  the agent most likely to start/restart a server) and added the
  bracket-escape trick (`pkill -f "[n]ext-server"`, not
  `pkill -f "next-server"`) to the skill's own orphan-cleanup procedure —
  `pkill -f` matches its own invoking command line, a self-referential
  trap confirmed live on this run.
- `BASE-AGENT.md`: new Conventions bullet confirming that fixing a
  problem found in another agent's artifact, under your own `agent_slug`,
  is the intended behavior (matches the existing "call a debugger
  directly, don't bounce back through a re-diagnosis" principle) — not an
  attribution bug, prompted by bug #3 above.

**Historical `progressUpdated` audit** (separate from the fixes above,
still open): counted every `progressUpdated` call across all 30 archived
runs with a session log. Since `agent_slug` became a required param
(2026-08-24), every single call across 9 full runs before today was from
`project-manager` except exactly 2 (`backend-developer`, one of which was
a human-driven diagnostic session) — parcelline's 1 call is the only
organic non-project-manager call in this project's entire history,
despite `BASE-AGENT.md` saying to call it "frequently." Left open in
`BACKLOG.md` as a real design question (wire it into specific agents'
Process steps vs. drop the requirement) rather than fixed reactively.

User independently validated the deployed API afterward (33 real HTTP
requests against every documented endpoint, run against the archived
build in the container with a self-issued test key since the production
key wasn't retrievable via the available Vercel token) — 33/33 passed, no
drift between `data_contracts` and what's actually deployed.

## Discretion-mechanism audit fixed: advisors, Dependency Resolver, `progressUpdated` removed (2026-09-02)

Follow-up session to the parcelline run above, working through its own
punch list plus what the discretion-mechanism audit surfaced along the
way. Full detail in `BACKLOG.md`'s "Surfaced live by the T6/parcelline
run" section — summary here:

**`architecture-designer.md` widened** to one unified resource/route
organization Role (was split into "auth boundary" and "resource
organization" as two tracks in an intermediate draft, then deliberately
collapsed to one, per user direction — an auth boundary is one shape that
structural planning takes, not a separate concern from it). Trigger is now
an OR of two independent signals (a login boundary, or 3+ related
resources needing route/module organization) instead of a single AND that
excluded any spec without a login.

**Dev Advisors (9) — confirmed via a full run-history audit to have never
fired, even once, across 30+ archived runs**, despite constantly-true
trigger conditions (every T1-T6 run had React code, forms, or
performance-sensitive pages). Fixed by adding a required "does an advisor
domain apply" consideration to `BASE-AGENT.md`'s Universal Work Cycle
itself (part of "determine the work," for each meaningfully distinct unit,
logged via `eventLogged` either way) plus a new Advisor catalog listing
all 9 with their domains — the decision stays genuine judgment, but making
it is no longer optional. User's own framing: "a step where we determine
if/which advisor could help with this unit of work... basically part of
'determine the work.'"

**`dependency-resolver` — also confirmed to have never fired, but unlike
most of the audit, its trigger condition demonstrably *has* fired
repeatedly**: checked every archived run's actual `package.json` and
found `bcryptjs`/`zod` added with zero resolution every T3+ run, plus
real drift (`vitest`/`@axe-core/playwright`/`lighthouse` present in some
runs and absent in others with the identical need). Fixed by extracting
`container/skills/dependency-resolution.md` (generalized beyond
`package.json`/npm — runtime/test/build placement, explicit non-Node-stack
extension point) and stating it as required in `BASE-AGENT.md`'s new full
skills catalog — deliberately kept in one place rather than copied into
every agent that might need it, since "any agent may need to install
dependencies... we can't fully anticipate when skills are needed" (user's
framing). `dependency-resolver.md` (the agent) stays as the escalation
path for genuinely hard conflicts, mirroring the existing
`pid-file-backgrounding`/`process-manager.md` relationship. Also fixed a
real, separate bug found along the way: `dependency-resolver.md` itself
hardcoded "Next.js/React" as the assumed stack instead of reading
Deployment Planner's actual recorded decision.

**Container image audited for the same class of hardcoded-default-stack
assumption** (prompted by: "it's not just backend only specs, it could be
desktop apps or mobile apps as well"). Measured directly: `autocatalysis:
local` is 4.86GB, of which 656MB (~13.5%) is Playwright's Chromium
browser — dead weight for a backend-only run, which never launches one.
Vercel CLI (272MB) and the Playwright package itself are NOT the same kind
of waste (both still apply to a backend-only spec). Logged as an extension
of the existing UI-vs-backend-hardcoding item rather than fixed now — no
real desktop/mobile spec exists yet to reveal what a different image
would actually need, and building multi-image infrastructure speculatively
would be exactly the premature generalization this project has avoided
elsewhere.

**`progressUpdated` — removed entirely, not fixed.** Initially looked like
the same discretion problem as the advisors (also ~0 real calls across
history) and got the same "required per unit" fix applied — but checking
what it actually *did* first (before shipping that fix further) surfaced
a different root cause: it wrote to a `state.progress` snapshot field
with zero consumers anywhere in Phase 1. Its own tool description said
so: "Update customer-visible progress" — Phase 3 (Customer Experience)
infrastructure, not a live-monitoring tool. The real live-visibility need
is already served by `eventLogged`/`git_commit`, which agents already use
constantly. Removed the tool/handler from `project-state-server.js` (14
tools → 13, re-verified via `smoke-test.mjs` — all pass), the
`state.progress`/`currentPhase` fields, and every reference across
`BASE-AGENT.md`, 5 agent files, `WORKFLOW.md`, `common.sh`'s allowlist,
`README.md`'s tool count, and the smoke test itself.

**Net result of the discretion audit**: 10 of the original 19 purely-
discretionary mechanisms fixed (9 advisors + Dependency Resolver), 1
separate related finding (`progressUpdated`) resolved by removal instead
of the same fix, 8 left deliberately unfixed pending actual evidence they
need it (not assumed broken just because they're rare), and 1
(`test-failure-debugger`) confirmed to already work as designed. None of
this exercised live yet — the next real run is the actual test.

## Superseded historical snapshots

Two sections from the old `IMPLEMENTATION-STATUS.md` were pure point-in-time
checklists, entirely superseded by later entries above (42/42 agents are
now built; every "recommended next step" listed below has either happened
or been folded into `BACKLOG.md`) — kept here verbatim for the record, not
because either is still accurate:

**"Explicitly NOT built yet" (as of 2026-08-23):**
- 17 of 40 planned agents: all 9 Dev Advisors; `Dependency Resolver`,
  `OS Troubleshooter`, `Process Manager` (Infrastructure, all T5);
  `Session Logger`, `Workflow Coordinator`, `Stuck Detector`, `Reporting`
  (Management, T4/T5); `Requirements Tracer` (Validation, T5).
- Test project specs #4–#5 (SaaS app, community forum) entirely unwritten.
- T3 specs not yet run at all — all 3 variants written 2026-08-23 but none
  executed yet.
- Consistency reruns: T1 passed fully 3 times, T2 had 2 spec variants
  passed live, T3 had 0 runs yet.

**"Recommended next steps, in order" (as of 2026-08-23, all items below
were completed on the dates shown):**
1. `docker compose build` — done 2026-08-21.
2. `npm install` in `container/mcp/` + smoke-test the tool surface — done
   2026-08-21.
3. Resolve local auth (API key vs. subscription) via `claude-run` — done
   2026-08-21.
4. Wire Claude Code up to the MCP server inside a running container and run
   `environment-validator` alone against it — done 2026-08-21.
5. Run the other agents standalone, then chain through the full workflow —
   done 2026-08-22 (manual chain, not yet autonomous).
6. Run a real unattended autonomous session — done 2026-08-22:
   `container-tests/run-full-workflow.sh`, one continuous session,
   self-orchestrated all 6 steps with zero manual intervention.
7. Write the remaining T1 agents — done 2026-08-22, T1 fully built (11/11).
8. Run the 3 `specs/tier-1-simple-static-page/` variants — done 2026-08-22,
   all 3 passed.
9. Fix recurring container infra friction found across all 3 T1 runs —
   done 2026-08-22 (`/opt/playwright-browsers` permissions, `/dev/shm`
   size).
10. Build `Image Curator`, a T2 spec that exercises it, and run it live —
    done 2026-08-22.
11. Continue through test projects #3–#5, adding agents as each one's
    requirements demand them — superseded by the build-ahead methodology
    adopted 2026-08-23 (see above) and completed incrementally through
    2026-08-30 (see the dated entries above).
