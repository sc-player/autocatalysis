# Autocatalysis — Phase 1: Local Autonomous Development Testing

*This is the original design plan, written before any of it was built —
frozen historical intent, not kept in sync with what actually happened. For
what's actually built and its current status, see
`autocatalysis-container/implementation-status/STATUS.md`.*

**Goal:** Prove that AI agents can autonomously build software in a containerized environment

**Duration:** 4-6 weeks

**Success Criteria:** 80%+ of test projects complete autonomously without human intervention

---

## What We're Building

A **container-based environment** where:
1. Claude reads agent definitions and workflows
2. Executes development tasks autonomously
3. Makes decisions without human input
4. Produces working, deployed software

**NOT building yet:**
- Cloud infrastructure
- Database systems
- Customer-facing applications
- Production deployment pipelines

---

## Components

### 1. Development Container
Isolated environment with all development tools pre-installed. Claude runs inside this container and has access to everything needed to build projects.

**See:** `container-spec.md`

### 2. Agent Library
Collection of agent definitions (markdown files) that Claude reads and follows. Each agent is a specialist that handles one part of the development process.

**See:** `agent-library-spec.md`

### 3. Workflows
Definitions of the sequence of agents for different project types (starting with "website"). Claude follows these to orchestrate the entire build process.

**See:** `workflow-spec.md`

### 4. MCP Server (Local)
Provides tools for agents to report progress, access project state, and signal when they need help. Runs inside the container during testing.

**See:** `mcp-server-spec.md`

### 5. Testing Plan
How we validate that autonomous development actually works before investing in automation.

**See:** `testing-plan.md`

---

## Flow

```
1. Start container with project spec
2. Claude reads workflow file
3. For each agent in workflow:
   - Claude reads agent definition
   - Executes agent instructions
   - Uses MCP tools to report progress
   - Makes decisions (proceed, retry, debug, escalate)
4. Project completes → deployed and working
5. You validate the output
```

---

## What Success Looks Like

After Phase 1, you can:
- Give container a project spec
- Walk away
- Come back hours later
- Find a working, deployed website
- 80%+ of the time, no human intervention needed

---

## Next Phase

Once Phase 1 proves autonomous development works locally, Phase 2 will take the exact same container and agent library and run it in the cloud with API access.

**The execution model stays the same - just cloud-hosted instead of local.**
