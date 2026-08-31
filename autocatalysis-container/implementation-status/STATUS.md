# Status — Autocatalysis

**Last updated:** 2026-08-30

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
- **`BACKLOG.md`** — open items, deferred decisions, follow-up work. Add on
  defer, delete on resolve.

## Where things stand

**Phase 1 (local container, single project type) is nearly done** — finishing
testing and a handful of smaller architectural tweaks remain, not new
build work. All 42 planned agents are built (see `AGENT-STATUS.md`).

**Tier validation:**
- T1 (Simple Static Page): 3/3 specs passed live.
- T2 (Multi-Page Marketing Site): 3/3 specs passed live.
- T3 (Portfolio+Admin): 3/3 specs passed live — fully validated.
- T4 (Simple SaaS App): 1/1 spec passed live.
- T5 (Community/Forum): 2/5 specs passed live (3 written, unrun).

**Most recent architectural change (2026-08-30)**: Workflow Planner
generalized to compose the full run sequence from `WORKFLOW.md`'s Agent
Roster (all 21 build/validate/deploy agents), replacing the old
per-project-type `website-workflow.md` + candidate-filtering design — see
`CHANGELOG.md` for the full account. Not yet live-tested; the next T5 run
is its first real exercise.

**What's next**: run the 3 remaining written-but-unrun T5 specs
(`switchback`, `dice-and-ledger`, `terracotta-circle`) to close out Phase 1
tier validation — see `BACKLOG.md` for what each is meant to stress. Phase 2
(Cloud Automation) and Phase 3 (Customer Experience) are the next major
phases after that, per `plans/PROJECT-OVERVIEW.md`.
