# Status — Autocatalysis

**Last updated:** 2026-09-02 (Backstop run)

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
- **`PRIORITIES.md`** (added 2026-09-03) — a short, ranked pointer list into
  `BACKLOG.md` for which open item to reach for next. Not a duplicate of
  `BACKLOG.md`'s content, and not a full re-ranking of everything in it —
  see its own opening note for scope.

## Where things stand

**Phase 1 (local container, single project type) tier validation is
complete** — all 5 tiers now have every written spec passed live. 44
agents are built (see `AGENT-STATUS.md`) — the 42 originally planned plus
`code-review` and `customer-report` (both added 2026-09-03).

**Tier validation:**
- T1 (Simple Static Page): 3/3 specs passed live.
- T2 (Multi-Page Marketing Site): 3/3 specs passed live.
- T3 (Portfolio+Admin): 3/3 specs passed live — fully validated.
- T4 (Simple SaaS App): 1/1 spec passed live.
- T5 (Community/Forum): 5/5 specs passed live — fully validated
  (`grainline`, `patchbay-collective`, `dice-and-ledger`, `switchback`,
  `terracotta-circle`).
- T6 (Backend-only microservice): 2/2 specs passed live — `parcelline`
  (2026-09-02, 22/22 acceptance criteria met, deployed, independently
  re-validated by the user afterward with 33/33 real HTTP requests against
  every documented endpoint) and `backstop` (2026-09-02, 24/24 acceptance
  criteria met, deployed, independently confirmed READY). `backstop` was
  purpose-built to exercise the discretion-mechanism fixes below with real
  material — see "What's next" for the mixed result.

**Most recent architectural change**: the backend-only roster support
built 2026-09-02 (trigger conditions for Visual Designer/Frontend
Developer, non-Playwright test-writing, HTTP-native validation-agent
equivalents, the Project Manager completion check, the reporting timeline
table) is now live-verified by the parcelline run, not just traced — see
`CHANGELOG.md` for the full account, including 3 real bugs the pipeline
found and fixed in-run and a previously-undiagnosed `set -e` bug in the
session-resume retry loop that got root-caused while recovering this run
from a mid-run rate-limit kill.

**What's next**: tier validation is closed out across all 6 tiers now, and
the parcelline punch list is closed out too (see `CHANGELOG.md` for the
full detail): `architecture-designer.md` widened to a unified
resource/route-organization Role; a full discretion-mechanism audit found
19 purely-optional consultation mechanisms with a combined ~0% real usage
rate across this project's entire history, fixed 10 of them the same way
(make the moment of judgment required — the 9 Dev Advisors via a new
required step in `BASE-AGENT.md`'s Universal Work Cycle,
`dependency-resolver` via an extracted, required skill), and removed
`progressUpdated` entirely after finding it wrote to Phase-3-only state
nothing in Phase 1 reads (not the live-monitoring tool it looked like).

**The `backstop` run (2026-09-02) was the live test of those fixes, and
the result is mixed, not a clean pass.** `architecture-designer`'s widened
trigger fired and did genuine design work — confirmed working. The 9
advisors' required-consideration moment and `dependency-resolver`'s
required skill — the two purely-discretionary mechanisms the audit
actually fixed — **both failed to fire**, on a spec built specifically to
give each the clearest possible shot (real auth/login, real SQL
aggregation, real async retry logic for the advisors; 2 genuinely new,
unambiguous packages for the skill). `jsonwebtoken`/`bcryptjs` ended up
hand-added to `package.json` with no skill invocation at all. Both fixes
were prose instructions with nothing structurally checking the required
moment actually happened.

**Two follow-up fixes applied the same day (2026-09-02), neither exercised
live yet — the next run is the actual test.** (1) `dependency-resolution`
got stronger, action-triggered language in `BASE-AGENT.md`'s Universal
Work Cycle (it turned out to be the one skill of 9 in the catalog with no
concrete per-agent wiring anywhere — the other 8 already work), plus a
standing rule for the whole skills catalog going forward. (2) Per the
user's own framing — keep agents/skills generic, but let Workflow Planner
plan which skills could be used and tip the agents off — `workflow-planner.md`
now records a non-binding skills/advisor `watchlist` from its existing
spec read, and `deployment-planner.md` refines it into concrete expected
package names once the real stack/auth decision is made. Both explicitly
stay a heads-up, not a substitute for either required check, which stays
unconditional either way. See `BACKLOG.md`'s dependency-resolution entry
for full detail.

**Also fixed the same day: Neon per-run isolation now provisions a fresh
*project* per run instead of a branch of one shared project** (user's own
framing: "use projects instead of branches") — the 10-branch cap that kept
getting hit during this same session's testing turned out to be
self-imposed (Neon's Free plan is 100 projects × 10 branches each, not a
10-branch account limit). `neon-project-provisioning.md` replaces
`neon-branch-provisioning.md`; only `NEON_API_KEY` is needed now, not
`NEON_PROJECT_ID`. See `CHANGELOG.md`'s "Neon: projects instead of
branches" entry. Not yet exercised live either.

**T7 (multi-deployment specs) — new project shape, first spec written.**
`deployment-planner`/`deployment-executor`/`deployment-validator` gained
the ability to plan and deploy more than one target from a single spec
(default: still exactly one, unchanged) — built after confirming the
existing pipeline genuinely can't do this (one spec, one workspace, one
Vercel link per run, by design) and talking through what a real
multi-deployment capability costs before scoping down to the minimal
version that actually covers the requested shape: one unified backend, one
frontend codebase deployed twice (public/admin), no monorepo or
multi-workspace changes needed. First spec:
`specs/tier-7-multi-deployment-system/roundhouse.json`. See `CHANGELOG.md`'s
"T7: multi-deployment specs" entry. Not yet exercised live — genuinely new
infrastructure, so the first run tests the mechanism itself.

**New agent built 2026-09-03: `code-review`** (validation), closing the
advisor-watchlist gap `backstop` and `roundhouse` both confirmed live —
`deployment-planner`'s `advisor_watchlist` named the exact advisor for the
exact code about to be written, and the building agent never actually
consulted it either time, because consultation was left to its own
in-the-moment discretion. Wired into `WORKFLOW.md`'s roster right after
`e2e-testing`: always included, loops through the watchlist and invokes
each named advisor for real against the finished code once development is
done, real work only when the watchlist is non-empty. Not yet exercised
live — see `CHANGELOG.md`'s "Code Review agent built" entry.

**Also built 2026-09-03: `requirements.customer_assets`**, letting a spec
supply real customer photography that `image-curator.md` sources before
falling back to Pexels stock — deliberately built as a Phase 1 analog of
Phase 2's eventual upload path (`workspace/customer-assets/`, seeded via
the existing bind mount, stands in for Phase 2 materializing an uploaded
file into the same path). Resolves `PRIORITIES.md`'s #2 item; also decided
Phase 1 needs no new object-storage infrastructure (git-committed
`public/images/` already covers it). **Exercised live the same day, real
success** — see `CHANGELOG.md`'s "Customer-supplied images" entry.

**Also built 2026-09-03: `customer-report`** (`container/agents/management/
customer-report.md`), writing a plain-language `CUSTOMER-REPORT.md`
alongside `reporting.md`'s technical `REPORT.md` — resolves
`PRIORITIES.md`'s #3 item, overriding its original Phase 3 deferral (real
customer *delivery* stays Phase 3; the report artifact is useful today).
**Exercised live the same day, real success** — run against the actual
archived roundhouse run's data, see `CHANGELOG.md`'s "Customer Report
agent built" entry.

**Also fixed 2026-09-03: a real, confirmed cross-process race in the MCP
server's `.project-state.json`/`.session-log.jsonl` writes** — found while
scoping the "management thread/session separation" backlog item's actual
infrastructure prerequisite (`container-tests/mcp/concurrency-stress-
test.mjs`, new, showed two separate `project-state-server.js` processes
losing 49 of 50 concurrent executions against the unpatched server). Now
fixed with a cross-process advisory lock; re-verified clean, no regression
to the normal single-session case. Protects the metadata files only —
does not make concurrent multi-agent workspace editing safe, and the
supervisory-session design itself is still untouched. See `CHANGELOG.md`'s
MCP server entry.

**Same day, direct follow-up: `git_commit`'s `files` parameter is now
required**, closing the other half of that gap — the lock serializes
*when* commits happen, but did nothing to stop `git add -A` from sweeping
in whatever else was sitting in the tree, including another concurrently-
running agent's not-yet-ready edits. There is no `git add -A` path left in
the tool at all now. Verified live: `smoke-test.mjs` (extended, no longer
skips `git_commit`) proves a scoped commit leaves an unrelated file
untouched, and that a call missing `files` is correctly rejected. See
`CHANGELOG.md`'s `git_commit` entry.

**Same day: the management pipeline / main pipeline split, v1, built on
top of both fixes above.** New `container/workflows/MANAGE-PIPELINE.md` is
now the actual session entry point (`run-full-workflow.sh` updated to
match) — `project-manager.md` no longer plays every build/validate/deploy
role inline; it starts `WORKFLOW.md`'s execution as a genuine sibling
`claude` process and checks on it periodically instead, invoking
`stuck-detector.md` (also rewritten — always an outside view now, not a
discretionary in-session second opinion) on a cadence rather than relying
on in-the-moment self-judgment from inside the session doing the work.
Deliberately scoped small (two roles, escalate on trouble rather than
auto-remediate) as step one toward a larger goal — concurrent test/
planning agents *inside* the main pipeline is a separate, later item.
**Exercised live the same day** — real dual-process concurrency, real
periodic check-ins, a real Stuck Detector cycle, and (unplanned) a real
rate-limit mid-run that exercised the escalation path directly: the
backgrounded main-pipeline process died without its own resume protection
(the one known gap, now confirmed to actually occur), and Project Manager
escalated cleanly with accurate context instead of failing silently. See
`CHANGELOG.md`'s entry for the full account — that resume-protection gap
is now a real next candidate for `BACKLOG.md`, not just a documented risk.

**Same day: the deferred "parallel verifiers" item, built.** 5 of
`WORKFLOW.md`'s Validation & Deployment agents (`code-review`,
`visual-validation`, `performance-testing`, `accessibility-testing`,
`security-audit`) confirmed independent and now run as a real parallel
batch — `workflow-coordinator.md` decides the grouping (its own
`parallel_groups` concept, previously toothless, now means real
dispatch), the new `skills/parallel-agent-dispatch.md` executes it,
generalizing `project-manager.md`'s own proven sibling-process mechanism
to N. Findings collected across the whole batch before routing back, not
one at a time. **Exercised live twice** — the dispatch mechanism itself
worked well (5 real sibling processes, one finding a genuine WCAG
failure), but the dispatching session ended its own turn right after
dispatch and, being a non-interactive `claude -p` process, exited
entirely with nothing left to act on results. Fixed (explicit "a `-p`
process has no later" warning); not yet re-verified with the fix in
place. See `CHANGELOG.md`'s entry for the full account.

After the next run confirms or refutes all of the above: the smaller
open items in `BACKLOG.md` (documentation-health items, the recurring-bug
feedback mechanism, the remaining 8 unconfirmed discretionary mechanisms,
etc.). Phase 2 (Cloud Automation) and Phase 3 (Customer Experience) are
the next major phases after that, per `plans/PROJECT-OVERVIEW.md`.
