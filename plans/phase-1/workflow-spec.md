# Workflow Specification

**Purpose:** Define how agents are sequenced to build complete projects

---

## What is a Workflow?

A **workflow** defines the sequence of agents needed to build a specific project type (like "website").

Claude reads the workflow file and orchestrates the agents in the correct order, handling decisions and errors along the way.

---

## Workflow Format

Workflows are **natural language markdown files** that Claude interprets.

```markdown
# Website Workflow

## Project Type
website

## Overview
Build a complete website from specification to deployment.

## Prerequisites
- Container running with healthy environment
- Project spec at /workspace/.spec.json
- Agent library accessible

## Agent Sequence

### Phase 1: Setup & Design

#### 1. Environment Validator
**Purpose:** Verify all tools are available and working.

**On Success:** Proceed to Visual Designer  
**On Failure:** Escalate - cannot proceed without valid environment

#### 2. Visual Designer
**Purpose:** Create design system (colors, typography, components).

**Inputs:** Project spec design preferences  
**Outputs:** design-system/ directory with tokens.json

**On Success:** Proceed to Test Writer  
**On Failure:** Retry once, then escalate

### Phase 2: Development

#### 3. Test Writer
**Purpose:** Write E2E tests for all acceptance criteria.

**Inputs:** Project spec acceptance criteria, design system  
**Outputs:** tests/e2e/ directory with Playwright tests

**On Success:** Proceed to Frontend Developer  
**On Failure:** Call Test Failure Debugger, retry

#### 4. Frontend Developer
**Purpose:** Build UI components to make tests pass.

**Inputs:** Tests, design system  
**Outputs:** app/ directory with React components

**On Success:** Verify tests pass, proceed to Validation  
**On Failure:** Call appropriate debugger (Test Failure, Build Error, Logic)

### Phase 3: Validation & Deployment

#### 5. E2E Testing
**Purpose:** Run complete test suite and verify quality.

**Success Criteria:**
- All tests passing
- Build succeeds
- No console errors

**On Failure:** Back to Frontend Developer with debug info

#### 6. Deployment Agent
**Purpose:** Deploy to Vercel staging.

**Outputs:** Staging URL

**On Success:** Project complete  
**On Failure:** Escalate deployment issues

## Decision Points

### After Frontend Developer:
- Tests passing? → Continue to Validation
- Tests failing? → Call Test Failure Debugger → Retry Frontend Developer
- Stuck after 3 attempts? → Escalate

### After E2E Testing:
- All checks pass? → Proceed to Deployment
- Quality issues? → Back to Frontend Developer
- Architecture issues? → Call Architecture Designer for guidance

## Error Handling

**For each agent:**
1. Try to complete the task
2. If error, follow agent's error handling steps
3. If still stuck after agent's retries, escalate

**Escalation means:**
- Use MCP requestEscalation() tool
- Provide context: what was attempted, what failed, why
- Stop workflow execution
- Await human intervention

## Workflow Completion

Project is complete when:
- [ ] All agents have executed successfully
- [ ] All tests passing
- [ ] Deployed to staging URL
- [ ] Session log written
- [ ] Ready for customer review
```

---

## Workflow Principles

### 1. Clear Sequence
Each step clearly states what comes next.

### 2. Error Paths
Every agent has "on success" and "on failure" paths defined.

### 3. Context Flow
Each agent knows what inputs it needs and what outputs it produces.

### 4. Decision Logic
Clear rules for when to proceed, retry, debug, or escalate.

### 5. Natural Language
Written for Claude to interpret, not as code to execute.

---

## How Claude Uses Workflows

1. **Reads the workflow file** - Understands the overall sequence
2. **Starts at the beginning** - Executes first agent
3. **For each agent:**
   - Reads the agent's definition file
   - Executes the agent's instructions
   - Checks success criteria
   - Follows the appropriate path (success/failure)
4. **Makes decisions** - Based on workflow logic
5. **Completes or escalates** - Either finishes successfully or signals need for help

---

## Workflow Directory

```
workflows/
├── website-workflow.md       # Complete website projects
└── [future workflows]
```

Workflows live in a **top-level `/workflows/` directory**, separate from `/agents/`
(not nested under it). This matches `phase-2/container-spec.md`'s layout, adopted from
the start so the container's file-lookup logic doesn't change between Phase 1 and Phase 2.

---

## Future Workflows

After "website" is proven:
- crud-app-workflow.md
- e-commerce-workflow.md
- mobile-app-workflow.md

Each project type gets its own workflow with appropriate agents.

---

## Workflow vs Agent

**Workflow:**
- High-level orchestration
- Defines sequence and decision logic
- One per project type

**Agent:**
- Specific task implementation
- Contains detailed instructions
- Reusable across workflows
