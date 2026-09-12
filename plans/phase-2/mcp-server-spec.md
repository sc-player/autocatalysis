# MCP Server Specification (Phase 2 Additions)

**Purpose:** External MCP service that provides tools to agents running in project containers

---

## From Phase 1

Phase 1 has a local MCP server that runs **inside** each container:
- Serves one project at a time
- Stores state in local files
- Provides tools for file operations, git, project spec access
- Communication via stdio (standard input/output)

See `phase-1/mcp-server-spec.md` for the complete Phase 1 specification.

---

## Phase 2: Changes and Additions

### Architecture Shift

**Phase 1 (Local):**
```
Container
  ├─ Claude Code
  ├─ MCP Server (stdio)
  ├─ Agents
  └─ Workspace
```

**Phase 2 (External Service):**
```
Project Container (ECS Task)
  ├─ Claude Code
  ├─ Agents
  └─ Workspace
       ↓ HTTP + SSE
MCP Server (ECS Service) ← shared by all containers
  ├─ Provides tools to multiple containers
  └─ Calls Project Service API
       ↓
Project Service (.NET)
  └─ Database operations
```

---

## Key Changes

### 1. Deployment Model

**Phase 1:** Inside container, one per project  
**Phase 2:** ECS Service, shared by all projects

**Why:** 
- Containers can be ephemeral (come and go)
- MCP Server stays running, handles multiple concurrent projects
- Simpler to update MCP logic without rebuilding container image

---

### 2. Communication Protocol

**Phase 1:** stdio (standard input/output)  
**Phase 2:** HTTP + Server-Sent Events (SSE)

**Why:**
- MCP protocol supports both transports
- HTTP + SSE works well for remote services
- Containers connect via network (not local process)

**Connection:**
- Container receives `MCP_SERVER_URL=http://mcp-server.local:3000` (env var)
- Container connects on startup
- All tool calls go over HTTP
- Streaming responses via SSE if needed

---

### 3. Authentication

**Phase 1:** None needed (local process)  
**Phase 2:** Project ID in every request

**How it works:**
- Container Spawner passes `PROJECT_ID=proj_abc123` to container (env var)
- Container includes project_id in every MCP request header
- MCP Server validates project exists in database
- Network isolation prevents unauthorized access (ECS Service Discovery)

---

### 4. Multi-Project Handling

**Phase 1:** One project at a time  
**Phase 2:** Many concurrent projects

**How:**
- MCP Server is stateless
- Every request includes project_id
- MCP Server calls Project Service API with project_id
- Project Service owns all state (database)

---

## Tool Changes

> **Note:** This section was written assuming Phase 1 still used the original
> 7-tool surface (`reportSuccess`, `reportFailure`, `logEvent`, no `updateProgress`).
> In practice, the Phase 1 local server already implements the event-driven names
> below (`agentCompleted`, `agentFailed`, `eventLogged`, `progressUpdated`) —
> see `phase-2/container-spec.md` ("MCP Tools (Event-Driven Model)") for the
> authoritative 13-tool list and `autocatalysis-container/README.md` for why.
> The "old name → new name" framing below is historical context for that
> decision, not a change still pending.

### Tools That Change Behavior

These tools existed under different names in the original Phase 1 design, and now share
names with their Phase 2 (database-backed) counterparts — see the note above:

**1. `getProjectSpec`**
- **Phase 1:** Reads from local `project.json` file
- **Phase 2:** Calls `GET /internal/projects/{id}/spec` on Project Service
- **Why:** Spec stored in database, not local file

**2. `reportSuccess`**
- **Phase 1:** Writes to local `result.json` file
- **Phase 2:** Calls `POST /internal/projects/{id}/complete` on Project Service
- **Why:** Results stored in database

**3. `reportFailure`**
- **Phase 1:** Writes to local `result.json` file
- **Phase 2:** Calls `POST /internal/projects/{id}/fail` on Project Service
- **Why:** Failure info stored in database

**4. `updateProgress` (new in Phase 2)**
- **Phase 1:** Not needed (manual monitoring)
- **Phase 2:** Calls `POST /internal/projects/{id}/progress` on Project Service
- **Why:** Real-time progress tracking for customers

**5. `log_event` (new in Phase 2)**
- **Phase 1:** Writes to local session log
- **Phase 2:** Calls `POST /internal/projects/{id}/log` on Project Service
- **Why:** Centralized logging for observability (basic CloudWatch logging)

---

### Tools That Stay The Same

These tools work identically in Phase 1 and Phase 2 (no changes needed):

- `execute_command` - Runs bash commands in container workspace
- `read_file` - Reads files from container filesystem
- `write_file` - Writes files to container filesystem
- `git_commit` - Git operations in container workspace
- `list_files` - Lists files in container workspace

**Why no changes:** These operate on container's local filesystem, not shared state.

---

## Technology Stack

**Runtime:** Node.js 22 LTS (same as Phase 1)

**MCP SDK:** `@modelcontextprotocol/sdk` (official Node.js SDK)

**Framework:** Express.js (HTTP server for MCP)

**Why Node.js:**
- Best MCP SDK support (official Anthropic SDK)
- Same as Phase 1 (proven to work)
- .NET MCP support is limited

---

## Deployment

**Platform:** ECS Fargate Service (always-on)

**Configuration:**
- 2-3 instances (high availability)
- Private subnet (not public internet)
- Service Discovery via AWS Cloud Map (`mcp-server.local`)
- Environment variables:
  - `PROJECT_SERVICE_URL` - URL of Project Service API
  - `DATABASE_URL` - PostgreSQL connection (for validation only)

**Networking:**
- Same VPC as Project Containers
- Security group allows inbound from project containers only
- No ALB needed (internal service)

---

## Service Discovery

Project containers find MCP Server via ECS Service Discovery:

1. Container Spawner passes `MCP_SERVER_URL=http://mcp-server.local:3000` to container
2. AWS Cloud Map resolves `mcp-server.local` to IP addresses
3. Container connects to MCP Server
4. Round-robin load balancing across MCP Server instances

**Benefits:**
- No hard-coded IPs
- Automatic failover if instance dies
- Simple scaling (add more instances)

---

## Tool Implementation Pattern

All tools that need shared state follow this pattern:

```
Agent calls tool
  ↓
MCP Server receives request with project_id
  ↓
MCP Server validates project_id
  ↓
MCP Server calls Project Service API
  ↓
Project Service updates database
  ↓
MCP Server returns response to agent
```

**MCP Server is a stateless proxy** - translates tool calls to API calls.

---

## Error Handling

**Invalid project_id:**
- Return error to agent
- Agent can retry or escalate

**Project Service unavailable:**
- Retry with exponential backoff (3 attempts)
- Return error to agent if all retries fail

**Database errors:**
- Logged but not exposed to agent
- Generic error message returned

**Container disconnects:**
- MCP Server cleans up connection
- No action needed (container already dead)

---

## Observability

**Health Check:**
- Endpoint: `GET /health`
- Checks: Can connect to Project Service, database reachable
- Used by ECS for container health monitoring

**Metrics:**
- Tool call counts (by tool name)
- Response times
- Error rates
- Active connections (project count)

**Logs:**
- All tool calls logged with project_id
- Errors logged with stack traces
- CloudWatch Logs integration

---

## Implementation Note: Dual Mode Support

**Preserve Phase 1 local mode for testing:**

When implementing the external MCP server, keep the Phase 1 local configuration working. This allows testing containers locally without deploying the full cloud infrastructure.

**Suggested approach:**
- Environment variable: `MCP_MODE=local` or `MCP_MODE=external`
- `local` mode: MCP server runs inside container (stdio, local files) - Phase 1 behavior
- `external` mode: Container connects to external MCP server (HTTP) - Phase 2 behavior
- Container detects mode on startup and configures accordingly

**Why:**
- Test container changes locally without deploying to AWS
- Debug issues without cloud infrastructure
- Faster development iteration
- Cheaper testing (no ECS/RDS costs for local validation)

**Not a debug/release build** - just runtime configuration based on environment variable.

---

## What's NOT in Phase 2

Deferred to later steps:
- Tool usage analytics per project
- Tool call replay/debugging
- Custom tools per customer
- Tool call rate limiting per project
- Advanced caching strategies

Keep it simple for Phase 2: basic tool routing to Project Service API.

---

## Summary

**Purpose:** External MCP service for all project containers

**Key Changes from Phase 1:**
- External service (not inside container)
- HTTP + SSE (not stdio)
- Calls Project Service API (not local files)
- Handles multiple projects concurrently
- Stateless proxy architecture

**Responsibilities:**
- Provide tools to agents in containers
- Route tool calls to Project Service API
- Handle authentication (project_id validation)
- Return results to agents

**Does NOT handle:**
- Database operations (Project Service owns that)
- Container lifecycle (Project Service owns that)
- Project logic (happens in containers)
