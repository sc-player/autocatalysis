# Autocatalysis — Step 2: Cloud Infrastructure

*Ready-to-build plan for the next phase, written before Step 1 (this repo's
`autocatalysis-container/`) was proven out — not yet started. See
`autocatalysis-container/implementation-status/BACKLOG.md`'s "From original
planning docs" section for which decisions in this plan are still genuinely
open vs. already settled by how Step 1 actually turned out.*

**Goal:** Deploy infrastructure to run Step 1 containers in the cloud

**Duration:** TBD after Step 1 completes

**Success Criteria:** Can spawn containers via API, projects execute autonomously in cloud

---

## What We're Building

The **minimal cloud infrastructure** to run the proven Step 1 container at scale:

1. **Container hosting** - ECS Fargate to run containers
2. **Storage** - PostgreSQL for state, S3 for project artifacts
3. **Project Service** - Manages projects and spawns containers (.NET)
4. **MCP Server** - External service for agent communication (Node.js)

**NOT building yet:**
- Complex microservices architecture
- Multi-region deployment  
- Customer-facing applications
- Advanced observability dashboards
- Sophisticated orchestration logic

---

## Core Components

### 1. Container Hosting (ECS Fargate)
**Purpose:** Run dev containers on-demand

- Spawn container per project
- Auto-terminate when complete
- Isolated execution (one container = one project)
- Same container image from Step 1

### 2. Project Service (.NET)
**Purpose:** Project lifecycle and container management

- REST API: Create, list, get, cancel projects
- Spawns ECS containers with project configuration
- Monitors container health and lifecycle
- Handles all project database operations
- Receives callbacks from MCP Server

### 3. External MCP Server (Node.js)
**Purpose:** Agents communicate back to system

**Key difference from Step 1:** Runs as external ECS Service
- Provides MCP tools to all containers
- Handles requests from multiple projects concurrently
- Stateless proxy - calls Project Service API for database operations
- HTTP + SSE endpoint
- Service Discovery via AWS Cloud Map

### 4. Data Storage

**PostgreSQL (RDS):**
- Project state and status
- Session logs
- Container tracking

**S3:**
- Git archives (project code with history)
- Session log backup
- Project artifacts

**Redis (ElastiCache):**
- Optional: Job queue, caching
- Defer if not needed initially

### 5. Networking

**Application Load Balancer (ALB):**
- HTTPS endpoint for API
- Routes to container spawner
- TLS termination

**VPC:**
- Private subnets for containers
- NAT gateway for outbound access
- Security groups for isolation

---

## Architecture

```
API Request (POST /projects)
  ↓
ALB (HTTPS)
  ↓
Project Service (.NET)
  ↓ creates record, spawns
ECS Fargate Container
  ├─ Agents baked into image
  ├─ Connects to MCP Server (ECS Service Discovery)
  ├─ Claude runs autonomously (same as Step 1)
  └─ Calls MCP tools
       ↓
MCP Server (Node.js, ECS Service)
  ↓ calls back
Project Service (.NET)
  ↓ updates database
PostgreSQL
  ↓
Container completes & terminates
  ↓
Status available via GET /projects/{id}
```

---

## Key Differences from Step 1

| Aspect | Step 1 (Local) | Step 2 (Cloud) |
|--------|----------------|----------------|
| Container runtime | Docker locally | ECS Fargate in AWS |
| MCP Server | Inside container | External service |
| State storage | Local .json files | PostgreSQL database |
| Agent library | Mounted volume | Baked into image |
| Triggering | Manual | API call |
| Scale | One at a time | Many concurrent |

**Same:** Container execution, Claude logic, agents, workflows

---

## What Gets Decided in Step 2

### Must Decide:
- ~~Project Service tech stack~~ → **Decided: .NET (ASP.NET Core)** - See project-api-spec.md
- ~~MCP Server tech stack~~ → **Decided: Node.js** - See mcp-server-spec.md
- PostgreSQL schema (minimal: projects, state, logs)
- Container image build (bake agents in)
- Basic networking (VPC, subnets, security groups)

### Can Defer:
- Multi-region deployment
- Auto-scaling optimization  
- Advanced monitoring
- Cost optimization
- Disaster recovery
- Service mesh
- Message bus (SQS/SNS)
- Redis caching

---

## Cost Estimate (Single Region)

**Fixed monthly costs:**
- VPC/NAT Gateway: ~$45
- RDS PostgreSQL (small): ~$50
- ALB: ~$20
- S3 (minimal): ~$5
- **Base: ~$120/month**

**Variable per project:**
- ECS Fargate (30-60 min): ~$0.10-0.20
- S3 storage: ~$0.001
- **Per project: ~$0.10-0.25**

**Scaling:**
- 0 projects: $120/month
- 50 projects: $135/month
- 200 projects: $165/month

---

## Implementation Approach

### Week 1: Basic Infrastructure
- Deploy VPC with subnets
- Deploy RDS PostgreSQL (minimal schema)
- Deploy S3 bucket for project artifacts
- Deploy ECR (container registry)
- Test connectivity

### Week 2: Container Spawner
- Build simple API (2 endpoints: POST, GET)
- Deploy to ECS as a service
- Test spawning containers

### Week 3: External MCP Server
- Implement MCP tools (same as Step 1)
- Connect to PostgreSQL
- Deploy as ECS service
- Test from container

### Week 4: Integration & Testing
- Push Step 1 container to ECR
- Test end-to-end: API → container → MCP → completion
- Run same 5 test projects from Step 1
- Validate 80% success rate in cloud

**Total: 4 weeks**

---

## Success Criteria

**Step 2 complete when:**
- ✅ API endpoint accepts project requests
- ✅ Containers spawn and execute autonomously
- ✅ Same 80%+ success rate as Step 1
- ✅ 10+ projects can run concurrently
- ✅ State tracking works (can query status)
- ✅ Costs predictable and acceptable
- ✅ Ready to add customer-facing layer (Step 3)

---

## What's NOT in Step 2

Deferred to Step 3 or later:
- Customer web application
- Payment processing (Stripe)
- Email notifications
- GitHub/Vercel integrations
- Advanced monitoring dashboards
- Auto-scaling optimization
- Multi-region deployment
- Security hardening beyond basics
- Sophisticated error recovery
- Load balancing optimization

---

## Principles

**Keep it simple:**
- Minimal services (not microservices architecture)
- Basic database schema
- Simple API (not REST framework)
- Essential networking only

**Prove it works:**
- Same success rate as Step 1
- Validate cloud execution
- Test concurrent projects
- Measure actual costs

**Then optimize:**
- Add complexity only when needed
- Optimize based on real usage
- Expand based on actual bottlenecks
