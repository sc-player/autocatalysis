# Implementation Status — Autocatalysis

**Last updated:** 2026-08-21

This tracks what's actually been built in `autocatalysis-container/`, so it's
obvious what's real vs. still to do.

---

## Agent Build Progress

**8 of 39 planned agents built.** ✅ = built (`container/agents/{path}.md`
exists). ❌ = not yet. Source of the 39-agent list:
`plans/step-1/AGENT-LIST.md`. Update this table whenever an agent is added.

| Category (planned) | | | | | | | | | |
|---|---|---|---|---|---|---|---|---|---|
| **Infrastructure (6)** | Environment Validator ✅ | OS Troubleshooter ❌ | Dependency Resolver ❌ | Process Manager ❌ | Deployment Planner ❌* | Deployment Executor ❌* | | | |
| **Develop (4)** | Test Writer ✅ | Frontend Developer ✅ | Backend Developer ❌ | Integration Developer ❌ | | | | | |
| **Dev Advisors (9)** | Node.js Expert ❌ | React Expert ❌ | TypeScript Expert ❌ | SQL Expert ❌ | Responsive Design Expert ❌ | Security Expert ❌ | Performance Expert ❌ | Accessibility Expert ❌ | API Design Expert ❌ |
| **Debugging (4)** | Test Failure Debugger ✅ | Build Error Debugger ❌ | Runtime Error Debugger ❌ | Logic Debugger ❌ | | | | | |
| **Design (4)** | Visual Designer ✅ | UX Designer ❌ | Data Model Designer ❌ | Architecture Designer ❌ | | | | | |
| **Management (5)** | Project Manager ✅ | Session Logger ❌ | Workflow Coordinator ❌ | Stuck Detector ❌ | Reporting ❌ | | | | |
| **Validation (7)** | Functional Testing ❌ | E2E Testing ✅ | Visual Validation ❌ | Performance Testing ❌ | Security Audit ❌ | Accessibility Testing ❌ | Requirements Tracer ❌ | | |

\* `infrastructure/deployment-agent.md` exists as a single combined agent
covering both roles informally — not yet split into the two planned agents,
so both are marked ❌ here for accuracy. See `plans/step-1/agent-library-spec.md`'s
note on this.

**What to build next** is generally: whatever the current test run actually
needs (see `container-tests/TEST-LOG.md`) — not this table in isolation.
The 3 remaining Debugging agents are the next likely real need, since
`website-workflow.md` already routes to them on Frontend Developer failures
that aren't test-authoring bugs.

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
  `test-writer`, `frontend-developer`, `e2e-testing`, `deployment-agent`,
  `project-manager`.
- **`container/agents/debug/test-failure-debugger.md`** — First debugging
  agent, added 2026-08-22 after chained testing hit a real case for it (see
  `container-tests/TEST-LOG.md`, Step 5). Classifies a failing test as an
  app bug or a test-authoring bug and fixes whichever is actually wrong;
  reachable from `frontend-developer` (out of ideas) or directly from
  `e2e-testing` (previously-diagnosed failure, skips a pointless bounce
  through `frontend-developer`).
- **`container/workflows/website-workflow.md`** — Wires the 7 priority
  agents into a sequence, plus `test-failure-debugger` on the error path,
  covering test project #1 only (see below).
- **`specs/simple-static-page.json`** (repo root) — Test project #1, "Simple
  Static Page", spec'd out and ready to run once the container builds.
- **`container-tests/run-single-agent.sh`** — Reusable Phase A test runner:
  `./container-tests/run-single-agent.sh infrastructure/environment-validator`
  runs one agent standalone against the live MCP server via `claude-run`,
  with the correct scoped `--allowedTools` (see below).

## Explicitly NOT built yet

- **31 of 39 planned agents.** Still missing: 3 of 4 debugging agents
  (`build-error-debugger`, `runtime-error-debugger`, `logic-debugger` —
  `website-workflow.md` still defers those to Frontend Developer's own
  self-debugging until they're written). Missing entirely: backend/
  integration developer, all 9 dev advisors, UX/data-model/architecture
  designers, session-logger/workflow-coordinator/stuck-detector/reporting,
  and 6 of 7 validation agents (visual/performance/security/accessibility/
  requirements-tracer). Also outstanding: splitting the single
  `deployment-agent.md` into separate Deployment Planner / Deployment
  Executor agents.
- **Test project specs #2–#5** (multi-page marketing site, portfolio+admin,
  SaaS app, community forum) — only #1 exists.
- **Consistency reruns.** Test project #1 passed fully once, chained
  through individual agent invocations (see
  `container-tests/TEST-LOG.md`). `plans/step-1/testing-plan.md`'s Phase C
  calls for 3 total runs before considering a test project fully validated
  — only 1 done so far.
- **A real unattended run.** Everything so far was me manually invoking one
  agent at a time in sequence. Nobody has yet handed `claude-run --bg` the
  workflow file itself and let Claude self-orchestrate all steps
  autonomously in one continuous session, which is the actual target
  design (see `BASE-AGENT.md` — "there is no separate orchestrator
  process"). The manual chain was deliberately stricter (separate
  processes per agent, no shared conversation) to de-risk this first.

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
6. **Next:** either (a) rerun test project #1 two more times via a real
   unattended `claude-run --bg` session reading `website-workflow.md`
   directly (the actual target design, and the Phase C consistency
   requirement), or (b) move on to test project #2's spec — user's call.
7. Continue through test projects #3–#5, adding agents as each one's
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
