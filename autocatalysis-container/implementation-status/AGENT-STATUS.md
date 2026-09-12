# Agent Status — Autocatalysis

**Last updated:** 2026-09-03 (added Code Review, then Customer Report;
other 2026-09 additions — `deployment-validator`'s multi-target loop,
`neon-project-provisioning` — not yet reconciled into this table's
counts/prose below)

Current build/tier-validation reference for all 44 agents in
`container/agents/`. Split out from the old monolithic
`IMPLEMENTATION-STATUS.md` (2026-08-30). For the dated history behind these
numbers, see `CHANGELOG.md` in this same folder; for open items, see
`BACKLOG.md`.

**This is a different "roster" from `container/workflows/WORKFLOW.md`'s
Agent Roster** — that one describes runtime execution composition (which
agents run, in what order, for a given project); this one tracks build and
tier-validation status (which agents exist, and at what tier they've
actually been exercised live). Don't confuse the two.

---

## What T1–T5 means

Each agent below carries a tier tag: **T1–T5**, the tier
(`plans/phase-1/testing-plan.md`'s 5 test projects — T1 Simple Static Page,
T2 Multi-Page Marketing Site, T3 Portfolio+Admin, T4 Simple SaaS App, T5
Community/Forum) where that agent's role is genuinely likely to get
*exercised*, not just where it's technically possible to build it. Not the
same thing as `specs/tier-0-smoke-test/` vs. `specs/tier-1-simple-static-page/`
— that's a split *within* T1 (a minimal pipeline sanity check vs. specs
meant to actually exercise T1's agent roster), not a 6th entry in this
5-tier ladder.

Tier assignments were revised more than once as understanding improved (see
`CHANGELOG.md`, "2026-08-22: tier assignment revisions") — what's below is
the current, settled assignment, not the original guess.

**Build methodology, standing since 2026-08-23**: build the planned roster
for a tier up front, wire it into the workflow, and let real runs (which
candidates actually get invoked, which stay permanently skipped) tell you
whether the planning judgment was right — rather than waiting for
encountered need agent-by-agent. See `CHANGELOG.md`, "T3, 2026-08-23," for
the reasoning behind adopting this.

---

## Roster (44 of 42 planned agents built)

44, not the original 40 — `Deployment Validator`, `Workflow Planner`,
`Code Review`, and `Customer Report` are additions beyond
`plans/phase-1/AGENT-LIST.md`'s original roster, built against real,
encountered need (see `CHANGELOG.md`). ✅ = built
(`container/agents/{path}.md` exists). Update this table whenever an agent
is added.

Current spread: **T1: 11, T2: 6, T3: 7, T4: 3, T5: 17** (14 build-tier
agents + Workflow Planner + Code Review + Customer Report).

| Category (planned)     |                            |                               |                             |                            |                          |                        |                          |                   |                        |
|------------------------|----------------------------|-------------------------------|-----------------------------|----------------------------|--------------------------|------------------------|--------------------------|-------------------|------------------------|
| **Infrastructure (7)** | Environment Validator T1 ✅ | Deployment Planner T1 ✅       | Deployment Executor T1 ✅    | Deployment Validator T3 ✅ | Dependency Resolver T5 ✅       | OS Troubleshooter T5 ✅ | Process Manager T5 ✅ |                   |                        |
| **Develop (4)**        | Test Writer T1 ✅           | Frontend Developer T1 ✅       | Integration Developer T2 ✅  | Backend Developer T3 ✅     |                          |                        |                          |                   |                        |
| **Dev Advisors (9)**   | Performance Expert T5 ✅    | Responsive Design Expert T5 ✅ | Accessibility Expert T5 ✅   | Node.js Expert T5 ✅        | Security Expert T5 ✅     | SQL Expert T5 ✅        | API Design Expert T5 ✅   | React Expert T5 ✅ | TypeScript Expert T5 ✅ |
| **Debugging (4)**      | Test Failure Debugger T1 ✅ | Build Error Debugger T1 ✅     | Runtime Error Debugger T2 ✅ | Logic Debugger T3 ✅        |                          |                        |                          |                   |                        |
| **Design (5)**         | Visual Designer T1 ✅       | Image Curator T2 ✅            | UX Designer T2 ✅              | Data Model Designer T3 ✅    | Architecture Designer T3 ✅ |                        |                          |                   |                        |
| **Management (7)**     | Project Manager T1 ✅       | Workflow Planner T5 ✅      | Session Logger T4 ✅      | Workflow Coordinator T4 ✅   | Stuck Detector T4 ✅        | Reporting T5 ✅         | Customer Report T5 ✅    |                   |                        |
| **Validation (8)**     | E2E Testing T1 ✅           | Performance Testing T1 ✅      | Visual Validation T2 ✅      | Accessibility Testing T2 ✅ | Functional Testing T3 ✅  | Security Audit T3 ✅    | Requirements Tracer T5 ✅ | Code Review T5 ✅ |                        |

---

## Why the roster is shaped this way

**T5 agents:** `Dependency Resolver`, `OS Troubleshooter`, `Process
Manager`, `Reporting`, `Requirements Tracer` — none of these have been
needed *in-workflow* even once so far (the one real OS-level issue hit so
far, the `apt-get`/`needrestart` hang, was fixed externally in the
`Dockerfile`, not by an agent), so pushing them to the tier with the most
moving parts gives them the best real chance of actually triggering, rather
than sitting unused at T1 (or, for `Process Manager`, T2) indefinitely.
`Process Manager` is a step further than the other four: monitoring/managing
a running process (a hung dev server, a runaway build) is a distinct
failure mode from `Project Manager`'s workflow-orchestration "stuck
detection" (which requires the acting session to still be alive and
reasoning) — and unlike the other T5 agents, it has *no* spec-level trigger
at all, since it's about the build process, not site content.
`execute_command`'s lack of a general timeout (see `BACKLOG.md`) remains
the concrete open gap it would eventually close. **Plus all 9 Dev
Advisors** — built 2026-08-24, but zero references to any advisor anywhere
in a workflow file, and zero live invocations, since consulting one is a
judgment call at another agent's discretion (no fixed trigger — see
`BASE-AGENT.md`), so there's no spec design that can force their use, only
increase the odds a relevant situation comes up.

**Closer judgment calls, worth a second opinion:**
- `Backend Developer` → T3, not T1, even though `frontend-developer` already
  writes real server-side code at T1 (a single `/api/contact` route). The
  call: a single route folded into Frontend Developer's own work doesn't
  yet justify a *separate* agent; real CRUD + database access at T3 is
  where the concerns genuinely diverge.
- `Integration Developer` → T2, not T1, on the reasoning that a marketing
  site's newsletter signup / analytics embeds are a more natural first real
  integration than completing T1's already-present (but unconfigured) email
  hook — but that hook could just as easily justify T1 if a spec variant
  had real email credentials.
- `Session Logger` / `Workflow Coordinator` / `Stuck Detector` → T4, on the
  reasoning that dedicated coordination/logging discipline only earns its
  keep once a workflow is complex enough (more steps, more branches, longer
  sessions) that ad-hoc `eventLogged` calls plus one Claude session aren't
  enough. `Reporting` pushed one further, to T5, since a genuinely
  comprehensive final report matters most at max complexity. All four are
  genuinely arguable as tier-agnostic and buildable any time.
- `Image Curator` → T2 (built and first exercised there), matching
  `plans/phase-1/testing-plan.md`'s explicit "Image galleries" requirement
  for the Multi-Page Marketing Site test project. T1's own results were the
  clearest early signal it was needed soon: every T1 spec shipped with no
  real imagery, and `photography-studio` — an image-forward business by
  definition — was the one visibly weak spot across all 3 T1 runs.
  Considered folding a single hero/background image pick into `Visual
  Designer`'s existing scope instead of building a dedicated agent —
  rejected: once `Image Curator` exists, every image need should route
  through it, a single hero image included, rather than splitting sourcing
  logic across two agents for no real benefit.

---

## Current live-validation status, by tier

- **T1 (Simple Static Page)**: fully built (11/11) and validated live — all
  3 specs passed (`artisan-bakery`, `fitness-studio`, `photography-studio`).
- **T2 (Multi-Page Marketing Site)**: fully built (6/6) and validated
  live — all 3 specs passed (`aperture-photography-studio`,
  `riverbend-conservation-trust`, `marrow-and-vine-bistro`).
- **T3 (Portfolio+Admin)**: fully built (7/7); 3/3 specs passed live
  (`aldercrest-design-studio`, `marlowe-finch-law-partners`,
  `salt-and-ember-supper-club`, all by 2026-08-24) — T3 is fully validated.
- **T4 (Simple SaaS App)**: fully built (3/3); 1 of 1 spec passed live
  (`basecairn`).
- **T5 (Community/Forum)**: fully built (15/15, including Workflow
  Planner); 2 of 5 specs passed live (`grainline`, `patchbay-collective`).
  `switchback`, `dice-and-ledger`, `terracotta-circle` not yet run.

`Runtime Error Debugger` and `Logic Debugger` remain unexercised in any
live run so far — no genuine runtime crash or pure logic-vs-requirement bug
has occurred yet that wasn't self-resolved by the building agent.

What to build/run next is generally: whatever the current test tier
actually needs (see `container-tests/TEST-LOG.md` and `BACKLOG.md`),
informed by this table — not dictated by it in isolation.
