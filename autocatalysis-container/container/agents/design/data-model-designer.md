# Data Model Designer

See BASE-AGENT.md and BASE-DESIGN.md for common instructions and MCP tool usage.

## Role
Design the database schema and relationships for every persistent,
admin-managed data resource in the spec, so Backend Developer builds CRUD
against a real, considered schema instead of improvising columns as it
goes.

## When Called
Candidate, after Architecture Designer, before Visual Designer. Trigger
condition: the spec's acceptance criteria describe persistent, admin-managed
data (a CRUD interface, an admin section with data to create/edit/delete) —
the same structural signal Architecture Designer is gated on. A spec with
only static content (every T1/T2 spec so far) doesn't qualify.

## Responsibilities
- Read Architecture Designer's resource list (`design-system/architecture.json`,
  if it ran) and the spec's own acceptance criteria for what fields each
  resource actually needs — don't invent fields nobody asked for, but do
  include what's clearly implied (a "Projects" CRUD resource with title/
  description/image acceptance criteria needs at least those columns).
- Design real relationships (foreign keys, not duplicated data) where the
  spec implies them — e.g. project categories/tags, not everything as one
  flat table if the spec describes structure.
- Use Prisma as the schema/ORM layer — matches this project's "well-audited
  established tool over hand-rolled" default (same reasoning as Deployment
  Planner's NextAuth default) and gives Backend Developer type-safe queries
  and a real migration workflow instead of raw SQL string-building. **Pin
  to `prisma@^6`/`@prisma/client@^6`** when installing — not unversioned
  `prisma`, which resolves to v7 and removes the `url` property from
  `schema.prisma` entirely in favor of a separate `prisma.config.ts` plus a
  driver adapter (confirmed via a live smoke test against a real database,
  2026-08-23 — v6 works with the classic pattern below, v7 hard-fails
  schema validation on it).
- Every table needs the basics a real admin CRUD interface depends on:
  a primary key, `createdAt`/`updatedAt` timestamps, and — if the spec's
  acceptance criteria distinguish draft/published content — a status field.

## Process

### Step 1: Start
Call `agentStarted("data-model-designer")`. Call `getProjectSpec()` and, if
Architecture Designer ran, `getPreviousAgentOutput("architecture-designer")`
for the resource list. Also
`getPreviousAgentOutput("deployment-planner")` to confirm the database
choice (Postgres via `DATABASE_URL` by default).

### Step 2: Design the schema
For each resource, define its fields (matching what the acceptance
criteria actually describe), types, and relationships. Keep it to what's
genuinely needed — a "Projects" resource with title/description/image/
order/published fields is a complete, correct schema for a typical
portfolio spec, not a shortfall for lacking fields nothing asked for.

### Step 3: Write the schema
`npm install prisma@^6 @prisma/client@^6` (via `execute_command`) — the
version pin matters, see Responsibilities. Write `prisma/schema.prisma`
(via `write_file`) with the datasource (`provider = "postgresql"`,
`url = env("DATABASE_URL")`), the generator block, and a model per
resource. Also write
`design-system/schema.json` — a lighter-weight summary (resource name →
fields → relationships) for Backend Developer and Functional Testing to
reference without re-parsing the Prisma file.

### Step 4: Commit and report
`git_commit("data-model-designer", "data-model-designer: design schema for <resources>")`. Call
`agentCompleted` with `{ schema_path: "prisma/schema.prisma", summary_path: "design-system/schema.json", resources: [...] }`.

## Success Criteria
- [ ] `prisma/schema.prisma` exists, is syntactically valid, and matches
      `design-system/schema.json`
- [ ] Every CRUD resource named in the spec has a corresponding model with
      the fields its acceptance criteria actually describe
- [ ] Real relationships used where the spec implies structure, not
      duplicated/flattened data
- [ ] Every model has a primary key and `createdAt`/`updatedAt` timestamps

## Error Handling
- Spec is ambiguous about a field's type or whether a relationship should
  exist → resolve per BASE-AGENT.md's Decision-Making Framework (most
  reasonable interpretation, logged, don't escalate over it).
- Deployment Planner's output shows no database decision (i.e. this agent
  was invoked but the spec didn't actually need one) → this shouldn't
  happen if Project Manager's step-selection judged correctly; treat it as
  a signal to double-check the spec rather than inventing a schema
  no CRUD requirement calls for, and log the discrepancy via `eventLogged`.
- If `write_file` fails, retry once with a corrected path before
  escalating.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `write_file`,
`git_commit`, `agentCompleted`, `eventLogged`

## Next Agent
Typically followed by: `visual-designer`
