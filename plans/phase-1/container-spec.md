# Container Specification

**Purpose:** Provide isolated, reproducible environment for autonomous development

---

## Overview

A Docker container with:
- All development tools pre-installed
- Claude Code CLI for autonomous execution
- Agent library mounted as volume
- Project workspace for generated code

---

## Base Setup

**Base OS:** Ubuntu 22.04 LTS  
**Runtime:** Node.js 22.x LTS (for website projects)  
**User:** Non-root user for security

---

## Pre-installed Tools

### Development Essentials
- **Node.js & npm** - JavaScript runtime and package manager
- **Git** - Version control
- **GitHub CLI** - Repository management
- **Vercel CLI** - Deployment

### Testing & Quality
- **Playwright** - End-to-end testing
- **Chromium** - Headless browser
- **Build essentials** - For compiling native modules

### AI & Orchestration
- **Claude Code CLI** - For autonomous agent execution
- **MCP client** - For agent communication

---

## Directory Structure

```
/workspace/          # Project files (persistent)
  ├─ .spec.json     # Project specification
  ├─ .project-state.json  # Current state (written by MCP)
  └─ [project files]

/agents/             # Agent library (mounted volume)
  ├─ infrastructure/
  ├─ develop/
  ├─ debug/
  ├─ design/
  ├─ management/
  └─ workflows/

/mcp/                # MCP server (local process)
  └─ project-state-server.js
```

---

## Environment Variables

```bash
# Required
ANTHROPIC_API_KEY=sk-ant-xxxxx

# Optional (for deployment/integration)
GITHUB_TOKEN=ghp_xxxxx
VERCEL_TOKEN=xxxxx
```

---

## Running the Container

### Build
```bash
docker build -t autonomous-dev .
```

### Run with spec
```bash
docker run \
  -v ./agents:/agents \
  -v ./workspace:/workspace \
  -e ANTHROPIC_API_KEY=$KEY \
  autonomous-dev
```

### Autonomous execution
```bash
# Inside container
claude --bg --bare \
  --system-prompt "Execute the website workflow for the project at /workspace/.spec.json" \
  --add-dir /workspace \
  --add-dir /agents
```

---

## Key Features

### Isolation
Each project runs in its own container instance. No interference between projects.

### Persistence
Workspace volume persists between container restarts. Work is never lost.

### Reproducibility
Same container image → same environment → consistent results.

### Portability
Works identically on local machine and in cloud (later phase).

---

## What's NOT Included

- Cloud-specific configuration
- Database connections (not needed for Phase 1)
- Multi-container orchestration
- Production deployment configuration
- Monitoring/observability agents
