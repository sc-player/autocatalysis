# Autocatalysis — Project Overview

*The original vision/roadmap doc — for current progress against it (Phase 1
is complete as of 2026-09-12), see
`autocatalysis-container/implementation-status/STATUS.md`.*

**Vision:** AI agents autonomously build software from customer descriptions

**Target Market:** Non-technical customers who want custom software without hiring developers

**Business Model:** Pay per completed project (outcome-based), not developer time

---

## The Core Idea

Customers describe what they want built → AI agents develop it autonomously over days/weeks → Customers receive working, deployed software.

**Differentiator:** True "set it and forget it" autonomy. Customer spends ~1-2 hours total, then comes back days later to a finished product.

### What Makes This Different

| Feature | Existing Tools (Devin, Cursor) | This Service |
|---------|-------------------------------|--------------|
| Target | Developers/teams | Non-technical customers |
| Pricing | Seat-based subscription | Per-project outcome |
| Workflow | Integrated into dev workflow | Hands-off, autonomous |
| Use Case | Augment developers | Replace developers |
| Scope | Existing codebases | Greenfield (0→1) projects |

---

## High-Level Architecture

### The Agent System

**AI agents** are specialists that each handle one part of development:

```
Customer Spec
    ↓
Workflow (sequence of agents)
    ↓
Agent Execution
    ├─ Infrastructure agents (validate environment)
    ├─ Design agents (create design system)
    ├─ Development agents (write code, tests)
    ├─ Debugging agents (fix issues)
    ├─ Validation agents (verify quality)
    └─ Deployment agents (ship to production)
    ↓
Working Software
```

**7 Agent Categories:**
1. **Infrastructure** - Environment validation, dependency management
2. **Develop** - Write code (frontend, backend, integration)
3. **Dev Advisors** - Expert guidance (React, security, performance, accessibility)
4. **Debugging** - Fix test failures, build errors, runtime issues
5. **Design** - Visual design, data modeling, architecture
6. **Management** - Orchestration, progress tracking, escalation
7. **Validation** - Testing, security audits, performance, accessibility

### Container-Based Execution

All development happens in **isolated containers**:
- Pre-configured with all development tools
- Claude reads agent definitions and executes them
- Agents use MCP (Model Context Protocol) to communicate
- Each project gets its own container instance
- Reproducible, portable, scalable

### Workflows

**Workflows** define the sequence of agents for each project type:
- Start with simple: "website" workflow
- Expand to: CRUD apps, e-commerce, mobile apps, APIs
- Natural language files that Claude interprets
- Each workflow specifies: sequence, decision points, error handling

---

## Implementation Approach

### Phase 1: Local Validation (4-6 weeks)
**Goal:** Prove autonomous development works

- Build container with development environment
- Write agent definitions (markdown files)
- Create workflows for "website" project type
- Test locally: Can it build 5 sample projects autonomously?
- **Success metric:** 80%+ success rate without human intervention

### Phase 2: Cloud Automation (6-8 weeks)
**Goal:** Take proven local system and run it in the cloud

- Deploy container hosting infrastructure
- Build MCP server as external service (handles multiple projects)
- Create API to spawn containers and monitor progress
- Same execution model as Phase 1, just cloud-hosted
- **Success metric:** Projects build automatically via API

### Phase 3: Customer Experience (4-6 weeks)
**Goal:** Enable real customers to use the service

- Customer web application (intake, dashboard, review)
- Integrations (Stripe, GitHub, Vercel, email)
- Complete customer journey: submit → build → review → delivery
- **Success metric:** End-to-end customer flow works

### Phase 4: Production Launch (3-4 weeks)
**Goal:** Test at scale and launch publicly

- Load testing, security audits
- Documentation and support infrastructure
- Beta testing with real customers
- Public launch
- **Success metric:** Handles 100+ concurrent projects reliably

**Total timeline:** 4-6 months solo, 3 months with small team

---

## Key Technical Concepts

### MCP (Model Context Protocol)

Agents communicate via MCP tools:
- `getProjectSpec()` - Read requirements
- `reportSuccess()` - Signal completion with outputs
- `reportFailure()` - Signal issues with attempted fixes
- `requestEscalation()` - Ask for human help
- `getPreviousAgentOutput()` - Get context from earlier agents

**Phase 1:** MCP server runs inside container (local files)  
**Phase 2+:** MCP server runs as external service (database, handles multiple projects)

### Autonomous Decision-Making

Agents must decide what to do without asking humans:
- Clear "if X then Y" logic in agent definitions
- Try multiple approaches before giving up
- Call debugging agents when stuck
- Escalate only as last resort

**BASE-AGENT.md** contains shared logic all agents use:
- MCP tool usage patterns
- Standard error handling (try → debug → escalate)
- Decision-making framework
- Common conventions

### Workflow Orchestration

Workflows define agent sequences and decision logic:
- Phase 1: Claude reads workflow and orchestrates agents
- Phase 2+: Same execution, but triggered by API instead of manually
- Natural language format (not code)
- Clear error paths and decision points

---

## Project Types

### Initial Focus: Websites
- Static sites and landing pages
- Multi-page sites with navigation  
- Forms and email integration
- Database-backed applications
- Authentication and user management
- Full-stack web applications

### Future Expansion
Once "website" is proven (80%+ success rate):
- CRUD applications / dashboards
- E-commerce stores
- Mobile apps (React Native)
- APIs and backend services
- Data pipelines
- Browser extensions

Each project type gets its own workflow with appropriate agents.

---

## Economics

### Pricing Model
- Landing pages: $299-599
- CRUD apps: $1,999-3,999
- E-commerce: $4,999-7,999
- Mobile apps: $9,999-14,999

### Cost Structure
- AI API calls: ~$2-5 per project (optimizes over time)
- Container compute: ~$0.50 per project
- Infrastructure: ~$120/month base (scales with volume)
- **Target margin:** 70-80% gross margin

### Revenue Streams
- One-time project fees (primary)
- Hosting: $29/month (optional)
- Support: $99/month (optional updates/changes)

---

## Success Metrics

### Phase 1 (Local Testing)
- 80%+ autonomous success rate
- Code quality meets standards (tests pass, deploys work)
- Completion time: <3 hours for simple projects

### Phase 2 (Cloud Automation)
- Projects execute automatically via API
- No manual orchestration needed
- Infrastructure scales with demand

### Phase 3 (Customer Experience)
- Complete customer journey works end-to-end
- Payment, deployment, notifications automated
- 90%+ customer satisfaction

### Phase 4 (Production)
- System handles 100+ concurrent projects
- 95%+ uptime
- Beta customer approval >90%

---

## Risks & Mitigations

### Technical Risks
- **AI not reliable enough** → Start simple (landing pages), heavy testing
- **Cost model doesn't work** → Track costs closely, optimize prompts
- **System gets stuck in loops** → Stuck detection, escalation to humans
- **Security vulnerabilities** → Automated security audits, manual reviews

### Business Risks
- **Market doesn't want this** → Validate with beta customers before scaling
- **Can't compete** → Focus on different segment (non-technical customers)
- **Customer acquisition too expensive** → Content marketing, word of mouth
- **Unreasonable customers** → Clear policies, max revision limits

---

## Why This Approach

### Phase 1 First (Local Testing)
Validates that autonomous development actually works before investing in expensive cloud infrastructure and customer-facing apps.

**Don't build:**
- Cloud infrastructure
- Customer portal
- Payment systems
- Marketing site

**Until we prove:**
- Agents can build software autonomously
- Code quality is acceptable
- Success rate is high enough
- Economics make sense

### Container-Native
Same execution model from local testing to production. Phase 1 container = Phase 2 container. Proven locally, scales to cloud.

### Agent-Based Architecture
- **Modular:** Add new agents without changing existing ones
- **Testable:** Each agent can be validated independently
- **Improvable:** Refine agent definitions based on learnings
- **Scalable:** Add project types by composing existing agents

### MCP for Communication
Clean interface between agents and infrastructure. Agents don't need to know if they're running locally or in cloud, single project or multi-tenant.

---

## Current Status

**Phase:** Phase 1 (Local Validation) — complete as of 2026-09-12. All 7
project tiers proven live, including a genuine multi-service build (3
real, independently deployed services with a live cross-service
dependency). Refining Phase 1's own execution-model architecture while
waiting on the infrastructure Phase 2 needs — see `STATUS.md` for detail.

---

## Folder Structure

```
project-root/
├── autocatalysis-container/     # The actual Phase 1 implementation
├── specs/                       # Product-level test project specs
└── plans/                       # Historical planning docs, incl. this file —
    └── PROJECT-OVERVIEW.md      # not required reading; the implementation
                                  # is self-documenting
```

---

## Summary

**What:** Autonomous AI development service for non-technical customers  
**How:** Container-based agent system with workflow orchestration  
**Approach:** Validate locally first (Phase 1), then automate in cloud (Phase 2+)  
**Timeline:** 4-6 months to launch  
**Success:** 80%+ of projects complete autonomously with high quality

**Core Innovation:** True autonomy - customer submits spec, walks away, comes back to finished software.
