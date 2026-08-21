# Implementation Status — Autocatalysis

**Last updated:** 2026-08-21

This tracks what's actually been built in `autocatalysis-container/` against
the specs in `../step-1/` and `../step-2/`, so it's obvious what's real vs.
still spec-only.

---

## Built (this session)

- **Repo scaffold** — `Dockerfile`, `docker-compose.yml`, `.env.example`, directory layout.
- **Dockerfile** — Ubuntu 22.04, Node 22, git, gh, vercel CLI, Claude Code CLI,
  Playwright + Chromium, non-root user. **Built successfully 2026-08-21**
  (`docker compose build`, image `autocatalysis:local`) — no breaks. Verified
  inside the container: Node 22.23.2, npm 10.9.8, Claude Code CLI 2.1.239,
  gh 2.98.0, Playwright 1.62.1.
- **`mcp/project-state-server.js`** — Local MCP server (stdio) implementing
  the Step 2 event-driven tool surface (14 tools: 5 event, 3 context, 5 file
  op, + `requestEscalation`) against local JSON files
  (`.project-state.json`, `.session-log.jsonl`). **Runtime-verified
  2026-08-21** — `npm install` succeeded (SDK 1.30.0), and
  `mcp/smoke-test.mjs` (a real MCP client over stdio, kept in the repo as a
  regression check) exercises all 14 tools against a scratch workspace: all
  pass. `.project-state.json` and `.session-log.jsonl` are written correctly.
  `git_commit` wasn't exercised (needs a git-initialized workspace) but the
  implementation is a thin `git add -A && git commit` wrapper.
- **`agents/BASE-AGENT.md`** — Shared MCP tool reference, error handling
  ladder, decision framework, conventions.
- **7 priority agents** (per `../step-1/agent-library-spec.md`'s priority
  list): `environment-validator`, `visual-designer`, `test-writer`,
  `frontend-developer`, `e2e-testing`, `deployment-agent`, `project-manager`.
- **`workflows/website-workflow.md`** — Wires the 7 agents above into a
  sequence, covering test project #1 only (see below).
- **`specs/simple-static-page.json`** — Test project #1 from
  `../step-1/testing-plan.md` ("Simple Static Page"), spec'd out and ready
  to run once the container builds.

## Explicitly NOT built yet

- **32 of the 39 agents** from `../step-1/AGENT-LIST.md`. Notably missing
  for even the simplest real run: the 4 debugging agents
  (`test-failure-debugger`, `build-error-debugger`, `runtime-error-debugger`,
  `logic-debugger`) that `website-workflow.md` currently just defers to
  Frontend Developer's own self-debugging. Missing entirely: backend/
  integration developer, all 9 dev advisors, UX/data-model/architecture
  designers, session-logger/workflow-coordinator/stuck-detector/reporting,
  and 6 of 7 validation agents (visual/performance/security/accessibility/
  requirements-tracer).
- **Test project specs #2–#5** (multi-page marketing site, portfolio+admin,
  SaaS app, community forum) — only #1 exists.
- **Claude Code driving the container against a live spec.** The container
  builds and the MCP server works in isolation, but nobody has yet run
  `claude --bg --bare` inside the container with `--mcp-config` pointed at
  `project-state-server.js` and watched it actually execute a workflow.
- **Phase A (individual agent testing)** from `../step-1/testing-plan.md` —
  each agent should be validated in isolation before the first full workflow
  run.

## Recommended next steps, in order

1. ~~`docker compose build`~~ — **done 2026-08-21**, built clean, no breaks.
2. ~~`npm install` in `mcp/` + smoke-test the tool surface~~ — **done
   2026-08-21**, all 14 tools verified via `mcp/smoke-test.mjs`.
3. **Next:** wire Claude Code up to the MCP server inside a running
   container (`--mcp-config` pointing at `project-state-server.js` via
   stdio) and run `environment-validator` alone against it (Phase A testing)
   before attempting the full workflow. This is the first time Claude itself
   will call these tools, as opposed to the smoke test's synthetic client.
4. Run the full `website-workflow.md` against `specs/simple-static-page.json`
   — expect it to get stuck around Frontend Developer without the debugging
   agents; write `test-failure-debugger` and `build-error-debugger` first
   since those are the most likely to actually get invoked.
5. Once test project #1 passes end to end (including 3x for consistency per
   `../step-1/testing-plan.md` Phase C), write test project #2's spec and
   whatever agents it needs (multi-page routing — likely no new agents
   needed, just more Frontend Developer work).
6. Continue through test projects #3–#5, adding agents as each one's
   requirements demand them (auth, database/CRUD, search) — build agents
   against real, encountered need rather than writing all 39 speculatively.

## Open questions to resolve before Step 2

- Exact Claude Code CLI invocation for autonomous `--bg --bare` execution —
  `README.md`'s example command is illustrative, not verified against the
  current CLI.
- Whether `requestEscalation` (Step 1 addition) should get a formal Step 2
  equivalent now or be designed when Step 2 work actually starts.
