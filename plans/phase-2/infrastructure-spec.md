# Infrastructure Specification

**Purpose:** Minimal AWS infrastructure to run Phase 2 cloud deployment

---

## Overview

Phase 2 deploys the proven Phase 1 container to AWS cloud infrastructure.

**Goals:**
- Deploy proven container to cloud
- Support concurrent project execution
- Database-backed state tracking
- External observability
- Minimal but functional infrastructure

**Approach:**
- Single AWS region
- Essential services only
- Infrastructure as code
- Manual deployment with deployment script

---

## AWS Services

**Deployment:** All infrastructure deployed as code (tool TBD - Terraform/CloudFormation/CDK/Pulumi)

### VPC
Private network for all services. Provides network isolation and security.

### ECS Fargate
Container orchestration without managing servers.
- **Project Service** - ECS Service (scalable, always-on)
- **MCP Server** - ECS Service (scalable, always-on)
- **Project Containers** - ECS Tasks (on-demand, auto-terminate)

### RDS PostgreSQL
Managed relational database for project state, workflows, agents, execution tracking.

### S3
Object storage for git archives, session logs, and project artifacts.

### ALB (Application Load Balancer)
HTTPS entry point for external requests. Routes traffic to Project Service.

### ECR (Elastic Container Registry)
Private Docker registry for storing container images (local and cloud variants).

### CloudWatch
Basic logging for all services. Centralized log aggregation and viewing.

### AWS Service Discovery (Cloud Map)
Internal DNS for service-to-service communication. Enables containers to find services by name.

### NAT Gateway
Provides outbound internet access for containers (Anthropic API, Vercel deployment, npm packages).

---

## Architecture Diagram

```
                          Internet
                             ↕
                    (inbound HTTPS/TLS)
                             ↕
                    ┌────────────────┐
                    │  ALB (HTTPS)   │
                    └────────────────┘
                             ↕
                    (HTTP - Target Group)
                             ↕
┌─────────────┐      ┌──────────────────────────┐
│ MCP Server  │◄────►│   Project Service        │
│(ECS Service)│(HTTP)│   (ECS Service)          │
│ - Node.js   │      │   - .NET API             │
│ - Scalable  │      │   - Scalable             │
└─────────────┘      └──────────────────────────┘
      ↑                   ↓         ↕         ↕
      │              (ECS API) (PostgreSQL) (S3 API)
      │                   ↓         ↕         ↕
      │         ┌─────────────┐ ┌────────┐ ┌────────┐
      │         │ Container   │ │  RDS   │ │   S3   │
      └────────►│ (ECS Task)  │ │Postgres│ │Buckets │
  (HTTP via     └─────────────┘ └────────┘ └────────┘
  Cloud Map)           │
                       │ (outbound HTTPS)
                       ↓
                ┌──────────────┐
                │ NAT Gateway  │
                └──────────────┘
                       ↓
             Internet (outbound)
       (Anthropic API, Vercel, npm, etc.)

All services in private VPC subnets
Security Groups control access (5 groups: ALB, Project Service, MCP Server, Container, RDS)
Service Discovery (Cloud Map):
  - mcp-server.local (for Container → MCP)
  - project-service.local (for MCP → Project Service)
ECS Services support multiple instances for high availability
NAT Gateway provides outbound internet for containers only
```

### Flow Summary

**Inbound request flow:**
1. Customer request → ALB (HTTPS)
2. ALB → Project Service (HTTP via Target Group)
3. Project Service creates record in database
4. Project Service spawns container via ECS API

**Container execution flow:**
5. Container connects to MCP Server via Service Discovery (mcp-server.local)
6. MCP Server calls Project Service API for state updates (project-service.local)
7. Project Service writes to database

**Outbound flow:**
8. Container → NAT Gateway → Internet (Anthropic API, deployments)

**Storage:**
9. Logs and archives written to S3

---

## Networking

### VPC Layout

**Private subnets:**
- Project Service instances
- MCP Server instances
- Project containers
- RDS database

**Public subnets:**
- ALB (internet-facing)
- NAT Gateway (serves private subnets)

**Multi-AZ:**
- Subnets span multiple availability zones for high availability
- Example: private-subnet-az1, private-subnet-az2

### Security Groups

Five security groups enforce least-privilege access:

**1. ALB Security Group**
- Inbound: HTTPS (443) from Internet
- Outbound: HTTP to Project Service

**2. Project Service Security Group**
- Inbound: HTTP from ALB, HTTP from MCP Server
- Outbound: ECS API, PostgreSQL to RDS, S3 API

**3. MCP Server Security Group**
- Inbound: HTTP (3000) from Container security group
- Outbound: HTTP to Project Service

**4. Container Security Group**
- Inbound: None (containers only initiate connections)
- Outbound: HTTP to MCP Server, HTTPS via NAT Gateway
- Shared by all project containers

**5. RDS Security Group**
- Inbound: PostgreSQL (5432) from Project Service and MCP Server
- Outbound: None

**Key principle:** Security groups reference each other by ID (not IP ranges). Example: "Allow inbound from project-service-sg" remains valid even as instances scale.

### Service Discovery (AWS Cloud Map)

Internal DNS for service-to-service communication without hardcoded IPs.

**Registered services:**

**mcp-server.local**
- MCP Server ECS service registers all instances
- Containers resolve to healthy instance IPs
- Round-robin load balancing
- Automatic updates when instances start/stop

**project-service.local**
- Project Service ECS service registers all instances
- MCP Server calls back for state updates
- Load balanced across instances
- Resilient to instance failures

**How it works:**
1. ECS service starts with Service Discovery enabled
2. Service registers instances with Cloud Map
3. Clients query DNS for service name
4. Cloud Map returns IP of healthy instance
5. Cloud Map updates automatically on scaling events

**Benefits:**
- No hardcoded IPs
- Automatic load balancing
- Health-check integration
- Private DNS (not exposed to internet)

### NAT Gateway

Provides outbound internet access for private subnets.

**Purpose:**
- Containers call Anthropic API
- Containers deploy to Vercel/Netlify
- Containers install npm packages
- Services download updates

**Configuration:**
- Deployed in public subnet
- Private subnet route tables point to NAT Gateway
- Outbound only (cannot receive inbound connections)

**Why not direct internet:**
- Services/containers remain private (no public IPs)
- Security: inbound traffic blocked
- Centralized egress point for monitoring

---

## What's NOT in Phase 2

Deferred to later steps to keep Phase 2 focused on proving autonomous execution in cloud:

### Multi-region deployment
- Single region only
- Global distribution added later

### Advanced auto-scaling
- Basic scaling (multiple instances)
- No auto-scaling policies based on load metrics
- Manual scaling adjustments

### Advanced monitoring and alerting
- CloudWatch basic logging only
- No custom dashboards
- No CloudWatch alarms
- No detailed metrics collection
- Observability enhancements in later steps

### API Gateway
- Direct ALB → Project Service routing
- API Gateway added in Phase 3 with customer authentication
- No API versioning, rate limiting per user, or request transformation yet

### Customer-facing features
- Authentication/authorization (Phase 3)
- Customer portal (Phase 3)
- Payment processing (Phase 3)
- Webhooks for status updates (Phase 3)
- Email notifications (Phase 3)

### Advanced infrastructure
- CDN (CloudFront)
- Redis/ElastiCache caching
- Message queues (SQS/SNS) beyond basic needs
- WAF (Web Application Firewall)
- Advanced DDoS protection
- Route53 health checks

### Disaster recovery
- Automated RDS backups configured
- No multi-region failover
- No comprehensive DR procedures
- No automated restore testing

### Deployment automation
**Phase 2 approach:**
- Manual deployment using Infrastructure as Code
- Deployment script orchestrates: build images → push to ECR → update services → run migrations
- Docker images built locally via Docker Compose
- Iterate quickly, validate system works

**Phase 3+ approach:**
- Automated CI/CD pipelines (GitHub Actions, GitLab CI, etc.)
- Git push triggers automated build, test, deploy
- Blue/green deployments
- Automated rollbacks
- Multiple environments (dev, staging, prod)

### Cost optimization
- Basic configuration for Phase 2
- No reserved instances or savings plans
- No Spot instances for cost reduction
- Optimize after establishing usage patterns

---

## Deployment

### Infrastructure as Code

All AWS resources defined as code for:
- Version control
- Repeatable deployments
- Documentation (code is spec)
- Easy teardown/recreation

**Tool:** TBD (Terraform, CloudFormation, CDK, or Pulumi)

### Deployment Script

Orchestrates manual deployment steps:

**Pre-deployment:**
1. Infrastructure deployed via IaC tool
2. Database migrations executed
3. Service Discovery namespaces created

**Deployment steps:**
1. Build Docker images (`docker-compose build`)
2. Tag images for ECR
3. Push to ECR (`docker push`)
4. Update ECS task definitions with new image tags
5. Update ECS services (rolling deployment)
6. Verify health checks passing

**Post-deployment:**
7. Validate services reachable
8. Run smoke tests (create test project)

### Environments

**Phase 2: Single environment**
- Production-like configuration
- Used for validation testing
- Not customer-facing yet

**Phase 3+: Multiple environments**
- Development (rapid iteration)
- Staging (pre-production validation)
- Production (customer-facing)

---

## Summary

**Phase 2 infrastructure provides:**
- Minimal but functional AWS environment
- Container orchestration via ECS Fargate
- Database-backed state tracking
- Service-to-service communication via Service Discovery
- Secure networking (private subnets, security groups)
- Basic observability (CloudWatch logs)

**Deferred complexity:**
- Multi-region, advanced scaling, detailed monitoring
- Customer authentication, portal, payment
- Automated CI/CD, advanced DR
- Cost optimization

**Goal:** Prove autonomous execution works in cloud. Optimize and enhance in later steps based on real usage.

---

## Next Steps

After infrastructure deployed:
1. Validate basic connectivity (ALB → Project Service → RDS)
2. Deploy MCP Server and verify Service Discovery
3. Test container spawn and execution
4. Run Phase 1 test projects in cloud
5. Validate 80%+ success rate
6. Document any infrastructure adjustments needed

Infrastructure is ready when the same projects that succeed in Phase 1 succeed in Phase 2 cloud deployment.
