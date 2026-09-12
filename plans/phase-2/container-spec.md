# Container Specification (Phase 2 Additions)

**Purpose:** Document changes to container configuration for cloud deployment

---

## From Phase 1

Phase 1 established the base container with:
- Ubuntu 22.04 LTS, Node.js 22.x
- Development tools (Git, GitHub CLI, Vercel CLI, Playwright, Chromium)
- Claude Code CLI for autonomous execution
- MCP server running inside container (stdio communication)
- Agent and workflow definitions baked into image
- Local file storage for project state

See `phase-1/container-spec.md` for complete Phase 1 specification.

**Phase 2 is configuration changes, not a ground-up rebuild.** The base container, tools, and execution model remain the same. Changes are focused on how the container connects to external services and reports state.

---

## Phase 2: Two Container Images

Phase 2 introduces separate images for different deployment contexts:

### autonomous-dev:local
- **Purpose:** Local testing and development
- **MCP Server:** Included inside container
- **Communication:** stdio (same as Phase 1)
- **State storage:** Local files only
- **Use case:** Validate container changes without cloud infrastructure

### autonomous-dev:cloud
- **Purpose:** Production deployment in AWS ECS
- **MCP Server:** External service (not included)
- **Communication:** HTTP + SSE to external MCP service
- **State storage:** Local files + database sync
- **Use case:** Autonomous project execution in cloud

**Both images:**
- Built from same Dockerfile with build arguments
- Share same base setup, tools, agents, workflows
- Built together via Docker Compose

---

## MCP Connection Changes

### Phase 1 (Local Image)
```
Container
  ├─ Claude Code
  ├─ MCP Server (stdio)
  └─ Local files
```

### Phase 2 (Cloud Image)
```
Container
  └─ Claude Code
       ↓ HTTP + SSE
MCP Server (ECS Service)
  ↓ API calls
Project Service
  ↓
PostgreSQL
```

**Key differences:**
- Local image: MCP server inside container, stdio communication
- Cloud image: MCP server external service, HTTP + SSE communication
- Tools available to agents remain the same (implementation detail hidden)

---

## Environment Variables

### Phase 1 Variables (Both Images)
- `ANTHROPIC_API_KEY` - Required
- `GITHUB_TOKEN` - Optional, for GitHub operations
- `VERCEL_TOKEN` - Optional, for Vercel deployment

### Phase 2 Additional Variables (Cloud Image Only)
- `PROJECT_ID` - Required (e.g., "proj_abc123")
- `MCP_SERVER_URL` - Required (e.g., "http://mcp-server.local:3000")
- `WORKFLOW_NAME` - Required (e.g., "website-workflow")

**Notes:**
- Project Service sets these when spawning container
- MCP_SERVER_URL resolves via AWS Service Discovery
- WORKFLOW_NAME used to locate workflow file at `/workflows/{name}.md`

---

## MCP Tools (Event-Driven Model)

Phase 2 introduces event-driven reporting where AI emits events as execution progresses.

### Event Tools (Database Sync in Cloud Image)

**1. agentStarted(agent_slug, workflow_step_id, called_by_execution_id)**
- **When:** AI begins executing an agent
- **Returns:** execution_id for this run
- **Cloud behavior:** Creates project_workflow_executions record
- **Local behavior:** Updates local state file

**2. agentCompleted(execution_id, result)**
- **When:** Agent finishes successfully
- **Cloud behavior:** Updates execution record, stores result
- **Local behavior:** Updates local state file with outputs

**3. agentFailed(execution_id, error_message, stack_trace, metadata)**
- **When:** Agent fails
- **Cloud behavior:** Updates execution record, creates project_errors record
- **Local behavior:** Logs error to local files

**4. progressUpdated(execution_id, activity_description, milestone)**
- **When:** Milestone reached or activity changes
- **Parameters:**
  - execution_id (int, nullable)
  - activity_description (string, free-form, e.g., "Writing Header component tests")
  - milestone (object, nullable):
    - current_phase (string, e.g., "Building Frontend")
    - percent_complete (int, 0-100)
- **Cloud behavior:** Updates projects table with current activity
- **Local behavior:** Updates local state file
- **Usage:** Call frequently with activity updates, optionally include milestone on major progress

**5. eventLogged(execution_id, event_type, message, metadata)**
- **When:** Notable event occurs (command executed, file created, etc.)
- **Cloud behavior:** Creates project_logs record
- **Local behavior:** Appends to session log file

### Context Tools (No Changes)

**6. getProjectSpec()** - Returns project specification from .spec.json
**7. getProjectState()** - Returns workflow state from .project-state.json
**8. getPreviousAgentOutput(agentName)** - Get agent outputs from state

### File Operations Tools (Local Only - No Changes)

**9. execute_command(command)** - Run bash commands in workspace
**10. read_file(path)** - Read files from filesystem
**11. write_file(path, content)** - Write files to filesystem
**12. git_commit(message)** - Git operations
**13. list_files(directory)** - List directory contents

**Total: 13 MCP tools**
- 5 event tools (database sync in cloud, local files in local mode)
- 3 context tools (always read from local files)
- 5 file operation tools (always operate on local filesystem)

---

## State Management (Dual-Write)

### Local Files (Always Present)
```
/workspace/
  ├─ .spec.json              # Project specification
  ├─ .project-state.json     # Workflow state, agent outputs
  └─ .session-log.jsonl      # Event log
```

**Why keep local files in cloud mode:**
- Container logic uses files during execution
- Agents read previous outputs from state file
- Provides fallback if database sync fails
- Session logs archived to S3 after completion

### Database Sync (Cloud Image Only)

Event tools write to local files AND call MCP Server API:
- agentStarted → Create execution record
- agentCompleted/Failed → Update execution record
- progressUpdated → Update projects table
- eventLogged → Create logs record

**Dual-write pattern:**
- Write to local file (synchronous, fast)
- Call MCP API (asynchronous, can retry)
- Container continues execution regardless of API success

---

## Agent & Workflow Access

### Directory Structure
```
/agents/
  ├─ environment-validator.md
  ├─ frontend-developer.md
  ├─ test-failure-debugger.md
  └─ ... (39 agents total)

/workflows/
  ├─ website-workflow.md
  └─ ... (future workflows)

/workspace/
  └─ [project files]
```

### Baked Into Image

**Agents:**
- Markdown definition files
- Stored in same repo as Dockerfile
- Copied into image during build: `COPY agents/ /agents/`
- Same for both local and cloud images

**Workflows:**
- **Phase 1 & Phase 2:** Static markdown files from repo
- **Future:** Generated from database schema
- Copied into image during build: `COPY workflows/ /workflows/`
- Same for both local and cloud images

### File Conventions

**Agent lookup:** `/agents/{slug}.md`
- Database stores slug (e.g., "environment-validator")
- Container looks up file at `/agents/environment-validator.md`

**Workflow lookup:** `/workflows/{workflow-name}.md`
- Environment variable WORKFLOW_NAME or derived from project type
- Container reads `/workflows/website-workflow.md`

---

## Container Startup

### Project Service Spawns Container

**Flow:**
1. Project Service receives project creation request
2. Creates project record in database (status: "queued")
3. Spawns ECS Fargate container with environment variables
4. Updates project status to "starting" → "running"

**Container lifecycle:**
- Container starts
- Claude reads workflow file
- Autonomous execution begins
- First agentStarted() call is first database interaction
- Container emits events as execution progresses
- Container terminates when project completes/fails

### Claude Startup Command

Container entrypoint runs Claude autonomously:
- Reads `/workflows/${WORKFLOW_NAME}.md`
- Gets project spec via getProjectSpec()
- Begins executing workflow
- Emits events via MCP tools

**No manual intervention** - Container runs until project completes or fails.

---

## Build Process

### Repository Structure
```
autonomous-dev-container/
├── Dockerfile
├── docker-compose.yml
├── agents/
│   ├── environment-validator.md
│   ├── frontend-developer.md
│   └── ... (39 total)
└── workflows/
    ├── website-workflow.md
    └── ... (future workflows)
```

### Docker Compose Build

Single compose file builds both images:
- `autonomous-dev:local` - includes MCP server
- `autonomous-dev:cloud` - excludes MCP server

**Build argument:** `MODE=local` or `MODE=cloud`
- Controls whether MCP server is included
- Both images share same base layers
- Agents and workflows copied into both

### Workflow Generation (Future)

**Phase 1 & Phase 2:** Static workflow markdown files in repo

**Phase 3+:** Generate workflows from database
- Database migration updates workflows/workflow_steps tables
- Generator script reads tables
- Creates markdown files matching Phase 1 format
- Markdown files copied into image during build

**Validation:** Phase 1 validates workflow format works, Phase 2+ generates matching format.

---

## Container Image Variants

### Local Image Use Cases
- Local development and testing
- Validate container changes without deploying cloud infrastructure
- Debug workflow and agent logic
- Phase 1 validation

### Cloud Image Use Cases
- Production autonomous project builds
- Multi-project execution (many containers concurrently)
- External observability via database
- Customer-facing service

**Key point:** Both images execute identically from AI perspective. Differences are infrastructure configuration only.

---

## What's NOT in Phase 2

Deferred to implementation or later steps:

**Authentication details:**
- How container authenticates to MCP Server (project_id in headers? JWT?)
- Credential management for GitHub/Vercel

**Exact commands:**
- Specific Claude CLI invocation
- ECS task definition details
- Container entrypoint script

**Error recovery:**
- Container crash handling
- Retry logic for database sync failures
- Checkpoint/resume functionality

**Optimization:**
- Image size reduction
- Layer caching strategies
- Multi-stage build optimizations

**Advanced features:**
- Dynamic workflow loading
- Hot-reload of agent definitions
- Real-time log streaming

Keep Phase 2 focused on proving autonomous execution works in cloud. Optimize and enhance in later steps.

---

## Summary

**Core changes for Phase 2:**
- Two images (local testing + cloud production)
- Cloud image connects to external MCP service
- Event-driven state reporting (13 MCP tools)
- Dual-write pattern (local files + database)
- Agents and workflows baked into image from same repo
- Docker Compose builds both images together

**Unchanged from Phase 1:**
- Base OS, Node.js, development tools
- Claude Code CLI and execution model
- Agent and workflow markdown format
- Directory structure
- Autonomous execution approach

**Ready for:** Cloud deployment in ECS with external MCP service and database-backed state tracking.
