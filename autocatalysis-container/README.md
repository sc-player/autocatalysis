# Autocatalysis — Local Container

**Autocatalysis** is the project name, replacing the placeholder names used in
earlier drafts (`Autonomous AI Development Service`, `autonomous-dev`). This
directory was renamed from `autonomous-dev-container/` to
`autocatalysis-container/` to match.

This is the working local-development container: it builds the image, agent
library, workflow, and local MCP server that let Claude autonomously build a
project end to end. It's deliberately structured so that a later cloud
deployment requires no changes to agent definitions or workflow files — only
the transport underneath the MCP tools changes.

See `implementation-status/STATUS.md` for current state, or
`implementation-status/AGENT-STATUS.md` for what's built vs. still stubbed
out agent-by-agent.

## Layout

```
autocatalysis-container/
├── Dockerfile                # The Step 1 container image
├── docker-compose.yml         # Local build/run — mounts container/* into the image
├── .env, .env.example          # Copy .env.example to .env, fill in CLAUDE_AUTH_TOKEN
├── container/                   # Everything baked/mounted into the actual container
│   ├── agents/                  # Agent definitions Claude reads and follows
│   │   ├── BASE-AGENT.md        # Shared instructions all agents reference
│   │   ├── infrastructure/
│   │   ├── develop/
│   │   ├── advisors/
│   │   ├── debug/
│   │   ├── design/
│   │   ├── management/
│   │   └── validation/
│   ├── workflows/                # Workflow files (top-level, not nested under
│   │   └── WORKFLOW.md           # agents/ — see "Design notes" below)
│   ├── skills/                     # Reusable named operations agent files
│   │   └── ...                       # reference by path (e.g. skills/neon-branch-provisioning.md)
│   ├── mcp/                        # Local MCP server (stdio)
│   │   ├── package.json
│   │   ├── project-state-server.js
│   │   └── mcp-config.json
│   └── bin/
│       └── claude-run.sh           # Routes CLAUDE_AUTH_TOKEN to the right auth env var
├── container-tests/                  # Validates container/ — not shipped in the image
│   └── mcp/                            # MCP server smoke test — own package.json/deps,
│       ├── package.json                # separate from container/mcp/'s (client vs. server)
│       └── smoke-test.mjs
└── workspace/                           # Runtime workspace (gitignored) — mounted into
                                          # the container as /workspace
```

Project specs used to exercise the whole system end to end (not just this
container) live in the repo-level `specs/` folder, one level up.

**Why `container/` / `container-tests/`:** keeps "what actually ships inside the
container" cleanly separate from "what validates it" — `docker build`'s context
and the volume mounts in `docker-compose.yml` only ever need to reach into
`container/`, never into test tooling.

## Design notes

1. **`workflows/` is a top-level directory, not nested under `agents/`.** This
   keeps the container's file-lookup logic (`/agents/{slug}.md`,
   `/workflows/{name}.md`) stable regardless of whether those directories
   arrive as a volume mount (local) or get baked into the image (cloud) later.

2. **The local MCP server implements a 13-tool event-driven surface**
   (`agentStarted` / `agentCompleted` / `agentFailed` / `progressUpdated` /
   `eventLogged` + 3 context tools + 5 file-op tools), plus a 14th
   `requestEscalation` tool that Step 1's decision framework (try → debug →
   escalate) leans on heavily. Building to the richer surface now, rather
   than a minimal one, means agents don't need rewriting if the backing store
   moves from local JSON files to a database later — only what's *inside*
   each tool handler would need to change, not the tool contract agents call.

## Running locally

```bash
cp .env.example .env   # fill in CLAUDE_AUTH_TOKEN (API key or `claude setup-token` value)
docker compose build
docker compose run --rm dev bash

# Inside the container — use claude-run, not claude directly, so
# CLAUDE_AUTH_TOKEN gets routed to the right auth env var (see
# container/bin/claude-run.sh). Don't add --bare: it strictly requires
# ANTHROPIC_API_KEY and never reads an OAuth token. Don't add --bg either:
# it returns immediately after spawning a detached process, and
# `docker compose run --rm` tears the container down as soon as its
# foreground command exits — killing the detached agent mid-work. Use
# plain -p (synchronous, blocks until actually done) instead; background
# the whole `docker compose run` at the shell level if you want this to
# not block your terminal. See container-tests/run-full-workflow.sh.
claude-run -p "Execute the website workflow for the project at /workspace/.spec.json" \
  --mcp-config /mcp/mcp-config.json \
  --add-dir /workspace --add-dir /agents --add-dir /workflows
```

To run the MCP server smoke test (outside the container, against the same
`container/mcp/project-state-server.js`):

```bash
cd container-tests/mcp && npm install && node smoke-test.mjs
```
