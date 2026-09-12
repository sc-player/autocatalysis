# Testing Plan

**Goal:** Validate that the proven local system works reliably in AWS cloud infrastructure

---

## From Phase 1

Phase 1 validated autonomous development works locally:
- 80%+ success rate achieved with 5 test projects
- Agents, workflows, and container execution proven
- Code quality, deployment, and error recovery confirmed

**Reference:** See `phase-1/testing-plan.md` for complete validation process and results

**Key takeaway:** Container autonomously builds working software. Phase 2 validates this same capability works in cloud infrastructure.

---

## Phase 2 Goals

**Core Question:** Does the proven local system work reliably in AWS cloud infrastructure?

**What we're validating:**

1. **API-driven execution** - Projects triggered via REST API (not manual docker run)
2. **External MCP service** - Container connects to external MCP Server successfully
3. **Database state tracking** - PostgreSQL records all project/execution state correctly
4. **Service Discovery** - Container finds MCP Server via Cloud Map
5. **Concurrent execution** - Multiple projects run simultaneously without interference
6. **Container lifecycle** - ECS spawns, executes, and terminates containers properly
7. **Same success rate** - Cloud deployment doesn't degrade autonomous execution quality

**Success Metric:** Same 80%+ success rate achieved in Phase 1, now via cloud infrastructure

**Not testing yet:**
- Customer authentication (Phase 3)
- Payment integration (Phase 3)
- Load testing or performance optimization
- Multi-region deployment
- Very long-running projects (context management, cost optimization)

---

## What's Different in Phase 2

### Execution Model

**Phase 1:**
- Manual: `docker run` command locally
- Local MCP server (stdio)
- Local file storage only
- One project at a time
- Human starts container directly

**Phase 2:**
- API-driven: `POST /projects` via REST
- External MCP Server (HTTP + SSE)
- Database-backed state (PostgreSQL)
- Multiple concurrent projects
- Project Service spawns containers

### Infrastructure Changes

**Phase 1:**
- Local Docker
- Single machine
- No networking complexity
- Direct file access

**Phase 2:**
- AWS ECS Fargate
- Distributed services (Project Service, MCP Server, RDS)
- VPC networking, security groups, Service Discovery
- S3 for artifacts

### Observability

**Phase 1:**
- Local files (.project-state.json, .session-log.jsonl)
- Docker logs
- Manual inspection

**Phase 2:**
- Database queries (project_workflow_executions, project_logs)
- CloudWatch logs
- API status endpoints
- Real-time progress tracking

### What Stays the Same

- Container image (same proven code)
- Agent definitions
- Workflow files
- Autonomous execution logic
- Test projects and acceptance criteria

---

## Test Projects

### Approach

Use the **same 5 test projects from Phase 1** to validate cloud deployment maintains success rate.

**Rationale:**
- These projects already validated in Phase 1
- Known success criteria and expected behavior
- Range of complexity (simple → complex)
- Covers different technical requirements

### The 5 Test Projects

**1. Simple Static Page**
- Single homepage (Hero + Features + CTA)
- Contact form (email only)
- **Validates:** Basic execution, deployment

**2. Multi-Page Marketing Site**
- 5-8 pages with navigation
- Blog listing (static)
- Image galleries
- **Validates:** Multi-page structure, routing

**3. Portfolio with Admin**
- Public portfolio pages
- Admin login and CRUD
- Database integration
- **Validates:** Auth, database operations

**4. Simple SaaS App**
- User signup/login
- User dashboard
- CRUD for user data
- API routes
- **Validates:** Full-stack, multiple tables

**5. Community/Forum**
- User auth
- Posts/comments (nested)
- User profiles, search
- **Validates:** Complex data relationships

### Testing Strategy

**Phase A: Sequential validation**
- Run projects 1-5 one at a time
- Validate each completes successfully
- Confirms basic cloud execution works

**Phase B: Concurrent validation**
- Run 2-3 projects simultaneously
- Validates no interference between containers
- Tests MCP Server handles multiple clients
- Confirms database isolation

### Optional: Subset Testing

If time-limited, validate with projects **1, 3, and 5** (simple, medium, complex).

---

## Test Execution

### Prerequisites

Before running tests:
- ✅ Infrastructure deployed via IaC
- ✅ Database migrations run
- ✅ Docker images built and pushed to ECR
- ✅ ECS services running (Project Service, MCP Server)
- ✅ Service Discovery configured
- ✅ Test project specs prepared

### Execution Process

**For Each Test Project:**

**1. Trigger via API (1 minute)**

```bash
# Create project via API
curl -X POST https://api.autonomous-dev.com/projects \
  -H "Content-Type: application/json" \
  -d @specs/simple-static-page.json

# Example response:
{
  "project_id": "proj_abc123",
  "status": "queued",
  "created_at": "2026-07-31T10:00:00Z"
}
```
*(Response format is illustrative - actual implementation may vary)*

**2. Monitor Progress**

**Via API:**
```bash
# Poll status
curl https://api.autonomous-dev.com/projects/proj_abc123

# Example response shows progress:
{
  "project_id": "proj_abc123",
  "status": "running",
  "progress": {
    "current_phase": "Building Frontend",
    "percent_complete": 45,
    "last_event": "Writing Header component"
  }
}
```
*(Response format is illustrative - actual implementation may vary)*

**Via Database:**
- Query `project_workflow_executions` table to see execution progress
- Query `project_logs` table for detailed event history
- Check `project_errors` table if issues occur

**Via CloudWatch:**
- Container logs in CloudWatch Logs
- Search by project_id

**3. Wait**
- DO NOT INTERACT with container
- Let it run completely autonomously
- Same as Phase 1 - hands off
- Projects typically complete in 1-3 hours for current test scope

**4. Validate Results (15 minutes)**

**Check completion via API:**
```bash
curl https://api.autonomous-dev.com/projects/proj_abc123

# Example response:
{
  "status": "complete",
  "completed_at": "2026-07-31T11:30:00Z",
  "deployment_url": "https://proj-abc123.vercel.app",
  "download_url": "https://s3.../abc123/project.tar.gz"
}
```
*(Response format is illustrative - actual implementation may vary)*

**Validate deployment:**
- Visit deployment_url
- Test all functionality manually
- Run automated validation checks

**Check database state:**
- Verify all workflow steps recorded in `project_workflow_executions`
- Check for errors in `project_errors` table
- Confirm logs captured in `project_logs`

**Check S3 artifacts:**
- Git archive exists and is valid
- Session logs captured

**Check container cleanup:**
- Verify container terminated in ECS
- Check container stopped successfully

**5. Document Results (10 minutes)**

Record in testing spreadsheet:
- Project ID
- Success/Failure/Partial
- Completion time
- Errors encountered
- Database state quality
- Infrastructure observations
- What worked well
- Issues found

### Concurrent Testing

**Run 2-3 projects simultaneously:**

```bash
# Start project 1
curl -X POST .../projects -d @specs/project1.json
# Response: proj_001

# Start project 2
curl -X POST .../projects -d @specs/project2.json
# Response: proj_002

# Start project 3
curl -X POST .../projects -d @specs/project3.json
# Response: proj_003

# Monitor all three
watch -n 30 'curl .../projects/proj_001 && curl .../projects/proj_002 && curl .../projects/proj_003'
```

**Validate:**
- All complete successfully
- No cross-contamination (check database isolation)
- MCP Server handled multiple clients
- No resource contention issues

---

## Success Criteria

### Minimum Requirements

**Quantitative:**
- ≥80% success rate (4 out of 5 test projects complete successfully)
- All successful projects: Tests pass, builds succeed, deploys work

**Note on timing:** Current test projects typically complete in 1-3 hours. There is no hard time limit - autonomous completion is the goal, not speed. A project that takes longer but succeeds autonomously is still a success.

**Infrastructure:**
- Projects triggered via API successfully
- Containers spawn and terminate correctly
- Database tracks all state accurately
- Service Discovery works (Container → MCP Server)
- Concurrent projects (2-3) complete without interference

**Qualitative:**
- Code quality matches Phase 1 standards
- Database records complete and accurate
- CloudWatch logs accessible and useful
- No infrastructure-related failures

### What Counts as Success

✅ **Success:**
- Project completes autonomously via API
- All acceptance criteria met
- Deployed and working
- Database records accurate
- Container terminated cleanly
- No human intervention (except API trigger)

❌ **Failure:**
- Escalated to human (beyond expected cases)
- Core functionality missing
- Tests failing or won't build
- Critical bugs
- Infrastructure failures (container crash, network issues, MCP timeout)
- Database state corrupted or missing

⚠️ **Partial Success:**
- Completes with minor non-critical issues
- 90%+ of acceptance criteria met
- Minor bugs that don't affect core functionality
- Count as success but document issues

### Infrastructure-Specific Validation

**For each successful project, verify:**

**Container lifecycle:**
- Container spawned by Project Service
- Container connected to MCP Server successfully
- Container terminated after completion
- No orphaned containers

**Database state:**
- Project record created and updated correctly
- All workflow executions recorded
- Logs captured in database
- Errors recorded (if any occurred)
- Progress updates tracked

**Service communication:**
- Container → MCP Server (via Service Discovery)
- MCP Server → Project Service (callbacks)
- Project Service → Database
- All connections successful, no timeouts

**Artifacts:**
- Git archive in S3
- Session logs in S3
- Deployment URL accessible

---

## Validation Checklist

For each completed project, validate all aspects:

### Functional Validation
- [ ] All pages load without errors
- [ ] All forms work and validate correctly
- [ ] All links work
- [ ] Database operations work (if applicable)
- [ ] Authentication works (if applicable)
- [ ] All specified features present and working

### Technical Validation
- [ ] Tests pass (npm test)
- [ ] Build succeeds (npm run build)
- [ ] No TypeScript errors
- [ ] No console errors in browser
- [ ] Deployed successfully to staging environment

### Quality Validation
- [ ] Mobile responsive (375px, 768px, 1920px)
- [ ] Lighthouse score >90
- [ ] No accessibility violations
- [ ] Design matches specification
- [ ] Code is clean and readable
- [ ] All acceptance criteria met

### Infrastructure Validation (Phase 2 Specific)

**API & Execution:**
- [ ] POST /projects accepted request successfully
- [ ] GET /projects/{id} returns accurate status
- [ ] Project progressed through correct statuses (queued → starting → running → complete)
- [ ] API responses timely (no timeouts)

**Container:**
- [ ] Container spawned by ECS successfully
- [ ] Container connected to MCP Server
- [ ] Container executed autonomously
- [ ] Container terminated after completion
- [ ] No orphaned or stuck containers

**Database:**
- [ ] Project record created in `projects` table
- [ ] All workflow steps recorded in `project_workflow_executions`
- [ ] Logs captured in `project_logs` table
- [ ] Errors recorded (if any) in `project_errors` table
- [ ] Progress updates visible in database
- [ ] Database state matches project outcome

**Service Communication:**
- [ ] Container successfully resolved `mcp-server.local`
- [ ] MCP Server received tool calls from container
- [ ] MCP Server callbacks to Project Service succeeded
- [ ] Project Service wrote to database successfully
- [ ] No network timeouts or connection failures

**CloudWatch:**
- [ ] Container logs captured in CloudWatch
- [ ] Logs searchable by project_id
- [ ] No error spam or excessive logging
- [ ] Logs provide useful debugging information

**S3 Artifacts:**
- [ ] Git archive uploaded to S3
- [ ] Git archive valid and complete
- [ ] Session logs uploaded to S3
- [ ] Artifacts accessible via download URL

### Concurrent Execution Validation

When running multiple projects simultaneously:
- [ ] All projects completed successfully
- [ ] No cross-contamination between projects
- [ ] Database records properly isolated by project_id
- [ ] MCP Server handled multiple clients
- [ ] No resource contention issues
- [ ] Performance acceptable for all projects

---

## What's NOT Tested in Phase 2

Phase 2 validates core cloud infrastructure. The following are deferred to later steps:

### Customer-Facing Features (Phase 3)
- User authentication and authorization
- Customer portal and dashboard
- Payment processing
- Account management
- Webhooks for status updates
- Email notifications

### Performance & Scale
- Load testing (high concurrent project volume)
- Stress testing (resource limits)
- Auto-scaling behavior under load
- Performance optimization
- Cost optimization at scale

### Very Long-Running Projects
Projects taking >6 hours involve additional challenges:
- **Context management** - Long sessions might hit context limits, need checkpointing/summarization strategies
- **Token costs** - Extended execution requires cost modeling and optimization
- **Connection stability** - Database connections, network reliability over extended periods
- **Progress without context loss** - Resuming from interruptions gracefully

These are deferred to later steps after proving basic cloud execution works.

### Advanced Infrastructure
- Multi-region deployment
- Disaster recovery procedures
- Advanced monitoring and alerting
- Custom CloudWatch dashboards
- Failover testing

### Security Hardening
- Penetration testing
- Security audit
- Advanced threat protection
- Compliance validation (SOC2, etc.)

### Operational Concerns
- CI/CD pipeline validation
- Blue/green deployment testing
- Rollback procedures
- Backup and restore procedures
- Runbook validation

### Edge Cases
- Very large projects (complex applications)
- Container resource limits and OOM handling
- Network partition scenarios
- Database connection pool exhaustion

### Integration Testing
- GitHub push integration (Phase 3)
- External API failures (Vercel, npm registry down)
- Anthropic API rate limiting behavior

---

## Exit Criteria

**Phase 2 is complete when:**

✅ Infrastructure deployed and operational  
✅ 4+ out of 5 test projects succeed autonomously via API  
✅ Database tracks all state accurately  
✅ Service Discovery and networking work reliably  
✅ Concurrent projects (2-3) run without interference  
✅ Code quality matches Phase 1 standards  
✅ Confident system works reliably in cloud  
✅ Ready to add customer-facing features (Phase 3)

**Do not proceed to Phase 3 until Phase 2 validates cloud execution!**

---

## What We Learn

By the end of Phase 2 testing, we'll know:
- Whether cloud infrastructure introduces new failure modes
- How database state tracking works in practice
- Whether Service Discovery is reliable
- How containers behave in ECS (vs local Docker)
- Whether concurrent execution causes issues
- What monitoring and observability gaps exist
- Where infrastructure needs hardening
- Actual AWS costs per project

These learnings directly inform Phase 3 design (customer-facing portal and features).

---

## Summary

**Phase 2 Focus:** Prove autonomous execution works in cloud, not just locally.

**Success = Same reliability as Phase 1, now via AWS infrastructure.**

Infrastructure is ready when the same projects that succeed in Phase 1 succeed via API-triggered cloud deployment.
