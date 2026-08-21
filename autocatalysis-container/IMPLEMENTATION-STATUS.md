# Implementation Status — Autocatalysis

**Last updated:** 2026-08-21

This tracks what's actually been built in `autocatalysis-container/`, so it's
obvious what's real vs. still to do.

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
- **`container/workflows/website-workflow.md`** — Wires the 7 agents above
  into a sequence, covering test project #1 only (see below).
- **`specs/simple-static-page.json`** (repo root) — Test project #1, "Simple
  Static Page", spec'd out and ready to run once the container builds.

## Explicitly NOT built yet

- **32 of 39 planned agents.** Notably missing for even the simplest real
  run: the 4 debugging agents (`test-failure-debugger`,
  `build-error-debugger`, `runtime-error-debugger`, `logic-debugger`) that
  `website-workflow.md` currently just defers to Frontend Developer's own
  self-debugging. Missing entirely: backend/integration developer, all 9 dev
  advisors, UX/data-model/architecture designers,
  session-logger/workflow-coordinator/stuck-detector/reporting, and 6 of 7
  validation agents (visual/performance/security/accessibility/
  requirements-tracer). Also outstanding: splitting the single
  `deployment-agent.md` into separate Deployment Planner / Deployment
  Executor agents.
- **Test project specs #2–#5** (multi-page marketing site, portfolio+admin,
  SaaS app, community forum) — only #1 exists.
- **Claude Code driving the container against a live spec.** The container
  builds and the MCP server works in isolation, but nobody has yet run
  `claude-run` inside the container with `--mcp-config` pointed at
  `project-state-server.js` and watched it actually execute a workflow.
- **Individual agent testing** — each agent should be validated in isolation
  before the first full workflow run.

## Recommended next steps, in order

1. ~~`docker compose build`~~ — **done 2026-08-21**, built clean, no breaks.
2. ~~`npm install` in `container/mcp/` + smoke-test the tool surface~~ —
   **done 2026-08-21**, all 14 tools verified via
   `container-tests/mcp/smoke-test.mjs`.
3. ~~Resolve local auth (API key vs. subscription) via `claude-run`~~ —
   **done 2026-08-21**, see below.
4. **Next:** wire Claude Code up to the MCP server inside a running
   container (`--mcp-config` pointing at `project-state-server.js` via
   stdio) and run `environment-validator` alone against it before attempting
   the full workflow. This is the first time Claude itself will call these
   tools, as opposed to the smoke test's synthetic client.
5. Run the full `website-workflow.md` against `specs/simple-static-page.json`
   — expect it to get stuck around Frontend Developer without the debugging
   agents; write `test-failure-debugger` and `build-error-debugger` first
   since those are the most likely to actually get invoked.
6. Once test project #1 passes end to end (3x for consistency), write test
   project #2's spec and whatever agents it needs (multi-page routing —
   likely no new agents needed, just more Frontend Developer work).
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
