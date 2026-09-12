# Status — Autocatalysis

**Last updated:** 2026-09-12 (dead-architecture cleanup, post Phase-1-complete)

Current-state snapshot, kept short and edited in place (never appended to —
that's what `CHANGELOG.md` is for). Start here.

## This folder

Split out of a single 1300+ line `IMPLEMENTATION-STATUS.md` (2026-08-30),
once it had grown into a tangle of living reference and dated journal in
one file:

- **`STATUS.md`** (this file) — current snapshot, what's true right now.
- **`AGENT-STATUS.md`** — the 42-agent build/tier-validation table and the
  reasoning behind each tier assignment. Not to be confused with
  `container/workflows/WORKFLOW.md`'s own "Agent Roster" section, which is
  about runtime execution order, not build status.
- **`CHANGELOG.md`** — the dated, append-only history: what got built,
  found, and fixed, session by session, 2026-08-21 onward.
- **`PRIORITIES.md`** (added 2026-09-03) — a short, ranked pointer list into
  `BACKLOG.md` for which open item to reach for next. Not a duplicate of
  `BACKLOG.md`'s content, and not a full re-ranking of everything in it —
  see its own opening note for scope.

**`BACKLOG.md`** (open items, deferred decisions, follow-up work; add on
defer, delete on resolve) moved to `plans/phase-1/BACKLOG.md` (2026-09-12)
— it tracks Phase 1's own open work specifically, so it now lives
alongside Phase 1's planning docs rather than this folder's build/session
history.

## Where things stand

**Phase 1 (local, container-based autonomous development) is complete.**
Every original Phase 1 success criterion from `plans/PROJECT-OVERVIEW.md`
— an 80%+ autonomous success rate, code quality that actually meets
standards, each project-type category proven at least once — has now been
met with real, live evidence. The capstone: a genuine 3-service
multi-service build (`quickdesk` — a backend API, a staff dashboard, and a
public site, each its own deployed service with a real cross-service
dependency on the backend's live URL), built and deployed fully
autonomously, then independently re-verified. 44 agents are built (see
`AGENT-STATUS.md` for the full roster and per-tier reasoning).

**Tier validation, all 7 tiers:**
- T1 (Simple Static Page) through T6 (Backend-only microservice): every
  written spec has passed live — see `AGENT-STATUS.md` for the full
  per-tier table and history.
- T7 (Multi-service): the `quickdesk` spec (3 real services, one real
  cross-service dependency) passed live multiple times across three
  different execution-model variants — see below.

**T7's execution model, tried three ways (2026-09-04 → 09-12), settled by
real cost data rather than argument:**

1. **Singular-pipeline** — one continuous session plays every role,
   dispatching per-service work as real sibling processes only for the
   Validate phase's independent batch. This is the version that won on
   cost and reliability every time it's been measured against an
   alternative, and is now the only architecture in the codebase — see
   below.
2. **Dual-pipeline** — a separate management session supervised the whole
   build as its own sibling process. Real, measured coordinator overhead
   ($23.53 of $44.96 total on one comparable run) exceeded the cost of
   every actual unit of distributed work combined.
3. **Subagent-dispatch** — a new `dispatch_group` MCP tool replaced the
   old hand-rolled, one-LLM-turn-per-poll `execute_command` dispatch
   pattern with an internal wait, verified end to end against a real
   container. It fixed the specific inefficiency in (2) — but still lost
   to (1) on the same live comparison: $31.74 across 2 real interruptions
   and one escalation, without finishing, versus $29.61 for (1) to fully
   complete and deploy all 3 services.

**Cleanup pass, 2026-09-12, same conclusion acted on in the codebase, not
just in this file.** `MANAGE-PIPELINE.md` and `agents/management/
project-manager.md` are deleted (previously kept only for cross-branch
diffing). `WORKFLOW.md`, `stuck-detector.md`, `workflow-planner.md`,
`workflow-coordinator.md`, `reporting.md`, `functional-testing.md`,
`parallel-agent-dispatch.md`, and `BASE-AGENT.md` are rewritten to
describe only the one-session architecture — no dual-pipeline/management-
pipeline comparisons or dated incident narrative left in agent-facing
prompt/skill files (that history stays in `BACKLOG.md`/`CHANGELOG.md`
instead). One real bug found and fixed along the way: `stuck-detector.md`'s
body still described being invoked by the now-dead management pipeline
even though its own header already said "self-invoked." `master` is fast-
forwarded to this state (no longer carries the dual-pipeline code at all).

**One real capability gap surfaced by this cleanup, not yet closed**:
`stuck-detector.md`'s self-invoked design can't detect a genuinely dead or
frozen session — only in-progress patterns (recurrence/oscillation/non-
convergence) while the session is still alive and cycling through its own
checkpoints. That's exactly the failure mode the original management/
main-pipeline split (item 3 above) was built to catch from outside. See
`BACKLOG.md`'s "Stuck Detector gap on the singular-pipeline branch" entry.

**What's next: Phase 2 (Cloud Automation).** Phase 1's actual goal — prove
autonomous development works, cheaply and reliably enough to build a
business on — is met. What's left before Phase 2 can start for real is
infrastructure this project doesn't control the timeline for (cloud
hosting, a multi-tenant MCP server, running many containers
concurrently). Until then, work continues refining Phase 1's own
architecture rather than sitting idle: the container-per-service design
and its frontloaded spec-decomposition prerequisite (`BACKLOG.md`,
"Surfaced by the T7/subagent-dispatch work") are the concrete next steps —
see `PRIORITIES.md` for the current order.
