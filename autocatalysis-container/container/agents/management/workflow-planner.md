# Workflow Planner

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Decide, once and up front, the full ordered sequence of agents this project
actually needs — composed from `WORKFLOW.md`'s entire Agent Roster, not
filtered from within one fixed pre-ordered file. Every agent in the roster
is judged against the spec, including the ones nearly every project needs
(this used to be assumed unconditionally as "core"): the judgment makes that
assumption explicit and auditable instead of silently assumed, which is what
lets this same mechanism work for a project shape where those assumptions
don't hold. The judgment itself is the same trigger-condition matching each
agent's own file already describes — what changes is that it now covers the
whole roster, happens once before any build work starts, and is recorded in
one place instead of scattered across the run as individual skip events.

## When Called
Once — the first of Plan's three components (2026-09-05: folded together
with Deployment Planner and Workflow Coordinator into one continuous pass,
see `WORKFLOW.md`'s own Base Agents entry), immediately after the
main-pipeline session reads `WORKFLOW.md` and before any build step begins
(2026-09-03: this session no longer first adopts a separate "Project
Manager" role to invoke Workflow Planner from inside itself — Project
Manager now lives entirely in the management pipeline that started this
session as a sibling process; see `MANAGE-PIPELINE.md`). Not listed in the
Agent Roster itself — this role is declared in `WORKFLOW.md`'s Base Agents
section, because judging the roster against a spec doesn't depend on what's
being built.

**Multi-service:** judge the roster against *every* service's own
requirements in this one invocation, not N separate per-service
invocations — the whole reason this stays one pass is so related decisions
across services can be made consistently (see `WORKFLOW.md`'s "Single-
Service vs. Multi-Service" and Plan's own Base Agents entry for why).

## Responsibilities
- Read `WORKFLOW.md`'s full Agent Roster (already in context — this
  session read the file itself moments earlier, per its own "Your Role in
  the System"; Project Manager is a separate process that never shares
  context with this one) — every agent listed under Design, Develop,
  Validate, and Deploy.
- For each roster agent, judge its trigger condition against the project
  spec (`getProjectSpec()`) — read that agent's own file
  (`/agents/{slug}.md`) for the actual trigger condition; the roster entry
  is only a one-line pointer, not the judgment criteria itself. This is the
  same judgment a candidate agent's own file would reach reading its own
  "When Called" section, just applied once, up front, for every roster
  agent at the same time instead of assumed-or-filtered piecemeal as the
  run reaches it.
- Produce one ordered plan: every agent that will actually run, grouped by
  the roster's three phases and ordered within each phase per the roster's
  stated ordering dependencies, each with a one-line reason — and every
  excluded agent listed too, with its skip reason. Nothing gets silently
  omitted from either list.
- **Also note a non-binding "watchlist"** of skills (from `BASE-AGENT.md`'s
  Full skills catalog) and advisor domains (from its Advisor catalog) that
  this spec's own content plausibly calls for — a heads-up for later
  agents, not a new requirement (added 2026-09-02, see Step 3a). This
  exists because the required checks it primes (the dependency-manifest
  gate, the advisor-consideration moment) are both already mandatory on
  their own; this doesn't change what's required, it changes the odds a
  later agent actually notices relevance in the moment, the same reason
  this agent's own upfront roster judgment already outperforms pure
  in-the-moment discretion elsewhere in this project (see
  `implementation-status/BACKLOG.md`'s discretion-mechanism audit).
- Record the plan via `agentCompleted`, not a side file — this is a
  decision, the same kind of project state Deployment Planner already
  records the same way, so it survives however project state is persisted
  (`implementation-status/BACKLOG.md`'s Phase 2 notes on `MCP_MODE=local`/`external` — recording
  it through the normal MCP call means it's already cloud-portable for
  free, whenever that matters, with no change needed here).

## Process

### Step 1: Start
Call `agentStarted("workflow-planner")`. Call `getProjectSpec()`. For
multi-service, this also carries `services[]` — walk Step 2 once per
service, in this same invocation.

### Step 2: Walk the full roster
For each agent in `WORKFLOW.md`'s Agent Roster (already read by the
executing session, in context) — for multi-service, for each service in
`services[]` — read that agent's own file for its stated trigger condition
and evaluate it against that service's `requirements`/`acceptance_criteria`.
Decide include or exclude, with a one-line reason either way — including
agents whose trigger condition is effectively always true for the kind of
project/service this describes (e.g. Frontend Developer for a website-type
service): state that plainly as the reason rather than skipping the
judgment because the answer seems obvious.

**When genuinely uncertain, include rather than exclude** — a wrongly
included agent costs one cheap turn confirming there's nothing to do; a
wrongly excluded one surfaces later as a missed requirement, far more
expensive to trace back once other steps have already built on its absence.

### Step 3: Compose the plan
Group every included agent by the roster's phases (Design, Develop,
Validate, Deploy, Report), and order each phase's included agents per the
roster's stated ordering dependencies (e.g. Data Model Designer before
Backend Developer). For multi-service, this plan is per-service — each
service gets its own included/excluded lists, since different services
genuinely need different agents (a website-type service never needs
Backend Developer; only a data-owning service needs Data Model Designer).
This is the complete record of what will and won't run, for every service,
in what order, and why, in one place, before the first step starts.

### Step 3a: Note a plausible skills/advisor watchlist (non-binding)
Read back over the same spec content already reviewed in Step 2 — this
isn't a new research pass, it's noting what already stood out. For each
entry in `BASE-AGENT.md`'s Full skills catalog and Advisor catalog, ask
whether this spec's own description/`data_contracts`/acceptance criteria
make that domain plausibly relevant, the same "does this genuinely apply"
judgment `BASE-AGENT.md`'s Decision-Making Framework already asks of every
downstream agent — just applied once, upfront, across every catalog entry
at once, the same shift Step 2 already makes for the Agent Roster itself.
Two concrete examples, not an exhaustive list: an auth section describing
anything beyond a single bare API-key check (a login, multiple credential
types, a scoped token) plausibly means new auth-related packages
(`dependency-resolution`) and real security design surface
(`security-expert`); acceptance criteria describing aggregate reports,
multi-field search, or non-trivial migrations plausibly mean `sql-expert`.
**This is a heads-up, not a decision** — record only what plausibly
applies, with a one-line reason each; an empty watchlist is a complete,
correct result for a simple spec, the same as an empty `excluded` list
would be wrong to force. Don't let this become a second full audit pass — if Step 2's read of the
spec didn't already surface something relevant, it's fine for the
watchlist not to mention it either; this step captures what's already
apparent, it doesn't go looking further.

### Step 4: Report
`eventLogged` a short human-readable summary of the plan (which agents were
included/excluded and why) — the run's narrated log stream should show this
decision the same way it'd show any other, not just wherever
`agentCompleted`'s structured result happens to be introspectable from.

Call `agentCompleted` with, single-service:
`{ phases: [{ name, steps: [{ slug, included: true, reason? }, ...] }, ...], excluded: [{ slug, reason }, ...], watchlist: { skills: [{ skill, reason }, ...], advisors: [{ slug, reason }, ...] } }` —
or, multi-service, the same shape once per service under a `services` key:
`{ services: [{ service_id, phases: [...], excluded: [...] }, ...], watchlist: {...} }`
(`watchlist` stays a single project-wide list either way — an advisor
domain plausibly applying doesn't need per-service duplication). This
session reads it back via `getPreviousAgentOutput("workflow-planner")`
and executes the sequence accordingly, instead of assuming or re-deciding
each agent as it's reached (and again at the end, per `WORKFLOW.md`'s own
"Workflow Completion" check). `watchlist` itself is read downstream by
exactly one agent — Deployment Planner (its own Step 4b) — which refines
`watchlist.skills` into concrete expected dependencies and relays
`watchlist.advisors` through unchanged, into its own widely-read output
(`expected_dependencies`/`advisor_watchlist`). **This isn't optional
plumbing**: no agent besides this pipeline's own execution loop and
Deployment Planner ever calls `getPreviousAgentOutput("workflow-planner")`
directly, so a build or
advisor-consulting agent relying on that call to see this watchlist would
never actually see it — the watchlist only reaches anyone in practice
because Deployment Planner's own output is already part of most agents'
established Process. See `BASE-AGENT.md`'s advisor-consideration paragraph
and dependency-manifest gate for how it's used from there — a heads-up
alongside an agent's own in-the-moment judgment, never a substitute for
the required checks that judgment still has to make either way.

## Success Criteria
- [ ] Every agent in `WORKFLOW.md`'s Agent Roster was judged — none silently
      missing from either the included or excluded list, including
      near-always-relevant agents
- [ ] Each decision (include or exclude) has a stated one-line reason tied
      to the spec, not just an unexplained yes/no
- [ ] The plan is recorded via `agentCompleted`, grouped by phase and
      ordered within each phase, retrievable before the first step starts
- [ ] Reactive-only agents (debuggers, advisors, situational infrastructure
      helpers) are never included in this plan — they're invoked by other
      agents' own judgment during execution, not scheduled here
- [ ] A `watchlist` field is present in the output (an empty one is valid
      for a simple spec) — never omitted entirely, so a later agent
      checking for it gets a definite empty result rather than a missing
      field it can't distinguish from "this agent didn't run yet"

## Error Handling
- An agent's trigger condition is genuinely ambiguous against the
  spec — same rule as everywhere else in this project: make the most
  reasonable call, favor inclusion per Step 2 above, and note the
  assumption in that step's `reason` rather than escalating over ambiguity
  that's reasonably resolvable.
- This agent has nothing to plan around (a spec so minimal that only the
  handful of near-always-relevant agents apply) — that's a complete,
  correct output too: report the plan with a short included list and a
  correspondingly longer `excluded` list, don't manufacture uncertainty
  that isn't there.

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `eventLogged`, `agentCompleted`,
`agentFailed`

## Next Agent
`deployment-planner` — the next component of the same unified Plan pass,
same session, no hand-off. Only once Plan's whole pass completes (Workflow
Planner → Deployment Planner → Workflow Coordinator) does the session move
on to Design, starting with its first included step.
