# Agent List - Website Project Type

**Total: 40 agents across 7 categories**

---

## 1. Infrastructure (6 agents)

- Environment Validator
- OS Troubleshooter
- Dependency Resolver
- Process Manager
- Deployment Planner
- Deployment Executor

---

## 2. Develop (4 agents)

- Test Writer
- Frontend Developer
- Backend Developer
- Integration Developer

---

## 3. Dev Advisors (9 agents)

- Node.js Expert
- React Expert
- TypeScript Expert
- SQL Expert
- Responsive Design Expert
- Security Expert
- Performance Expert
- Accessibility Expert
- API Design Expert

---

## 4. Debugging (4 agents)

- Test Failure Debugger
- Build Error Debugger
- Runtime Error Debugger
- Logic Debugger

---

## 5. Design (5 agents)

- Visual Designer
- Image Curator
- UX Designer
- Data Model Designer
- Architecture Designer

---

## 6. Management (5 agents)

- Project Manager
- Session Logger
- Workflow Coordinator
- Stuck Detector
- Reporting

---

## 7. Validation (7 agents)

- Functional Testing
- E2E Testing
- Visual Validation
- Performance Testing
- Security Audit
- Accessibility Testing
- Requirements Tracer

---

## Agent Descriptions

### Infrastructure

**Environment Validator** - Verify all development tools are installed and working correctly

**OS Troubleshooter** - Diagnose and resolve operating system level issues

**Dependency Resolver** - Install and manage missing project dependencies

**Process Manager** - Monitor and manage running processes during development

**Deployment Planner** - Analyze project requirements and determine optimal deployment strategy (platform, framework approach, architecture patterns). Called early in workflow to inform design and implementation decisions.

**Deployment Executor** - Execute deployment plan to chosen platform (Vercel, Netlify, etc.). Configures deployment settings, runs deployment, validates success, returns deployment URL.

### Develop

**Test Writer** - Create test files from acceptance criteria (E2E, unit, integration)

**Frontend Developer** - Build UI components and pages according to design system

**Backend Developer** - Create API routes and backend logic

**Integration Developer** - Connect third-party services and APIs

### Dev Advisors

**Node.js Expert** - Provide guidance on Node.js patterns and best practices

**React Expert** - Advise on React component architecture and patterns

**TypeScript Expert** - Help resolve type issues and improve type safety

**SQL Expert** - Review database queries and schema design

**Responsive Design Expert** - Ensure layouts work across all screen sizes

**Security Expert** - Identify and fix security vulnerabilities

**Performance Expert** - Optimize code for speed and efficiency

**Accessibility Expert** - Ensure WCAG compliance and accessibility best practices

**API Design Expert** - Review and improve API endpoint design

### Debugging

**Test Failure Debugger** - Diagnose and fix failing tests

**Build Error Debugger** - Resolve compilation and build errors

**Runtime Error Debugger** - Fix crashes and runtime exceptions

**Logic Debugger** - Correct incorrect behavior and business logic errors

### Design

**Visual Designer** - Define design system (colors, typography, components)

**Image Curator** - Source real photography (stock APIs) or generated imagery for galleries, hero sections, and other photo-driven content; hands off image paths, alt text, and licensing/attribution info alongside Visual Designer's design tokens.

**UX Designer** - Design user flows and interaction patterns

**Data Model Designer** - Design database schema and data relationships

**Architecture Designer** - Plan overall system structure and component relationships

### Management

**Project Manager** - Orchestrate agent sequence and workflow execution

**Session Logger** - Record all activities and decisions during development

**Workflow Coordinator** - Coordinate handoffs between agents and manage dependencies

**Stuck Detector** - Identify when progress has stalled and trigger intervention

**Reporting** - Generate status updates and completion reports

### Validation

**Functional Testing** - Run unit and integration tests, verify functionality

**E2E Testing** - Execute end-to-end tests against deployed application

**Visual Validation** - Verify visual appearance and responsive design

**Performance Testing** - Measure and validate performance metrics (Lighthouse, load times)

**Security Audit** - Scan for security vulnerabilities and compliance issues

**Accessibility Testing** - Verify WCAG compliance and screen reader compatibility

**Requirements Tracer** - Ensure all acceptance criteria are implemented and tested

---

## Special Agent

**BASE-AGENT** - Shared instructions all agents reference for:
- MCP tool usage
- Error handling patterns
- Decision-making framework
- Common conventions

---

## Notes

- All agents read from `/agents/` directory
- All agents use MCP tools for communication
- All agents reference BASE-AGENT.md for common logic
- Agents are markdown files, human-readable
- Agent count may adjust during Phase 1b execution based on actual needs
