# Database Specification

**Purpose:** Define PostgreSQL schema for project management, workflow tracking, and execution history

---

## From Phase 1

Phase 1 uses local file storage:
- `project.json` - Project specification
- `project-state.json` - Current state
- Session logs as text files

No database needed for Phase 1 (single project, local execution).

---

## Phase 2: PostgreSQL Schema

Phase 2 introduces PostgreSQL to support:
- Multiple concurrent projects
- Workflow and agent definitions
- Execution history and progress tracking
- Error tracking and debugging
- Framework and project type management

---

## Core Tables

### projects

Main project records tracking lifecycle from creation to completion.

**Columns:**
- `id` (PK, varchar) - Unique identifier (e.g., "proj_abc123")
- `customer_id` (varchar, nullable) - Customer reference (used in Phase 3)
- `project_type_framework_id` (FK to project_type_frameworks) - Project type and framework combination
- `spec` (jsonb) - Complete project specification
- `status_id` (FK to project_statuses) - Current status
- `created_at` (timestamp) - When project was created
- `started_at` (timestamp, nullable) - When container started execution
- `completed_at` (timestamp, nullable) - When project finished
- `ecs_task_arn` (varchar, nullable) - AWS ECS task identifier for container
- `container_started_at` (timestamp, nullable) - Container start time
- `container_stopped_at` (timestamp, nullable) - Container stop time

**Notes:**
- Single source of truth for project state
- Container lifecycle tracked here (query ECS/CloudWatch for detailed logs)
- Spec stored as jsonb for flexibility across project types

---

### project_types

Lookup table for valid project types.

**Columns:**
- `id` (PK, int)
- `name` (varchar) - e.g., "website", "crud-app", "mobile-app"
- `description` (text)
- `is_active` (boolean)

---

### project_statuses

Lookup table for valid project statuses.

**Columns:**
- `id` (PK, int)
- `name` (varchar) - e.g., "queued", "starting", "running", "complete", "failed", "cancelled"
- `description` (text)
- `is_terminal` (boolean) - True for complete/failed/cancelled

**Status flow:**
- queued → starting → running → complete/failed/cancelled

---

### project_errors

Error tracking with full history per project.

**Columns:**
- `id` (PK, int)
- `project_id` (FK to projects)
- `execution_id` (FK to project_workflow_executions, nullable) - Which agent execution caused this error
- `timestamp` (timestamp)
- `short_message` (varchar) - Brief summary for UI display
- `message` (text) - Full error details
- `stack_trace` (text, nullable)
- `metadata` (jsonb, nullable) - Additional context

**Notes:**
- Multiple errors per project tracked over time
- execution_id nullable for project-level errors (container crashes, infrastructure issues)
- AI uses error context to decide retry/debug/escalate strategy

---

## Framework Tables

### frameworks

Available frameworks for building projects.

**Columns:**
- `id` (PK, int)
- `name` (varchar) - e.g., "Next.js", "Astro", "React Native"
- `description` (text)
- `version` (varchar) - e.g., "14.x", "latest"
- `is_active` (boolean)

---

### project_type_frameworks

Junction table linking project types to compatible frameworks (many-to-many).

**Columns:**
- `id` (PK, int)
- `project_type_id` (FK to project_types)
- `framework_id` (FK to frameworks)
- `is_default` (boolean) - Default framework for this project type
- `is_ai_choice` (boolean) - True if AI can auto-select this framework

**Constraints:**
- Unique constraint on (project_type_id, framework_id)

**Notes:**
- Enforces valid project type + framework combinations
- Projects link here (not directly to project_types or frameworks)
- Multiple frameworks can support same project type
- Same framework can support multiple project types

---

## Workflow & Agent Tables

### workflows

Workflow definitions (templates for agent sequences).

**Columns:**
- `id` (PK, int)
- `name` (varchar) - e.g., "website-workflow", "debug-test-failures"
- `project_type_id` (FK to project_types, nullable) - Main workflows link to project type; debug/utility workflows are NULL
- `first_step_id` (FK to workflow_steps) - Entry point into workflow
- `description` (text)
- `is_active` (boolean)

**Notes:**
- Main workflows (e.g., "website-workflow") have project_type_id
- Debug subroutines (e.g., "debug-test-failures") have NULL project_type_id
- Workflow steps form linked list starting at first_step_id

---

### agent_categories

Lookup table for agent categories.

**Columns:**
- `id` (PK, int)
- `name` (varchar) - e.g., "infrastructure", "develop", "debugging", "design", "validation", "management"
- `description` (text)
- `display_order` (int) - For UI sorting

---

### agents

Agent definitions (individual task specialists).

**Columns:**
- `id` (PK, int)
- `slug` (varchar, unique) - e.g., "environment-validator", "frontend-developer"
- `display_name` (varchar) - e.g., "Environment Validator"
- `description` (text) - What this agent does
- `category_id` (FK to agent_categories)
- `is_active` (boolean)

**Convention:**
- Agent definition file located at `/agents/{slug}.md`
- Slug used to look up agent file in container

---

### workflow_steps

Step definitions within workflows (linked list structure).

**Columns:**
- `id` (PK, int)
- `workflow_id` (FK to workflows, nullable) - NULL for standalone helper agents
- `agent_id` (FK to agents)
- `step_name` (varchar) - e.g., "Setup Environment", "Build Frontend"
- `next_step_id` (FK to workflow_steps, nullable) - Next step on success; NULL = end of workflow or return to caller
- `step_order` (int) - Display order for UI

**Notes:**
- Linked list: each step points to next_step_id
- NULL next_step_id means workflow complete or return to caller
- Standalone helpers have workflow_id=NULL, next_step_id=NULL
- Failure handling decided dynamically by AI (not hardcoded in schema)

---

### project_workflow_executions

Actual execution tracking (what ran, when, and results).

**Columns:**
- `id` (PK, int)
- `project_id` (FK to projects)
- `workflow_step_id` (FK to workflow_steps) - Which step definition was executed
- `called_by_execution_id` (FK to project_workflow_executions, nullable) - For nested calls (debugging agents, helpers)
- `status` (varchar) - "pending", "in_progress", "complete", "failed"
- `started_at` (timestamp, nullable)
- `completed_at` (timestamp, nullable)
- `result` (jsonb, nullable) - Agent output/context passed to next step
- `retry_count` (int, default 0)

**Notes:**
- One row per agent execution
- called_by_execution_id creates execution tree (main workflow → helper → return)
- Query this table to see actual execution path and current progress
- Result field passes context between agents

---

### project_logs

Detailed event logging within executions.

**Columns:**
- `id` (PK, int)
- `project_id` (FK to projects)
- `execution_id` (FK to project_workflow_executions, nullable) - Which agent execution generated this log
- `timestamp` (timestamp)
- `event_type` (varchar) - e.g., "agent_start", "tool_call", "error", "milestone"
- `message` (text)
- `metadata` (jsonb, nullable)

**Notes:**
- Fine-grained event tracking within agent executions
- execution_id nullable for project-level events
- Used for debugging and audit trail

---

## Key Relationships

**Project lifecycle:**
- projects → project_type_frameworks → project_types + frameworks
- projects → project_statuses (current state)
- projects → project_errors (1:many - error history)
- projects → project_workflow_executions (1:many - execution history)
- projects → project_logs (1:many - detailed events)

**Workflow structure:**
- workflows → project_types (nullable - main workflows only)
- workflows → workflow_steps (1:many - step definitions)
- workflow_steps → agents (which agent runs this step)
- workflow_steps → workflow_steps (next_step_id - linked list)

**Execution tracking:**
- project_workflow_executions → workflow_steps (which step definition)
- project_workflow_executions → project_workflow_executions (called_by - execution tree)
- project_workflow_executions → project_logs (1:many - events within execution)
- project_errors → project_workflow_executions (which execution failed)

**Agent organization:**
- agents → agent_categories (grouping)

---

## Design Patterns

### Lookup Tables

project_types, project_statuses, agent_categories, frameworks - enforce valid values and enable descriptions.

### Many-to-Many

project_type_frameworks junction table allows flexible framework-to-project-type mapping.

### Linked List

workflow_steps use next_step_id to form sequences; NULL = end/return.

### Execution Tree

project_workflow_executions use called_by_execution_id for nested calls (main workflow → debugging agent → return).

### NULL Conventions

- workflow_steps.workflow_id = NULL → standalone helper agent
- workflow_steps.next_step_id = NULL → end of workflow or return to caller
- workflows.project_type_id = NULL → utility/debug workflow (not project-type-specific)

---

## Progress Tracking

**Current progress calculated from project_workflow_executions:**
- Count completed executions / total expected steps
- Find current execution with status="in_progress"
- Most recent log entry shows latest activity

**No separate progress table needed** - derive from execution records.

---

## Workflow Markdown Generation

**Process:**
During database migrations, a process will:
1. Read workflows table
2. Read workflow_steps for each workflow (ordered by step_order)
3. Generate markdown files (one per workflow)
4. Output to [TBD - location accessible by containers]

**Format:**
Natural language markdown describing:
- Workflow overview
- Agent sequence
- Decision points
- Error handling guidance

**Location:** TBD - will be specified in container-spec.md (Phase 2 additions)

**Options under consideration:**
- S3 bucket (download on container start)
- Baked into container image (during Docker build)
- MCP tool (dynamic generation)

---

## Schema Summary

**11 tables:**

**Core (4):**
- projects
- project_types
- project_statuses  
- project_errors

**Frameworks (2):**
- frameworks
- project_type_frameworks

**Workflow & Agents (5):**
- workflows
- agents
- agent_categories
- workflow_steps
- project_workflow_executions
- project_logs

**Container info:** Stored on projects table (ecs_task_arn, container timestamps)

---

## Future Considerations

**Potential migration to graph database:**
If workflow traversal queries become complex, consider migrating workflow/execution tables to graph database (Neo4j, etc.). Current schema designed to map cleanly to graph model if needed.

**Deferred to later steps:**
- Seed data (initial project types, agents, workflows)
- Migration scripts
- Indexes and query optimization
- Backup/restore procedures
