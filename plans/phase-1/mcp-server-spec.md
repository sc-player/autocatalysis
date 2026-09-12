# MCP Server Specification (Local)

**Purpose:** Enable agents to communicate, access state, and report progress

---

## What is the MCP Server?

A **local service** running inside the container that provides tools for agents to:
- Read project specification and state
- Report progress and completion
- Signal errors and request help
- Access shared context

Think of it as the "communication layer" between agents and the outside world.

---

## Why MCP?

Without MCP, agents would need to:
- Write to files and hope next agent reads them
- Have no way to signal "I'm stuck"
- Can't access project context cleanly
- No clean way to report progress

With MCP, agents have **structured tools** for all communication needs.

---

## MCP Tools for Agents

> **Note:** This section describes the original Phase 1 design (7 tools). The
> actual local MCP server (`autocatalysis-container/container/mcp/project-state-server.js`)
> implements a richer surface instead — the 13-tool event-driven model from
> `phase-2/container-spec.md` ("MCP Tools (Event-Driven Model)"), plus a 14th
> `requestEscalation` tool, adopted early so agents don't need rewriting when
> Phase 2's transport changes. See `autocatalysis-container/README.md`
> ("Deliberate deviations", #2) for the full rationale. Treat
> `phase-2/container-spec.md` as the authoritative tool list; the names below
> (`reportSuccess`, `reportFailure`, `logEvent`) are superseded by
> `agentCompleted`, `agentFailed`, and `eventLogged` respectively.

### Reading Context

**getProjectSpec()**
- Returns the full project specification
- Includes: requirements, acceptance criteria, design preferences

**getProjectState()**
- Returns current workflow state
- Shows: completed steps, current phase, accumulated outputs

**getPreviousAgentOutput(agentName)**
- Get specific output from a previous agent
- Example: Get design tokens from Visual Designer

### Reporting Progress

**reportSuccess(message, outputs)**
- Signal successful completion
- Provide outputs for next agent
- Example: "Components built" + list of files created

**reportFailure(error, attemptedFixes)**
- Signal failure after trying to fix
- List what was attempted
- Example: "Tests still failing after 3 fix attempts" + list of fixes tried

**requestEscalation(reason, context)**
- Signal need for human intervention
- Provide full context of the issue
- Workflow pauses, human is notified

### Logging

**logEvent(type, data)**
- Record activity for debugging
- Types: command_executed, file_created, test_run, error_encountered
- All events go to session log

---

## Local Implementation

For Phase 1, the MCP server runs **inside the container** as a simple process.

### Architecture

```
Container
  ├─ Claude Code (client)
  │    ↓ MCP protocol (stdio or local socket)
  └─ MCP Server Process
       ↓ reads/writes
     Local Files
       ├─ .project-state.json
       └─ .session-log.jsonl
```

**Communication:** Claude Code connects to MCP server via:
- **stdio** (standard input/output) - simplest for local testing
- **Unix socket** (e.g., `/tmp/mcp.sock`) - alternative
- **NOT network port** in Phase 1 - all communication is local within container

### What it Does
1. Starts when container starts
2. Claude Code connects via `--mcp-config` pointing to server
3. Listens for MCP tool calls from Claude (via stdio/socket)
4. Reads/writes to local files:
   - `/workspace/.project-state.json` - Current state
   - `/workspace/.session-log.jsonl` - Activity log
5. Provides responses to tool calls
6. Everything stays inside the container boundary

### What it Doesn't Do (Yet)
- Connect to databases (no DB in Phase 1)
- Notify external systems
- Spawn new containers
- Handle multiple projects
- Listen on network ports (all communication is local)

It's a **local, single-project coordinator** for testing.

### Network Access (Future - Phase 2)

In Phase 2 (cloud deployment), the MCP server moves **OUTSIDE the container** as a separate cloud service.

```
┌─────────────────────────────────────────────────────────┐
│                    Cloud Environment                     │
│                                                          │
│  ┌─────────────────┐      ┌─────────────────┐          │
│  │ Container 1     │      │ Container 2     │          │
│  │ ┌─────────────┐ │      │ ┌─────────────┐ │          │
│  │ │ Claude Code │─┼──┐   │ │ Claude Code │─┼──┐       │
│  │ └─────────────┘ │  │   │ └─────────────┘ │  │       │
│  └─────────────────┘  │   └─────────────────┘  │       │
│                       │                        │       │
│                    HTTP over network           │       │
│                       │                        │       │
│                       ▼                        ▼       │
│  ┌────────────────────────────────────────────────┐    │
│  │    MCP Server (Separate Cloud Service)        │    │
│  │    - Runs OUTSIDE containers                  │    │
│  │    - Listens on port 8080                     │    │
│  │    - Handles multiple containers              │    │
│  │    - Writes to PostgreSQL                     │    │
│  │    - Triggers webhooks/notifications          │    │
│  └────────────────────────────────────────────────┘    │
│                       │                                 │
│                       ▼                                 │
│  ┌────────────────────────────────────────────────┐    │
│  │              PostgreSQL Database               │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

**Why outside the container in Phase 2:**
- **Centralized state** - One database tracks all projects
- **Multi-container coordination** - One server handles many containers
- **Persistent state** - Survives container restarts/failures
- **External integration** - Can send webhooks, emails, notifications
- **Efficiency** - One service vs. duplicating in every container

**Phase 1 vs Phase 2:**
- **Phase 1:** MCP server **inside container**, stdio/socket, local files, single project
- **Phase 2:** MCP server **outside container** (separate service), HTTP/WebSocket, PostgreSQL, handles multiple projects

**But agents don't change** - they use the same MCP tools regardless of where the server runs. The connection method (stdio vs HTTP) is just a configuration detail.

---

## Agent Usage Example

From an agent definition:

```markdown
## Phase 1: Get Design System

Use MCP to retrieve design tokens from previous agent:

const designSystem = getPreviousAgentOutput("visual-designer");

Read the tokens from designSystem.tokens_path.

## Step 5: Report Completion

When components are built and tests pass:

reportSuccess("UI components complete", {
  components: ["Hero.tsx", "Features.tsx", "CTA.tsx"],
  tests_passing: true,
  build_successful: true
});

## Error Handling

If tests fail after 3 fix attempts:

reportFailure(
  "Tests failing: responsive breakpoints incorrect",
  [
    "Attempted: Adjust Tailwind config",
    "Attempted: Rewrite component with different structure",
    "Attempted: Call Responsive Design Expert for advice"
  ]
);

Next: Workflow should call Test Failure Debugger
```

---

## State Storage

### .project-state.json
```json
{
  "projectId": "proj_001",
  "currentPhase": "development",
  "completedSteps": [
    "environment-validator",
    "visual-designer",
    "test-writer"
  ],
  "currentAgent": "frontend-developer",
  "outputs": {
    "visual-designer": {
      "tokens_path": "design-system/tokens.json",
      "components_defined": ["Hero", "Features", "CTA"]
    },
    "test-writer": {
      "test_files": ["tests/e2e/homepage.spec.ts"],
      "test_count": 12
    }
  },
  "status": "in_progress",
  "startedAt": "2026-07-29T10:00:00Z"
}
```

### .session-log.jsonl
```jsonl
{"timestamp":"2026-07-29T10:00:00Z","type":"session_start","projectId":"proj_001"}
{"timestamp":"2026-07-29T10:00:15Z","type":"agent_start","agent":"environment-validator"}
{"timestamp":"2026-07-29T10:00:45Z","type":"command_executed","command":"node --version","exitCode":0}
{"timestamp":"2026-07-29T10:01:00Z","type":"agent_complete","agent":"environment-validator","status":"success"}
```

---

## Future (Cloud Phase)

In Phase 2, the same MCP tools will:
- Write to PostgreSQL instead of local files
- Notify external systems (webhook, email)
- Trigger next container spawn
- Provide real-time status to customers

**But the agent interface stays the same** - agents don't need to change.

---

## Key Principle

**Agents should ONLY communicate via MCP tools.**

Don't:
- Write status to stdout and parse it
- Create custom files for handoffs
- Assume next agent will find your output

Do:
- Use getProjectSpec() for requirements
- Use reportSuccess() with structured outputs
- Use getPreviousAgentOutput() for context
- Use requestEscalation() when stuck

This keeps agents portable and testable.
