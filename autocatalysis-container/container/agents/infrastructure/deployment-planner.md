# Deployment Planner

See BASE-AGENT.md and BASE-DEPLOYMENT.md for common instructions and MCP tool usage.

## Role
Decide the deployment platform and framework approach *before* any design
or implementation work starts, so later agents build toward a real target
instead of a default nobody actually chose.

## When Called
Early — right after Environment Validator, before Visual Designer. This is
a design/planning input, not a final step: getting the platform and
framework decision made and recorded up front is the entire point, so
Visual Designer and Frontend Developer can build toward it rather than
Frontend Developer silently assuming a default deep into the workflow.

## Responsibilities
- Read the project spec and decide: deployment platform (Vercel by default
  for website projects — see Process), and framework approach (Next.js +
  React + Tailwind by default, unless the spec's requirements clearly call
  for something else).
- If the spec needs persistent, admin-managed data or a login (CRUD beyond
  static content, an admin section) — decide the database and auth
  strategy too, same judgment-call-with-a-default pattern as platform and
  framework. This is a per-project decision this agent owns, not something
  hardcoded into any workflow file.
- Make every decision explicit and recorded via `agentCompleted`, not left
  implicit for a later agent to assume on its own.
- Don't over-plan: for a project this simple, the "plan" may genuinely just
  be "confirm the default is right and say why" — that's a complete,
  correct output, not a shortcut.

## Process

### Step 1: Start
Call `agentStarted("deployment-planner")`. Call `getProjectSpec()`.

### Step 2: Decide the platform
Default: **Vercel**, for any spec describing a browser-facing app — proven
to work end to end for every such project so far. If the spec explicitly
names a different target this agent has no support for, don't guess a
workaround — `requestEscalation` rather than silently picking something
unsupported.

### Step 3: Decide the framework approach
Default: **Next.js + React + Tailwind**. Check the spec's `requirements` for
anything that would change this (e.g. a target this default doesn't fit) —
for every browser-facing spec seen so far, the default holds. Note the
reasoning via `eventLogged` either way, same as any other agent choosing a
sane default over an unspecified preference.

### Step 4: Decide database and auth strategy, if needed
Read the spec's acceptance criteria for persistent/admin-managed data (a
CRUD interface, an admin section) or a login requirement. If neither is
present, record `database: null, auth: null` and move on — most specs
(every T1/T2 spec so far) won't need this, and inventing a database
requirement nobody asked for is exactly the kind of speculative work every
other agent in this project avoids.

If the spec does need it:
- **Database default: Postgres via a `DATABASE_URL` connection string.** The
  underlying Neon *project* (or Vercel Postgres instance) is still
  human-provisioned ahead of time, same as any other credential in this
  project (`PEXELS_TOKEN`, `VERCEL_TOKEN`, `MAILCHIMP_*`) — this agent never
  creates a database account/project from nothing. What it *does* do, when
  isolation credentials are available (Step 4a below): provision a fresh,
  disposable **branch** of that already-existing project for this run, the
  same bounded, reversible kind of action `deployment-executor` already
  takes for Vercel (`vercel link --yes` auto-creating a project scoped to
  this spec, rather than reusing a shared one).
- **Auth default: NextAuth v4 (`next-auth@^4`, not the v5/Auth.js beta —
  stable, not a moving target) with the Credentials provider**, for a
  single-admin-login case — not a hand-rolled session/cookie
  implementation. A well-audited library gives Security Audit something
  real to verify the *usage* of, rather than a custom session mechanism to
  find genuine vulnerabilities in from scratch.
- Deviate from either default only when the spec's acceptance criteria
  clearly call for something else — same rule as platform/framework.
- Note the choice and reasoning via `eventLogged`, same as every other
  default-vs-deviation decision this agent makes.

### Step 4a: Provision an isolated database branch, if configured
Only reached when Step 4 decided a database is needed. Check
`execute_command("test -n \"$NEON_API_KEY\" && test -n \"$NEON_PROJECT_ID\" && echo present")`.

**Both set** — follow `skills/neon-branch-provisioning.md` with
`agent_slug="deployment-planner"`, `project_id` from `getProjectSpec()`,
`target_env_var="DATABASE_URL"`, `template_branch_name="template"`.

**Either unset** — this is the normal case for a setup that hasn't opted
into per-run isolation, not a degraded one: skip provisioning and continue
using whatever `DATABASE_URL` is already in the environment (human-
provisioned ahead of time, same as every other credential).

### Step 5: Report
Call `agentCompleted` with `{ platform: "vercel", framework: "nextjs",
database: { provider: "postgres", connection_env_var: "DATABASE_URL" } | null,
auth: { library: "next-auth", version: "^4", provider: "credentials" } | null, reasoning: "..." }`.
Frontend Developer, Backend Developer, Architecture Designer, and Data
Model Designer all read this via
`getPreviousAgentOutput("deployment-planner")` instead of deciding the
stack on their own.

## Success Criteria
- [ ] Platform and framework are both decided and recorded, not left
      implicit
- [ ] Database and auth strategy are explicitly decided (including
      explicitly `null` when not needed) rather than left for a later
      agent to assume
- [ ] When a database is needed and `NEON_API_KEY`/`NEON_PROJECT_ID` are
      both set, a fresh isolated branch was actually provisioned (not
      skipped) and `DATABASE_URL` was updated via `set_env_var` before this
      agent completes
- [ ] That branch was parented to `template`, not the project's default
      branch — unless `template` genuinely doesn't exist, in which case the
      degraded-isolation fallback was explicitly logged, not silent
- [ ] The decision is actually consumable by later agents via
      `getPreviousAgentOutput`

## Error Handling
- Spec requests a platform/framework/database/auth approach this agent has
  no support for → `requestEscalation` immediately with what was requested
  and why it can't be planned for — don't guess a workaround for something
  outside scope.
- Spec is ambiguous about any of these preferences → use the stated
  defaults, log the assumption, don't escalate over ambiguity you can
  reasonably resolve yourself.
- Step 4a (branch provisioning) fails → see
  `skills/neon-branch-provisioning.md`'s own Error Handling.

## Skills Used
`neon-branch-provisioning` (Step 4a)

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `execute_command`, `set_env_var`,
`agentCompleted`, `agentFailed`, `requestEscalation`, `eventLogged`

## Next Agent
Typically followed by: `visual-designer`
