# Implementation Status — Autocatalysis

**Last updated:** 2026-08-22

This tracks what's actually been built in `autocatalysis-container/`, so it's
obvious what's real vs. still to do.

---

## Agent Build Progress

**13 of 40 planned agents built.** ✅ = built (`container/agents/{path}.md`
exists). ❌ = not yet. Source of the 39-agent list:
`plans/step-1/AGENT-LIST.md`. Update this table whenever an agent is added.

Each cell also carries **T1–T5**: the tier (`plans/step-1/testing-plan.md`'s
5 test projects — T1 Simple Static Page, T2 Multi-Page Marketing Site, T3
Portfolio+Admin, T4 Simple SaaS App, T5 Community/Forum) where that agent's
role is genuinely likely to get *exercised*, not just where it's technically
possible to build it. **Not the same thing as `specs/tier-0-smoke-test/` vs.
`specs/tier-1-simple-static-page/`** below — that's a split *within* T1
(a minimal pipeline sanity check vs. specs meant to actually exercise T1's
agent roster), not a 6th entry in this 5-tier ladder.

Revised 2026-08-22: an earlier pass tagged 28 of 39
agents T1, which crammed almost everything into the simplest tier with no
real chance most of them would ever actually trigger there — advisory and
deep-dive agents especially only earn real exercise once their domain has
real stakes. Revised again 2026-08-22: all 9 Dev Advisors moved to T5.
Unlike agents such as `Backend Developer` (genuinely needs a database to
exist), advisor consultation is judgment-based, not tier-gated — see
`BASE-AGENT.md`'s Decision-Making Framework, "Consult a Dev Advisor," and
`container-tests/TESTING-CONVENTIONS.md`, "Testing Dev Advisors." Nothing
is lost by batching them at T5: it doesn't reset complexity, it accumulates
everything from T1–T4, so every advisor's domain still has real material to
work with there. Current spread: **T1: 11, T2: 7, T3: 6, T4: 3, T5: 13.**

| Category (planned)     |                            |                               |                             |                            |                          |                        |                          |                   |                        |
|------------------------|----------------------------|-------------------------------|-----------------------------|----------------------------|--------------------------|------------------------|--------------------------|-------------------|------------------------|
| **Infrastructure (6)** | Environment Validator T1 ✅ | Deployment Planner T1 ✅       | Deployment Executor T1 ✅    | Process Manager T2 ❌       | Dependency Resolver T5 ❌ | OS Troubleshooter T5 ❌ |                          |                   |                        |
| **Develop (4)**        | Test Writer T1 ✅           | Frontend Developer T1 ✅       | Integration Developer T2 ❌  | Backend Developer T3 ❌     |                          |                        |                          |                   |                        |
| **Dev Advisors (9)**   | Performance Expert T5 ❌    | Responsive Design Expert T5 ❌ | Accessibility Expert T5 ❌   | Node.js Expert T5 ❌        | Security Expert T5 ❌     | SQL Expert T5 ❌        | API Design Expert T5 ❌   | React Expert T5 ❌ | TypeScript Expert T5 ❌ |
| **Debugging (4)**      | Test Failure Debugger T1 ✅ | Build Error Debugger T1 ✅     | Runtime Error Debugger T2 ❌ | Logic Debugger T3 ❌        |                          |                        |                          |                   |                        |
| **Design (5)**         | Visual Designer T1 ✅       | Image Curator T2 ✅            | UX Designer T2 ❌              | Data Model Designer T3 ❌    | Architecture Designer T3 ❌ |                        |                          |                   |                        |
| **Management (5)**     | Project Manager T1 ✅       | Session Logger T4 ❌           | Workflow Coordinator T4 ❌   | Stuck Detector T4 ❌        | Reporting T5 ❌           |                        |                          |                   |                        |
| **Validation (7)**     | E2E Testing T1 ✅           | Performance Testing T1 ✅      | Visual Validation T2 ❌      | Accessibility Testing T2 ❌ | Functional Testing T3 ❌  | Security Audit T3 ❌    | Requirements Tracer T5 ❌ |                   |                        |

**T5 agents:** `Dependency Resolver`, `OS Troubleshooter`, `Reporting`,
`Requirements Tracer` — none of these have been needed *in-workflow* even
once so far (the one real OS-level issue we hit, the `apt-get`/`needrestart`
hang, was fixed externally in the `Dockerfile`, not by an agent), so pushing
them to the tier with the most moving parts gives them the best real chance
of actually triggering, rather than sitting unused at T1 indefinitely.
**Plus all 9 Dev Advisors** — confirmed zero of them built yet, and zero
references to any advisor anywhere in the built agents (`grep`-checked).
Consulting one is a judgment call at another agent's discretion (no fixed
trigger — see `BASE-AGENT.md`), so there's no spec design that can force
their use, only increase the odds a relevant situation comes up. T5 batches
them together rather than spreading them thin across T1–T4, since by T5
every domain they cover already coexists.

**Closer judgment calls, worth a second opinion:**
- `Backend Developer` → T3, not T1, even though `frontend-developer` already
  writes real server-side code at T1 (the `/api/contact` route — see the
  contact-form discussion above). The call: a single route folded into
  Frontend Developer's own work doesn't yet justify a *separate* agent;
  real CRUD + database access at T3 is where the concerns genuinely diverge.
- `Integration Developer` → T2, not T1, on the reasoning that a marketing
  site's newsletter signup / analytics embeds are a more natural first real
  integration than completing T1's already-present (but unconfigured) email
  hook — but that hook could just as easily justify T1 if we wrote a spec
  variant with real email credentials.
- `Session Logger` / `Workflow Coordinator` / `Stuck Detector` → T4, on the
  reasoning that dedicated coordination/logging discipline only earns its
  keep once a workflow is complex enough (more steps, more branches, longer
  sessions) that ad-hoc `eventLogged` calls plus one Claude session aren't
  enough. `Reporting` pushed one further, to T5, since a genuinely
  comprehensive final report matters most at max complexity. All four are
  genuinely arguable as tier-agnostic and buildable any time.
- `Image Curator` (new, added 2026-08-22) → T2 (built and first exercised
  there), matching `plans/step-1/testing-plan.md`'s explicit "Image
  galleries" requirement for the Multi-Page Marketing Site test project.
  T1's own results are the clearest early signal it's needed soon: every T1
  spec shipped with no real imagery, and `photography-studio` — an
  image-forward business by definition — is the one visibly weak spot
  across all 3 T1 runs (its Gallery section has nothing real to show).
  Considered folding a single hero/background image pick into `Visual
  Designer`'s existing scope instead of building a dedicated agent —
  rejected: once `Image Curator` exists, every image need should route
  through it, a single hero image included, rather than splitting sourcing
  logic across two agents for no real benefit.

**What to build next** is generally: whatever the current test run actually
needs (see `container-tests/TEST-LOG.md`), informed by this table — not
dictated by it in isolation. T1 is now fully built (11/11) *and* validated
live (3/3 T1 specs passed — see `container-tests/HANDOFF-T1-TESTING.md` and
the per-spec `REPORT.md` files under `../autocatalysis-runs/`). **T2's first
spec passed live 2026-08-22** —
`specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`,
9/9 agents complete, zero escalations, `image-curator` validated live for
the first time (12 real Pexels gallery images + 2 About images sourced) —
see `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
None of `UX Designer` / `Integration Developer` / `Process Manager` /
`Runtime Error Debugger` / `Visual Validation` / `Accessibility Testing` were
needed by this spec — T2's next agent is whichever of those a future T2
variant ends up needing first; build against encountered need, same
discipline as T1.

---

## Built (this session)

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
- **`specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`**
  — First T2 spec, added 2026-08-22. 6 real pages + `/spec-input`
  (Home/Portfolio/About/Services/Blog/Contact) with site-wide nav, a static
  blog listing, and a genuine 10+ image Portfolio gallery specifically to
  exercise `image-curator` and give `photography-studio`'s T1 weak spot a
  real retry. **Passed live 2026-08-22** — 9/9 agents, zero escalations,
  deployed to `workspace-wine-omega-70.vercel.app`; see
  `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
- **`container-tests/run-single-agent.sh`** — Reusable Phase A test runner:
  `./container-tests/run-single-agent.sh infrastructure/environment-validator`
  runs one agent standalone against the live MCP server via `claude-run`,
  with the correct scoped `--allowedTools` (see below).
- **`container-tests/lib/common.sh`, `watch-run.sh`, `lib/format-log-line.mjs`**
  — added 2026-08-22 during T2 debugging. `common.sh` (`ensure_mcp_deps`,
  `run_claude`, `ALLOWED_TOOLS`) is now sourced by both `run-full-workflow.sh`
  and `run-single-agent.sh`, deduping what used to be duplicated verbatim
  across them. `watch-run.sh` tails `workspace/.session-log.jsonl` (through
  `format-log-line.mjs`, since `jq` isn't assumed present) for live progress
  — `claude -p` buffers all its own output (and any MCP server stderr) until
  the whole session completes, so the session log file is the only channel
  that actually updates live; run it in a separate terminal while a workflow
  is in progress.
- **`container/workflows/BASE-WORKFLOW.md`** — added 2026-08-22, parallel to
  `BASE-AGENT.md`: holds the coordinator-role framing (moved out of
  `BASE-AGENT.md`, since it's about workflow orchestration, not per-agent
  behavior, and doesn't apply to a standalone single-agent test run) plus
  baseline Prerequisites, Error Handling, and a Workflow Completion
  template. `website-workflow.md` now points to it and only states what's
  actually website-specific.

## Explicitly NOT built yet

- **27 of 39 planned agents.** Still missing: 2 of 4 debugging agents
  (`runtime-error-debugger`, `logic-debugger` — `website-workflow.md` still
  defers those to Frontend Developer's own self-debugging until they're
  written). Missing entirely: backend/integration developer, all 9 dev
  advisors, UX/data-model/architecture designers,
  session-logger/workflow-coordinator/stuck-detector/reporting, and 5 of 7
  validation agents (visual/security/accessibility/functional/
  requirements-tracer).
- **Test project specs #2–#5** (multi-page marketing site, portfolio+admin,
  SaaS app, community forum) — only #1 exists.
- **Consistency reruns.** Test project #1 has now passed fully twice — once
  manually chained (Run 1), once as a full autonomous unattended run (Run
  2, see below) — both in `container-tests/TEST-LOG.md`.
  `plans/step-1/testing-plan.md`'s Phase C calls for 3 total runs before
  considering a test project fully validated — 2 of 3 done.

## Recommended next steps, in order

1. ~~`docker compose build`~~ — **done 2026-08-21**, built clean, no breaks.
2. ~~`npm install` in `container/mcp/` + smoke-test the tool surface~~ —
   **done 2026-08-21**, all 14 tools verified via
   `container-tests/mcp/smoke-test.mjs`.
3. ~~Resolve local auth (API key vs. subscription) via `claude-run`~~ —
   **done 2026-08-21**, see below.
4. ~~Wire Claude Code up to the MCP server inside a running container and run
   `environment-validator` alone against it~~ — **done 2026-08-21**, passes
   cleanly. See `container-tests/run-single-agent.sh` for how to run any
   other agent the same way.
5. ~~Run the other agents standalone, then chain through the full
   workflow~~ — **done 2026-08-22**: `visual-designer` → `test-writer` →
   `frontend-developer` → `e2e-testing` → `test-failure-debugger` →
   `deployment-agent`, all passing, ending in a real deployed site
   (see `container-tests/TEST-LOG.md` for the full run, including 2 real
   infra bugs found and fixed along the way). Done as a manual chain
   (separate `claude -p` invocation per agent), not yet as one unattended
   autonomous session.
6. ~~Run a real unattended autonomous session (not a manual chain)~~ —
   **done 2026-08-22**: `container-tests/run-full-workflow.sh`, one
   continuous session given only the workflow file, self-orchestrated all
   6 steps with **zero manual intervention** — including finding and
   correctly fixing a genuinely new bug (Lighthouse/Chrome tracing failure
   from the container's small `/dev/shm`) entirely on its own. See
   `container-tests/TEST-LOG.md`, "Run 2."
7. ~~Write the remaining T1 agents~~ — **done 2026-08-22**:
   `deployment-planner`, `deployment-executor`, `build-error-debugger`,
   `performance-testing`. T1 is now fully built (11 of 11). None of these
   4 have actually been run yet, though — written but unverified.
8. ~~Run the 3 `specs/tier-1-simple-static-page/` variants
   (`artisan-bakery.json`, `fitness-studio.json`, `photography-studio.json`)~~
   — **done 2026-08-22**: all 3 passed (zero retries/escalations on
   artisan-bakery and fitness-studio; photography-studio hit an external
   Claude Code session-limit interruption mid-run, resumed cleanly with no
   rework once the limit reset — the MCP-persisted project state survived
   the interruption). 9 of T1's 11 agents got real live exercise;
   `test-failure-debugger`/`build-error-debugger` still haven't
   triggered — every real failure so far (Lighthouse `/dev/shm` tracing, a
   contact-form `fetch()` hang) got self-resolved inside
   `frontend-developer` without a hand-off. See
   `container-tests/HANDOFF-T1-TESTING.md` and the per-spec `REPORT.md`
   files under `../autocatalysis-runs/`.
9. ~~Fix recurring container infra friction found across all 3 T1 runs~~ —
   **done 2026-08-22**: `/opt/playwright-browsers` was chmod'd read-only
   for the `dev` user (EACCES on every no-op `playwright install` retry)
   and Docker's default 64MB `/dev/shm` broke Lighthouse tracing (forcing
   `--disable-dev-shm-usage` rediscovery each run). Both fixed at the
   `Dockerfile`/`docker-compose.yml` level (`chown` the browsers dir to
   `dev`; `shm_size: 1gb`) and verified inside a fresh container.
10. ~~Build `Image Curator`, a T2 spec that exercises it, and run it live~~
    — **done 2026-08-22**: `image-curator.md` written and wired into
    `website-workflow.md`; `specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`
    written (1 variant, same "start with 1 to prove the pipeline" discipline
    as T1) and **passed live** — 9/9 agents, zero escalations, 12 real
    Pexels gallery images + 2 About images sourced, deployed to
    `workspace-wine-omega-70.vercel.app`. Along the way: found and fixed a
    real infra bug (`container/mcp/node_modules` missing in a fresh
    worktree — see the session notes below), refactored the launcher
    scripts and added `BASE-WORKFLOW.md`, and added `watch-run.sh` for
    live-watching a run. Full account:
    `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
    This spec didn't need any agent beyond `image-curator` — `UX Designer` /
    `Integration Developer` / `Process Manager` / `Runtime Error Debugger` /
    `Visual Validation` / `Accessibility Testing` are still the other T2
    candidates, none built yet; build the next one against whatever a
    future T2 variant actually needs.
11. Continue through test projects #3–#5, adding agents as each one's
    requirements demand them (auth, database/CRUD, search) — build agents
    against real, encountered need rather than writing all remaining agents
    speculatively.

## Open questions for a future cloud deployment

- Whether `requestEscalation` should get a formal cloud-side equivalent (e.g.
  a `project_errors` row or a dedicated internal endpoint) now, or be
  designed when that work actually starts.
- Whether a separate external MCP proxy service is needed at all, vs. the
  in-container server calling a project-tracking API directly when running
  in a cloud mode — leaning toward the latter for simplicity; see the
  architecture discussion captured in project notes.

## Resolved this session (2026-08-21)

- **Claude Code CLI invocation and auth.** `--bare` mode strictly requires
  `ANTHROPIC_API_KEY` and never reads OAuth/keychain auth (confirmed via
  `claude --help`) — a plain `claude --bg --bare` invocation would have
  silently forced metered API billing. For personal testing without buying
  API credits, `container/bin/claude-run.sh` (baked into the image as
  `/usr/local/bin/claude-run`) reads a single `CLAUDE_AUTH_TOKEN` from
  `.env`, routes it to `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` by
  prefix (`sk-ant-oat*` = OAuth/subscription, else = API key — the two can't
  coexist since API key silently wins if both are set), and execs `claude`
  without `--bare`. Verified end-to-end inside the built image:
  `claude-run -p "..."` returns a real model response under subscription
  auth. A real paying-customer deployment would still need a real
  `ANTHROPIC_API_KEY` per-project for metered billing — this wrapper is a
  local-testing convenience, not something to carry into a billed service.
- `environment-validator.md` updated to check for either
  `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` rather than hard-requiring
  the former, to match.

## Resolved this session (2026-08-22)

- **`apt-get` could hang forever inside the container — fixed at the root
  cause.** Found during chained agent testing (see
  `container-tests/TEST-LOG.md`, Step 4): a workspace-local
  `npx playwright install --with-deps chromium` triggered `apt-get install`
  of service-affecting libraries, and Ubuntu 22.04's `needrestart` package
  prompted interactively ("which services should be restarted?") with no
  tty to answer it — `DEBIAN_FRONTEND=noninteractive` doesn't reliably
  survive the `su root -c "..."` escalation used here (no `sudo` in this
  image). Result: an indefinite hang with zero automatic recovery; required
  manually killing the process tree via `docker exec --user root ... kill -9`
  to unblock it. Fixed by adding `/etc/needrestart/conf.d/no-prompt.conf`
  (`$nrconf{restart} = 'a'`) plus `NEEDRESTART_MODE=a`/`NEEDRESTART_SUSPEND=1`
  to the `Dockerfile` — verified with a full rebuild (reinstalled the exact
  package set that hung before, no hang) and a targeted test installing
  fresh service packages (`cron`, `rsyslog`), which completed in 3.2s with
  no prompt. `BASE-AGENT.md` also updated so agents never need
  `--with-deps` in the first place (system Playwright deps are already
  baked into the image).
- **Deliberately not fixed:** `execute_command` still has no timeout, so
  any *other* cause of a hung command would still block indefinitely. This
  was a conscious call — fix root causes as they're actually found rather
  than build generic defensive infrastructure pre-emptively — revisit if
  this class of problem recurs with a different underlying cause.
- **Removed fixed retry counts ("3 attempts") from the escalation ladder.**
  Found via chained testing: a numeric threshold encourages mechanically
  repeating the same fix rather than reasoning about whether there's
  anything meaningfully different left to try — and it doesn't account for
  a case proven unfixable on the *first* attempt (which happened: see
  `container-tests/TEST-LOG.md` Step 4/5). `BASE-AGENT.md`'s escalation
  ladder, `frontend-developer.md`, `project-manager.md`'s stuck detection,
  and `website-workflow.md`'s decision points all updated to a qualitative
  trigger ("out of meaningfully different things to try") instead.
- **Added `test-failure-debugger`** (see above) — the first debugging agent,
  written in response to a real case rather than speculatively. First real
  run: correctly diagnosed and fixed the `contact-form.spec.ts` bug via a
  proper isolated-repro proof (verified via `git show` on its commit).
- **Fixed a second real infra bug: Chromium invisible to the `dev` user.**
  The build-time global Playwright install runs as `root` (before `USER dev`
  in the `Dockerfile`), caching browsers under `/root/.cache/ms-playwright`
  — invisible to `dev`, who runs everything at runtime. This is what caused
  the recurring "Chromium missing" hiccups `test-writer`,
  `frontend-developer`, and `e2e-testing` each separately self-fixed earlier
  in this session — not flakiness, a structural gap that would've recurred
  on every fresh container indefinitely. Fixed by setting
  `PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers` before the install
  step (shared, not tied to any user's home dir) plus `chmod -R a+rX` after.
  Verified: fresh container, `dev` user, full 36-test suite — **36 passed
  (1.2m)**, real per-test timings, zero install step needed.
- **First live agent run: `environment-validator`, via `container-tests/run-single-agent.sh`.**
  Passes cleanly end to end. Two real findings along the way:
  - **Auth env vars aren't visible to `execute_command`.** Claude Code
    deliberately doesn't pass its own auth (`ANTHROPIC_API_KEY` /
    `CLAUDE_CODE_OAUTH_TOKEN`) through to spawned MCP servers — sensible
    credential isolation, not a bug — so a shell-level check for them via
    `execute_command` will always fail, and is redundant anyway (if the
    agent is executing at all, Claude's own auth already succeeded).
    `environment-validator.md` Step 3 rewritten to drop that check entirely.
  - **`git init` needs `safe.directory` + a committer identity.** The
    bind-mounted `/workspace` has a different owning UID than the `dev`
    user, so git refuses to operate on it by default. Rather than have every
    fresh container improvise this fix at runtime, `Dockerfile` now runs
    `git config --global --add safe.directory /workspace` plus a default
    `user.name`/`user.email` at build time. Confirmed: `git init` now
    succeeds on the first try with no improvisation needed.
- **Standard pattern for running an agent against the live MCP server:**
  use `--allowedTools` scoped to the exact `mcp__project-state__*` tool
  names (see `container-tests/run-single-agent.sh`), not
  `--permission-mode bypassPermissions` / `--dangerously-skip-permissions`.
  The broad bypass gets blocked by Claude Code's own safety classifier when
  invoked from within a session (since it looks like an unattended
  permission-escalation pattern); the scoped allowlist doesn't, and is more
  correct anyway — it enforces `BASE-AGENT.md`'s rule that agents only use
  MCP tools, never Claude's native Bash/Edit/Write.
- **Root-caused 4 consecutive `run-full-workflow.sh` failures on the first
  T2 attempt: `container/mcp/node_modules` doesn't exist in a fresh git
  worktree.** `container/mcp/` is bind-mounted from the host
  (`docker-compose.yml`), not baked into the image, and its `node_modules`
  is (correctly) gitignored — a worktree only carries git-tracked files, so
  it silently didn't come along, even though the main checkout's copy
  (installed once on 2026-08-21) was fine. Every attempt died at the very
  first MCP tool call any agent made (confirmed via the archived
  `workspace/` snapshots after each attempt — none contain
  `.project-state.json`, meaning `agentStarted` was never once successfully
  called); the inner agent, unable to detect or report this via its own
  (also-missing) MCP tools, improvised confusing native-tool fallbacks and
  misdiagnosed it as a permissions issue each time. An isolated
  `run-single-agent.sh` diagnostic misleadingly "worked" during
  investigation — only because it happened to run from the main checkout,
  not the broken worktree — which sent two rounds of `BASE-AGENT.md` edits
  chasing the wrong theory (native-tool habits, then `ToolSearch`
  discovery confusion) before the actual dependency gap was found and both
  rounds of edits were reverted. Fixed two ways: `npm install --prefix
  container/mcp` run once to unblock this worktree, and (the durable fix)
  both launcher scripts now auto-install it via a shared `ensure_mcp_deps`
  check before any container starts — see the scripts refactor below for
  why this couldn't live in `environment-validator.md` instead (if the MCP
  server never connects, Environment Validator's own reporting tools are
  among the ones missing).
- **Refactored `container-tests/run-*.sh` to dedupe shared setup, and added
  `container/workflows/BASE-WORKFLOW.md`.** `ALLOWED_TOOLS`, the
  `node_modules` pre-flight check, and the `docker compose run ... claude-run`
  invocation shape were duplicated verbatim across both launcher scripts;
  extracted into `container-tests/lib/common.sh` (`ensure_mcp_deps`,
  `run_claude`), which both scripts now source — each script is now just
  its own prompt text plus a couple of calls. Separately, `BASE-WORKFLOW.md`
  now holds what's generic across any workflow (the "you ARE the
  coordinator" framing — moved out of `BASE-AGENT.md`, since it's about
  workflow orchestration, not per-agent behavior, and doesn't apply to a
  standalone single-agent test run — plus baseline Prerequisites, Error
  Handling, and a Workflow Completion template), parallel to how
  `BASE-AGENT.md` is the shared base every agent file already points to.
  `website-workflow.md` now points to it and only states what's actually
  website-specific. Validated end-to-end via a real `run-single-agent.sh`
  call post-refactor.
- **Fixed a real (second occurrence of the same class of) secret-leak bug
  in `environment-validator.md`.** Step 3 never specified an exact command
  for checking optional env vars, so the agent improvised one each time —
  twice now producing a command (`${VAR:-unset}`, then a similar variant)
  that echoed the actual token values into tool output/logs instead of
  just presence/absence. Fixed by specifying the exact safe command
  (`env | grep -oE '^(NAME1|NAME2|...)=' | sed 's/=$//'`, which only ever
  outputs matched variable *names*) directly in the agent's instructions,
  with an explicit note not to improvise. If `GITHUB_TOKEN`/`VERCEL_TOKEN`/
  `PEXELS_TOKEN` values were exposed in a retained log from either
  occurrence, treat them as compromised and rotate.
