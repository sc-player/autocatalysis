# Autocatalysis — Step 1 Implementation (Local Container)

**Autocatalysis** is the project name, replacing the placeholder names used in
the earlier specs (`Autonomous AI Development Service`, `autonomous-dev`).
This directory was renamed from `autonomous-dev-container/` to
`autocatalysis-container/` to match — if you still have the old
`autonomous-dev-container/` folder sitting next to this one, it's a stale
duplicate and can be deleted. See `../CONSISTENCY-REVIEW.md` for the full
naming discussion.

This is the working implementation of **Step 1: Local Autonomous Development Testing**
from `../PROJECT-OVERVIEW.md` and `../step-1/`. It builds the container, agent library,
workflow, and local MCP server described in those specs, and is deliberately structured
so that moving to **Step 2** (`../step-2/`) later requires no changes to agent
definitions or workflow files — only the transport underneath the MCP tools changes.

See `IMPLEMENTATION-STATUS.md` for what's built vs. still stubbed out.

## Layout

```
autocatalysis-container/
├── Dockerfile              # Step 1 container (see ../step-1/container-spec.md)
├── docker-compose.yml       # Local build/run
├── .env.example              # Copy to .env and fill in ANTHROPIC_API_KEY etc.
├── agents/                   # Agent definitions Claude reads and follows
│   ├── BASE-AGENT.md         # Shared instructions all agents reference
│   ├── infrastructure/
│   ├── develop/
│   ├── advisors/
│   ├── debug/
│   ├── design/
│   ├── management/
│   └── validation/
├── workflows/                 # Workflow files (kept as a top-level dir, not
│   └── website-workflow.md    # nested under agents/, to match Step 2's layout —
│                               # see "Deliberate deviations" below)
├── mcp/                        # Local MCP server (stdio) — see mcp-server-spec.md
│   ├── package.json
│   └── project-state-server.js
├── specs/                       # Test project specs (testing-plan.md)
│   └── simple-static-page.json
└── workspace/                    # Runtime workspace (gitignored) — mounted into
                                   # the container as /workspace
```

## Deliberate deviations from the written specs (and why)

1. **`workflows/` is a top-level directory, not `agents/workflows/`.**
   `step-1/workflow-spec.md` nests workflows under `agents/workflows/`, but
   `step-2/container-spec.md` uses separate top-level `/agents/` and `/workflows/`
   mounts. Splitting them now means the container's file-lookup logic
   (`/agents/{slug}.md`, `/workflows/{name}.md`) doesn't change between Step 1 and
   Step 2 — only *how* those directories get into the container (volume mount vs.
   baked into the image) changes.

2. **The local MCP server implements the Step 2 "event-driven" 13-tool surface
   now, not the original 7-tool Step 1 surface.** `step-1/mcp-server-spec.md`
   originally specified `getProjectSpec / getProjectState / getPreviousAgentOutput /
   reportSuccess / reportFailure / requestEscalation / logEvent`. `step-2/container-spec.md`
   later defines a richer 13-tool event model (`agentStarted / agentCompleted /
   agentFailed / progressUpdated / eventLogged` + 3 context tools + 5 file-op tools)
   and explicitly describes "Local behavior" for each — i.e. the spec already expects
   these tools to exist locally too. Building to that surface now means agents
   written for Step 1 don't need to be rewritten when the transport moves from
   stdio/local-files to HTTP+SSE/PostgreSQL in Step 2.

3. **`requestEscalation` is kept as an explicit 14th tool.** It isn't in the Step 2
   event list, but Step 1's decision framework (try → debug → escalate) leans on it
   heavily. It's implemented as a thin wrapper over `eventLogged` (event_type:
   "escalation") + a project status update, so it maps cleanly onto Step 2's schema
   later (e.g. a `project_errors` row or a dedicated internal endpoint) without
   requiring agents to change.

If you disagree with either deviation, it's a small change to revert — flag it and
we'll adjust before writing the remaining agents.

## Running locally

```bash
cp .env.example .env   # fill in ANTHROPIC_API_KEY
docker compose build
docker compose run --rm dev bash

# Inside the container:
claude --bg --bare \
  --system-prompt "Execute the website workflow for the project at /workspace/.spec.json" \
  --add-dir /workspace --add-dir /agents --add-dir /workflows
```

See `../step-1/testing-plan.md` for the full test execution and validation process.
