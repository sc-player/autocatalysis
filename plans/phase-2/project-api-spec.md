# API Specification - Project Service

**Purpose:** Manage project lifecycle and ECS container orchestration

---

## From Phase 1

Nothing - this is a new component for Phase 2.

The Project Service is the core orchestration service that manages project lifecycle and ECS containers. It provides REST API for creating/monitoring projects and handles all project-related database operations.

---

## Phase 2: API Endpoints

### Overview

The Project Service exposes a minimal REST API with 4 endpoints:
1. Create a project (spawns container)
2. List/search projects (with filters)
3. Get project status
4. Cancel project (optional)

**Base URL:** `https://api.autonomous-dev.com` (or similar)

**Authentication:** 
- None for Phase 2
- Locked down at AWS network level (private VPC, security groups)
- Only accessible from within AWS infrastructure

---

## Endpoints

### 1. POST /projects

**Purpose:** Create a new project and spawn container to build it

**What it does:**
1. Validates project specification
2. Creates project record in database (status: "queued")
3. Spawns ECS Fargate container with project
4. Returns project ID immediately (does not wait for completion)

**Request needs:**
- **project_type** - Type of project (e.g., "website")
- **spec** - Complete project specification
  - requirements (pages, features, design preferences)
  - acceptance_criteria (testable conditions)
  - customer info (optional for Phase 2)

**Response provides:**
- **project_id** - Unique identifier for this project
- **status** - Current status (typically "queued")
- **created_at** - Timestamp when project was created
- **message** - Human-readable status message

**Notes:**
- Asynchronous - returns immediately, build happens in background
- Container spawned after response sent
- Check status via GET endpoint

---

### 2. GET /projects

**Purpose:** List and search projects with optional filters

**What it does:**
1. Queries database with filters
2. Returns list of matching projects
3. Supports pagination

**Request needs (all optional):**
- **customer_id** - Filter by customer (query param)
- **status** - Filter by status (query param, e.g., "running", "complete")
- **created_after** - Filter by creation date (query param, ISO timestamp)
- **created_before** - Filter by creation date (query param, ISO timestamp)
- **limit** - Max results to return (query param, default 50)
- **offset** - Pagination offset (query param, default 0)

**Response provides:**
- **projects** - Array of project objects (same format as GET /projects/{id})
- **total** - Total count matching filters (for pagination)
- **limit** - Applied limit
- **offset** - Applied offset

**Notes:**
- All filters are optional - no filters returns all projects
- Filters can be combined (e.g., customer_id + status + date range)
- Primarily for customer dashboard use case
- Results ordered by created_at descending (newest first)

---

### 3. GET /projects/{id}

**Purpose:** Get current status and details of a project

**What it does:**
1. Looks up project in database by ID
2. Returns current status and available information
3. Includes URLs when available (deployment, download)

**Request needs:**
- **project_id** - ID from POST response (in URL path)

**Response provides:**
- **project_id** - Project identifier
- **status** - Current status:
  - `queued` - Waiting to start
  - `starting` - Container spawning
  - `running` - Build in progress
  - `complete` - Successfully finished
  - `failed` - Build failed
  - `cancelled` - Manually cancelled
- **created_at** - When project was created
- **started_at** - When container started (null if not started)
- **completed_at** - When build finished (null if not complete)
- **deployment_url** - Live site URL (null until deployed)
- **download_url** - Git archive download link (null until complete)
- **progress** - Optional progress information:
  - current_phase (e.g., "Building", "Testing", "Deploying")
  - percent_complete (estimate)
  - last_event (most recent activity)
- **error** - Error details if status is "failed"

**Notes:**
- Can be polled to monitor progress
- URLs only available after respective stages complete

---

### 4. DELETE /projects/{id}

**Purpose:** Cancel a running project

**What it does:**
1. Marks project as cancelled in database
2. Terminates running container (if still running)
3. Cleans up resources

**Request needs:**
- **project_id** - ID of project to cancel (in URL path)

**Response provides:**
- **project_id** - Project identifier
- **status** - New status ("cancelled")
- **message** - Confirmation message

**Notes:**
- Optional for Phase 2 (nice to have, not critical)
- Only works on queued/running projects
- Completed projects cannot be cancelled

---

### Future Admin Endpoints (Not in Phase 2)

**Note:** Additional endpoints may be needed for admin dashboard and monitoring:
- **GET /projects/stats** - Aggregate statistics (count by status, total projects, etc.)
- **GET /admin/projects** - Admin-specific search without customer_id filtering
- Other admin/monitoring endpoints as needed

These will be designed when building admin tooling (post-Phase 2).

---

## Implementation Notes

### What This Service Actually Does

The Project Service manages both **projects** and **containers**:

**Project Lifecycle:**
1. **Receives request** → Validates spec format
2. **Writes to database** → Creates project record
3. **Spawns container** → Calls ECS API to launch Fargate task
4. **Returns immediately** → Doesn't wait for build
5. **Monitors containers** → Tracks container health and status
6. **Receives callbacks** → MCP Server calls back with progress/completion
7. **For status queries** → Reads from database

**Container Management (integrated):**
- Spawn ECS Fargate tasks with project configuration
- Monitor container health and lifecycle
- Terminate containers on project completion/failure
- Track container-to-project mapping
- Handle container failures and respawns

**Size estimate:** ~300-500 lines of code (includes ECS integration)

---

## Technology Stack

**.NET (ASP.NET Core)** - Chosen tech stack

- Minimal APIs for simple REST endpoints
- AWS SDK for .NET (ECS integration)
- Entity Framework Core for PostgreSQL access
- No MCP involvement (this is just a REST API)

**Note:** The MCP Server (separate component) will use Node.js or Python due to better MCP SDK support.

---

## Database Integration

The Project Service owns all project database operations:
- **Creates:** Project records when POST /projects called
- **Reads:** Project status/details for GET endpoints
- **Updates:** Status, progress, URLs (via callbacks from MCP Server)
- **Deletes:** Marks projects as cancelled via DELETE endpoint

The MCP Server calls back to Project Service API (not database directly):
- POST /internal/projects/{id}/progress - Update progress
- POST /internal/projects/{id}/complete - Mark complete
- POST /internal/projects/{id}/fail - Mark failed

See `database-spec.md` for schema details.

---

## Error Handling

**Validation errors:**
- Invalid project spec → 400 Bad Request
- Missing required fields → 400 Bad Request

**System errors:**
- Cannot spawn container → 500 Internal Server Error
- Database unavailable → 503 Service Unavailable

**Not found:**
- Unknown project ID → 404 Not Found

**Rate limiting:**
- Too many requests → 429 Too Many Requests
- Simple implementation (e.g., X requests per minute per IP)
- Prevents abuse and runaway costs

---

## Phase 3 Additions

Later phases will add:
- User authentication (OAuth, JWT)
- User accounts and project ownership
- Webhooks for status updates
- Project deletion (permanent removal)
- Revision requests (trigger changes to completed projects)
- Payment integration (charge before spawning)

For Phase 2, keep it minimal - just enough to spawn and monitor.

---

## Security Considerations

**For Phase 2:**
- No authentication - locked down at network level
- Deploy in private VPC with security groups
- Only accessible from within AWS infrastructure
- Input validation on project specs
- Rate limiting by IP to prevent abuse

**For Phase 3:**
- Add authentication/authorization (OAuth, JWT)
- Rate limiting per user account
- Project ownership checks
- Payment verification before spawning
- Expose to public internet securely

---

## Summary

**External API (4 endpoints):**
- POST /projects → Create and spawn a build
- GET /projects → List/search projects with filters
- GET /projects/{id} → Check specific project status
- DELETE /projects/{id} → Cancel running project (optional)

**Internal API (for MCP Server callbacks):**
- POST /internal/projects/{id}/progress → Update progress
- POST /internal/projects/{id}/complete → Mark complete
- POST /internal/projects/{id}/fail → Mark failed

**Core responsibilities:**
- Project lifecycle management
- ECS container orchestration (spawn, monitor, terminate)
- Project database operations (CRUD)
- Status tracking and callbacks

Everything else (building, testing, deploying) happens in the container.
