# Agent Library Specification

**Purpose:** Define what agents are, how they're structured, and what they do

---

## What is an Agent?

An **agent** is a markdown file containing instructions that Claude reads and follows to accomplish a specific development task.

Each agent is a **specialist** - it does one thing well and knows when to hand off to other agents.

---

## Agent Categories

### 1. Infrastructure (6 agents)
Validate environment, troubleshoot issues, manage dependencies, plan and execute deployment.

**Examples:**
- Environment Validator - Check tools are installed and working
- OS Troubleshooter - Diagnose and resolve operating system level issues
- Dependency Resolver - Install missing packages
- Process Manager - Monitor running processes
- Deployment Planner - Determine deployment strategy early, to inform design/implementation
- Deployment Executor - Execute the deployment plan and validate success

### 2. Develop (4 agents)
Write code, tests, and implementations.

**Examples:**
- Test Writer - Create test files from acceptance criteria
- Frontend Developer - Build UI components
- Backend Developer - Create API routes
- Integration Developer - Connect third-party services

### 3. Dev Advisors (9 agents)
Provide expert guidance without writing code.

**Examples:**
- React Expert - Review component architecture
- Security Expert - Identify vulnerabilities
- Performance Expert - Optimize code
- Accessibility Expert - Ensure WCAG compliance

### 4. Debugging (4 agents)
Diagnose and fix issues.

**Examples:**
- Test Failure Debugger - Fix failing tests
- Build Error Debugger - Resolve compilation errors
- Runtime Error Debugger - Fix crashes
- Logic Debugger - Correct incorrect behavior

### 5. Design (4 agents)
Create design systems and architecture.

**Examples:**
- Visual Designer - Define colors, typography, components
- Data Model Designer - Design database schema
- Architecture Designer - Plan system structure

### 6. Management (5 agents)
Coordinate workflow and track progress.

**Examples:**
- Project Manager - Orchestrate agent sequence
- Session Logger - Record all activities
- Stuck Detector - Identify when progress stalls

### 7. Validation (7 agents)
Verify quality and correctness.

**Examples:**
- Functional Testing - Run unit/integration tests
- E2E Testing - Test complete user flows
- Performance Testing - Measure speed
- Security Audit - Check for vulnerabilities
- Accessibility Testing - Verify WCAG compliance

---

## Shared Base Instructions

All agents inherit common behaviors and guidelines from a **base agent template** that they reference. This avoids repetition in every agent file.

**Base template includes:**
- How to use MCP tools (getProjectSpec, reportSuccess, etc.)
- Standard error handling pattern (try fixes, call debug agent, escalate)
- Progress reporting expectations
- Decision-making framework (when to proceed, retry, or escalate)
- Common success criteria patterns
- Logging best practices
- File organization conventions

**Location:** `agents/BASE-AGENT.md`

**Each agent references it:** "See BASE-AGENT.md for common instructions and MCP tool usage"

This keeps individual agents focused on their specific task while ensuring consistency across all agents.

**What goes in BASE-AGENT.md:**
- MCP tool reference (what each tool does, when to use it)
- Error handling framework (try → debug → escalate pattern)
- Decision-making guidelines (when to proceed, when to stop)
- Success criteria patterns
- Standard file paths and conventions
- Common commands and patterns

**What goes in individual agent files:**
- Specific role and responsibilities
- Domain-specific instructions
- Unique process steps
- Agent-specific success criteria
- When to call other specific agents

---

## Agent File Format

Each agent is a markdown file with this structure:

```markdown
# [Agent Name]

## Role
One sentence describing what this agent does.

## When Called
Situations that trigger calling this agent.

## Responsibilities
- Responsibility 1
- Responsibility 2
- Responsibility 3

## Process

### Step 1: [First Step]
Detailed instructions with example commands.

### Step 2: [Second Step]
More instructions.

[... more steps ...]

## Success Criteria
- [ ] Criterion 1
- [ ] Criterion 2

## Error Handling
- If [error X], try [fix Y]
- If still failing after 3 attempts, call [debug agent]
- If unrecoverable, use MCP to requestEscalation()

## MCP Tools Used
- getProjectSpec() - Read project requirements
- reportSuccess() - Signal completion
- reportFailure() - Signal issue with attempted fixes

## Next Agent
Typically followed by: [Agent Name]
```

---

## Key Principles

### 1. Self-Contained
Each agent can be understood without reading other agents. All context is explicit.

### 2. Autonomous Decision-Making
Agents must decide what to do without asking humans:
- Clear "if X then Y" logic
- Try multiple approaches before giving up
- Know when to call debug agents
- Know when to escalate

### 3. MCP Integration
Agents use MCP tools to:
- Get project context
- Report progress
- Signal completion or failure
- Request help

### 4. No Ambiguity
Instructions must be clear enough that Claude can follow them without interpretation. Use concrete examples and commands, not vague guidance.

---

## Agent Directory Structure

```
agents/
├── infrastructure/
│   ├── environment-validator.md
│   ├── dependency-resolver.md
│   └── ...
│
├── develop/
│   ├── test-writer.md
│   ├── frontend-developer.md
│   └── ...
│
├── advisors/
│   ├── react-expert.md
│   ├── security-expert.md
│   └── ...
│
├── debug/
│   ├── test-failure-debugger.md
│   └── ...
│
├── design/
│   ├── visual-designer.md
│   └── ...
│
├── management/
│   ├── project-manager.md
│   └── ...
│
└── validation/
    ├── functional-testing.md
    ├── e2e-testing.md
    └── ...
```

---

## Skills vs Agents

**Skills** are reusable operations that agents reference:
- Git operations (commit, push, branch)
- GitHub operations (create repo, add collaborator)
- npm operations (install, build, test)

Skills are like functions that agents call. They're documented separately and agents reference them by name.

*Built 2026-08-31 as `container/skills/` — see
`autocatalysis-container/implementation-status/BACKLOG.md`'s "Skills vs
Agents" entry for what actually shipped. The specific examples above
(git/GitHub/npm operations) didn't end up being the real motivating
cases — nothing in the codebase does GitHub repo management, and npm
calls never grew past single commands — the first 5 skills instead came
from deployment/process-management procedures that were genuinely
duplicated or worth naming per-platform.*

---

## Writing Agents

Agents will be written during Step 1b execution using this spec as guidance. Start with core agents (5-10) and expand as needed.

**Priority agents for website projects:**
1. Environment Validator
2. Visual Designer
3. Test Writer
4. Frontend Developer
5. E2E Testing
6. Deployment Planner / Deployment Executor
7. Project Manager

Note: `autocatalysis-container/container/agents/infrastructure/deployment-agent.md` currently
implements this as a single combined agent, pending the split described above.
