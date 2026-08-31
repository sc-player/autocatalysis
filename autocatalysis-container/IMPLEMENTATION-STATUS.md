# Implementation Status — Autocatalysis

**Last updated:** 2026-08-28

This tracks what's actually been built in `autocatalysis-container/`, so it's
obvious what's real vs. still to do.

---

## Agent Build Progress

**42 of 42 planned agents built** (42, not the original 40 —
`Deployment Validator` and `Workflow Planner` (2026-08-28) are new
additions beyond `AGENT-LIST.md`'s original roster, same precedent as
`Image Curator`: built against a real, encountered need — see "Resolved
this session (2026-08-23)" below and "Workflow Planner added
(2026-08-28)" further down — not
speculatively). ✅ = built (`container/agents/{path}.md`
exists). ❌ = not yet. Source of the 39-agent list:
`plans/step-1/AGENT-LIST.md`. Update this table whenever an agent is added.

Each cell also carries **T1–T5**: the tier (`plans/step-1/testing-plan.md`'s
5 test projects — T1 Simple Static Page, T2 Multi-Page Marketing Site, T3
Portfolio+Admin, T4 Simple SaaS App, T5 Community/Forum) where that agent's
role is genuinely likely to get *exercised*, not just where it's technically
possible to build it. **Not the same thing as `specs/tier-0-smoke-test/` vs.
`specs/tier-1-simple-static-page/`** below — that's a split *within* T1
(a minimal pipeline sanity check vs. specs meant to actually exercise T1's
agent roster), not a 6th entry in this 5-tier ladder.

Revised 2026-08-22: an earlier pass tagged 28 of 39
agents T1, which crammed almost everything into the simplest tier with no
real chance most of them would ever actually trigger there — advisory and
deep-dive agents especially only earn real exercise once their domain has
real stakes. Revised again 2026-08-22: all 9 Dev Advisors moved to T5.
Unlike agents such as `Backend Developer` (genuinely needs a database to
exist), advisor consultation is judgment-based, not tier-gated — see
`BASE-AGENT.md`'s Decision-Making Framework, "Consult a Dev Advisor," and
`container-tests/TESTING-CONVENTIONS.md`, "Testing Dev Advisors." Nothing
is lost by batching them at T5: it doesn't reset complexity, it accumulates
everything from T1–T4, so every advisor's domain still has real material to
work with there. Revised again 2026-08-22 (later the same day): `Process
Manager` moved T2 → T5 — unlike the other 5 T2 candidates, it has no
spec-level trigger at all (it's about the build *process*, not site
content — see the T5 agents note below), so it belongs with the other
never-yet-needed infrastructure agents instead of sitting in T2 waiting for
a spec that structurally can't reach it. **A deliberate exception to
"build against encountered need," 2026-08-22:** the remaining 5 T2
candidates (`UX Designer`, `Integration Developer`, `Runtime Error
Debugger`, `Visual Validation`, `Accessibility Testing`) were all built
*before* either new T2 spec variant was run, and `website-workflow.md` was
rewired (9 steps → 13, 3 marked **candidate** — see the Project Manager
restructuring note below) to actually call them — a conscious,
explicit decision to deviate from the discipline used for every other agent
in this table (including `Image Curator`, built off real T1 evidence but
still validated live before being trusted), made after flagging the
tradeoff: without wiring, the new specs' deliberately-engineered acceptance
criteria (real 3rd-party integration, a multi-step flow, dynamic routes,
masonry/sticky layout, explicit WCAG bar) would almost certainly have been
absorbed entirely by Frontend Developer's existing general-purpose scope,
the same way the aperture-photography run absorbed the contact form's
email/log-fallback — meaning the 5 agents could sit unbuilt indefinitely
with no workflow path that could ever reach them. Not yet validated against
a real run — the two new specs are the first live test of all 5 at once.
Current spread: **T1: 11, T2: 6, T3: 7, T4: 3, T5: 14.**

**2026-08-24: all 17 remaining T4/T5 agents built** (3 Management + 14 —
9 Dev Advisors, Dependency Resolver, OS Troubleshooter, Process Manager,
Reporting, Requirements Tracer), same up-front methodology used for T3's 6
agents — built before any T4/T5 spec exists or `website-workflow.md` is
wired to call them (see `feedback_agent_build_methodology.md`).
`container/agents/advisors/` is a new directory (didn't exist before this
session).

**2026-08-24 (later the same day): wired into the workflow.** Settled the
open design question the paragraph above raised: T4 (Simple SaaS App) and
T5 (Community/Forum) don't need a structurally different workflow file —
`website-workflow.md`'s own stated philosophy ("one workflow handles all
of it... the difference is which candidate steps Project Manager judges
relevant") already covers them, since a SaaS dashboard and a forum are
still login-gated CRUD resources, the same shape T3's admin section
already exercises, just owned by end users instead of an admin. Concretely:
- `website-workflow.md` is now a **21-step** sequence (14 core, 7
  candidate, up from 19/12/7): `Requirements Tracer` inserted as step 18
  (after Security Audit, before Deployment Executor — traces every
  acceptance criterion individually, the gap none of the quality-dimension
  gates check), `Reporting` inserted as step 21 (after Deployment
  Validator — writes `REPORT.md` as a workflow step instead of the
  twice-missed manual afterthought). Decision Points and the completion
  checklist updated to match.
- Architecture Designer/Data Model Designer/Backend Developer/Functional
  Testing's purpose and trigger-condition text broadened from "admin
  section" to "any login-gated section, admin-only or user-owned" — same
  trigger logic, now explicit that it covers a SaaS app's user dashboard
  or a forum's member accounts, not just T3's single-admin pattern.
  Functional Testing's probing now also covers one user's attempt to
  access another's data, once the spec has more than one authenticated
  role/account — new real check, not exercised by any T1–T3 spec so far.
- `BASE-WORKFLOW.md`'s Base Agents section now documents `Session Logger`/
  `Workflow Coordinator`/`Stuck Detector` for real (was a placeholder
  parenthetical) — all three stay discretionary, invoked by Project
  Manager judgment rather than a fixed Agent Sequence step, so they don't
  appear as numbered steps in any workflow file.
- `BASE-AGENT.md`'s Decision-Making Framework gained a "Consult an
  infrastructure helper" bullet for `Dependency Resolver`/
  `OS Troubleshooter`/`Process Manager` — previously built but referenced
  nowhere, unlike Dev Advisors which already had this framework entry.
  `build-error-debugger.md`'s Step 2/3b/Error Handling now route an
  infra-level classification to `os-troubleshooter` and a genuine
  dependency conflict to `dependency-resolver`, instead of jumping straight
  to `requestEscalation`.

**2026-08-25: real per-agent cost/time reporting, built and verified against
three actual past runs.** The user asked Reporting to produce a table of
agent/cost/time-taken plus run totals — this turned out to need real
engineering, not something Reporting could plausibly re-derive correctly
in-context each run (see `container/bin/compute-agent-report.js`'s header
comment for the full method). Two non-obvious findings from building this
against real data, not synthetic:
- **The Anthropic pricing ratios are exact, not approximate.** Derived
  `claude-sonnet-5`'s cache-write-1h (2x base input) and cache-read (0.1x
  base input) multipliers directly from aldercrest's real
  `total_cost_usd`, and they reconcile to the *fraction of a cent* — solid
  enough to hardcode as the rate table's basis.
  Verified independently on marlowe-finch too (nearly-zero diff).
- **Per-turn `output_tokens` in `--output-format stream-json` is not
  reliable** — every single `assistant` line in a real run had
  `stop_reason: null` (none is a genuinely final snapshot), and the max
  `output_tokens` seen on any one line was 33 against a real total of
  161,692. Summing it directly would have undercounted output cost by
  ~2 orders of magnitude (confirmed as the exact cause of an early ~13%
  reconciliation gap before the fix). Fixed by trusting only
  `input_tokens`/`cache_read`/`cache_write` per turn (these *do* reconcile
  exactly — verified) and allocating the run's one authoritative
  `output_tokens` total proportionally by each row's share of turns
  instead — the one deliberately-estimated component, clearly labeled as
  such in the script's own output.
- **Known, documented, NOT fixed**: on a resumed session
  (`run_full_workflow_resumable`, after a rate-limit kill), the computed
  total came out ~9% *over* the authoritative total on the one real
  resumed run tested (salt-and-ember) — `message.id`-based dedup isn't
  enough to prevent some kind of over-counting across the resume boundary,
  and `request_id` (also checked) maps 1:1 with `message.id` so it doesn't
  help either. Root cause would need visibility into Claude Code's own
  resume/replay internals this script doesn't have. The script's
  `reconciliation` field exists specifically to catch this — a >2%
  mismatch is flagged in its own `note` field naming this as a known
  limitation, and `reporting.md`'s Error Handling says to include the
  table with the discrepancy noted plainly rather than trust or suppress
  it. A genuinely non-resumed run's reconciliation is solid (~$0.001 off,
  an unattributed Haiku sliver, on both aldercrest and marlowe-finch).
- Wired into `reporting.md` (Step 2b) and baked into the `Dockerfile`
  (`container/bin/` is image-baked, not bind-mounted, unlike
  `container/agents`/`container/workflows` — **needs an image rebuild**
  before Reporting can actually call it).

**2026-08-25: validated live — T4 fully complete, first real end-to-end run
of the whole 21-step workflow.** `specs/tier-4-simple-saas-app/basecairn.json`
ran via `run-full-workflow.sh`, deployed, and was independently verified
live in production (a real signup through the deployed app reaching
`/dashboard` with real session/data, not just an HTTP 200 check). Full
account: `../autocatalysis-runs/run-2026-08-25_111227-tier4-basecairn-SUCCESS/REPORT.md`.
All 14 acceptance criteria traced and met. Six real bugs found and fixed
live along the way (a NextAuth redirect-chain gap, a mobile nav overlap,
two WCAG contrast failures, a `typescript@^7.0.2` version-resolution
crash, and — caught only by Requirements Tracer's first-ever live run —
`/spec-input`'s unwrapped `<pre>` overflowing to 4887px at every
breakpoint, plus the same underlying flex-wrap defect class in three other
components once Requirements Tracer went looking). Requirements Tracer,
Reporting, and `compute-agent-report.js` are all now live-validated, not
just built: Reporting correctly disclosed both of the cost-attribution
script's known limitations (the resumed-run cost undercount, the ~27%
per-row discrepancy) in its own output exactly as designed, rather than
presenting either as more precise than it is.

**A real gap this run surfaced and worked around, not yet fixed
structurally**: the `.env` used for this run (copied from the main
checkout) had no `NEON_API_KEY`/`NEON_PROJECT_ID` — those credentials
existed for the Aug 24 T3 runs (confirmed: both provisioned real isolated
Neon branches) but never made it back into the main checkout's `.env`,
almost certainly because they were added to a since-cleaned-up worktree's
own copy instead. `.env` is gitignored and per-checkout by design, so this
will recur for the next fresh worktree unless something durable changes —
worth a decision (a documented central secrets location, a setup script,
or just discipline about updating the main checkout's `.env` before
cleaning up a worktree) rather than rediscovering this each time. The run
itself recovered cleanly: Backend Developer built and fully validated
against a local `embedded-postgres` instance rather than blocking, and
once the user added the credentials mid-run, the session resumed via
`claude --resume` (a manual invocation — this was a deliberate
`requestEscalation` stop, not a 429, so `run_full_workflow_resumable`'s
auto-resume loop doesn't apply; see its own file for that boundary) and
completed successfully.

| Category (planned)     |                            |                               |                             |                            |                          |                        |                          |                   |                        |
|------------------------|----------------------------|-------------------------------|-----------------------------|----------------------------|--------------------------|------------------------|--------------------------|-------------------|------------------------|
| **Infrastructure (7)** | Environment Validator T1 ✅ | Deployment Planner T1 ✅       | Deployment Executor T1 ✅    | Deployment Validator T3 ✅ | Dependency Resolver T5 ✅       | OS Troubleshooter T5 ✅ | Process Manager T5 ✅ |                   |                        |
| **Develop (4)**        | Test Writer T1 ✅           | Frontend Developer T1 ✅       | Integration Developer T2 ✅  | Backend Developer T3 ✅     |                          |                        |                          |                   |                        |
| **Dev Advisors (9)**   | Performance Expert T5 ✅    | Responsive Design Expert T5 ✅ | Accessibility Expert T5 ✅   | Node.js Expert T5 ✅        | Security Expert T5 ✅     | SQL Expert T5 ✅        | API Design Expert T5 ✅   | React Expert T5 ✅ | TypeScript Expert T5 ✅ |
| **Debugging (4)**      | Test Failure Debugger T1 ✅ | Build Error Debugger T1 ✅     | Runtime Error Debugger T2 ✅ | Logic Debugger T3 ✅        |                          |                        |                          |                   |                        |
| **Design (5)**         | Visual Designer T1 ✅       | Image Curator T2 ✅            | UX Designer T2 ✅              | Data Model Designer T3 ✅    | Architecture Designer T3 ✅ |                        |                          |                   |                        |
| **Management (6)**     | Project Manager T1 ✅       | Workflow Planner — ✅ (not yet run) | Session Logger T4 ✅      | Workflow Coordinator T4 ✅   | Stuck Detector T4 ✅        | Reporting T5 ✅         |                          |                   |                        |
| **Validation (7)**     | E2E Testing T1 ✅           | Performance Testing T1 ✅      | Visual Validation T2 ✅      | Accessibility Testing T2 ✅ | Functional Testing T3 ✅  | Security Audit T3 ✅    | Requirements Tracer T5 ✅ |                   |                        |

**Workflow Planner added (2026-08-28), built but not yet live-run.** New
`management` base agent (`container/agents/management/workflow-planner.md`),
declared in `BASE-WORKFLOW.md`'s Base Agents section alongside Project
Manager. Formalizes a mechanism that already existed informally — Project
Manager judging each of `website-workflow.md`'s 7 candidate steps against
the spec, one at a time, as it reached each one (visible live on the T5
grainline run this same session: `"Skipping Integration Developer: no
acceptance criterion names a specific third-party service"`, logged
mid-sequence rather than up front) — into a single explicit pass: invoked
once by Project Manager right after it reads the workflow file and before
step 1 begins, it judges every candidate at once and records the full
include/exclude plan (with reasons) via `agentCompleted`, which Project
Manager then executes against instead of deciding piecemeal. `project-manager.md`
(Responsibilities, Process Step 2, Success Criteria) and `website-workflow.md`
(intro, Overview) updated to point at it instead of describing the
judgment as Project Manager's own inline work.

Motivated by a broader discussion (not yet acted on) about generalizing
past one hand-authored workflow file per project type toward composing a
sequence from the full agent roster — needed for genuinely different
project types (mobile/desktop apps) and cross-cutting traits like a
brownfield (existing-codebase) project, neither of which the current
one-file-per-type model represents well. This is deliberately scoped
narrower than that: it still only selects among `website-workflow.md`'s
fixed 21 steps, not the full roster — see that file's Overview for the
explicit boundary. Chose to keep this in-session (no separate planner
container/process) rather than a standalone orchestrator, since
`BASE-WORKFLOW.md` already states the design principle this would
otherwise violate ("there is no separate orchestrator process, you *are*
the coordinator") and a process split would cold-start context that the
current single-session design gets reused for free (~99.5% cache-read
ratio, measured across 4+ runs). Recording the plan via `agentCompleted`
rather than a workspace file was likewise deliberate: it's the same
mechanism `deployment-planner` already uses for its own decisions, and
`mcp-server-spec.md`'s already-designed `MCP_MODE=local`/`external` "Dual
Mode Support" is meant to carry exactly this kind of MCP-recorded state
into Phase 2's database with no container-side change — see `BACKLOG.md`'s
Phase 2 section, "where the future DB-generated workflow markdown actually
lives," which this answers (dynamically, via the normal MCP call) rather
than the other two options listed there (S3 / baked into image).

Not yet exercised live — the in-flight T5 grainline run (this same
session) started before this agent existed, so it's still using the old
inline per-step judgment end to end. First real exercise will be
whichever T5 spec runs next.

**`BASE-AGENT.md`'s Error Handling Framework tightened (2026-08-28), real
incident behind it.** On the T5 grainline run (this same session), Frontend
Developer spent over 2 hours and 6 rounds solo-debugging
`nested-comments.spec.ts` before finally calling `test-failure-debugger` —
found and fixed 2 real bugs along the way (a React crash from an API
returning `comment.author` as an object instead of a string; an
onReply/onCreateTopLevel anti-pattern refetching via GET instead of using
its own POST's response), plus a genuine empirical finding (this Neon
branch has a measured several-second cross-connection write-visibility
window) — but never escalated, because the old rule ("no fixed attempt
count, run out of distinct ideas") never actually ran out: each round was
a genuinely different hypothesis, so by the letter of the rule it was
allowed to keep going indefinitely. Confirmed live that the rule doesn't
self-terminate in practice, not just in theory.

Manually killed and resumed with a prompt asking Frontend Developer to
explain, before continuing, why it hadn't escalated yet. It gave an honest,
specific accounting (logged via `eventLogged`, `event_type: self_critique`
in `.session-log.jsonl`) of exactly which rounds were distinct vs. which
had stopped being — including catching its own wrong hypothesis mid-stream
(a proposed `depth * 24` indentation fix would have made spacing compound
quadratically instead of linearly, risking the 375px-overflow criterion) —
then correctly called `agentFailed` and handed off to
`test-failure-debugger` on its own, unprompted beyond the one question.

Rule changed as a direct result: Step 2 of the Error Handling Framework is
now a hard cap of one fix-and-retest attempt per observed failure (not
counting the initial build itself), plus an independent 30-minute
backstop read from `getProjectState()`'s `agentStarted` timestamp — either
trigger escalates to the debugger. The debugger gets the same budget one
level up before `requestEscalation`. The 30-minute figure is an explicit
guess, flagged the same way `execute_command`'s own untuned timeout
already is in this file and `BACKLOG.md` — not derived from real data, just
a starting point pending some. Applies to the *next* run, not retroactively
to grainline's already-resumed session (already past this point, mid
`test-failure-debugger` as of this writing).

**T5 agents:** `Dependency Resolver`, `OS Troubleshooter`, `Process
Manager`, `Reporting`, `Requirements Tracer` — none of these have been
needed *in-workflow* even once so far (the one real OS-level issue we hit,
the `apt-get`/`needrestart` hang, was fixed externally in the `Dockerfile`,
not by an agent), so pushing them to the tier with the most moving parts
gives them the best real chance of actually triggering, rather than sitting
unused at T1 (or, for `Process Manager`, T2) indefinitely. `Process
Manager` is a step further than the other four, though: monitoring/managing
a running process (a hung dev server, a runaway build) is a distinct
failure mode from `Project Manager`'s workflow-orchestration "stuck
detection" (which requires the acting session to still be alive and
reasoning) — and unlike the other T5 agents, it has *no* spec-level trigger
at all, since it's about the build process, not site content. The
`apt-get`/`needrestart` hang is exactly the class of problem it exists for;
that one got fixed at its specific root cause instead, and
`execute_command`'s lack of a general timeout (see "Deliberately not
fixed" below) remains the concrete open gap it would eventually close.
**Plus all 9 Dev Advisors** — now built (2026-08-24), but zero references
to any advisor anywhere in a workflow file yet, and zero live invocations.
Consulting one is a judgment call at another agent's discretion (no fixed
trigger — see `BASE-AGENT.md`), so there's no spec design that can force
their use, only increase the odds a relevant situation comes up. T5 batches
them together rather than spreading them thin across T1–T4, since by T5
every domain they cover already coexists.

**Closer judgment calls, worth a second opinion:**
- `Backend Developer` → T3, not T1, even though `frontend-developer` already
  writes real server-side code at T1 (the `/api/contact` route — see the
  contact-form discussion above). The call: a single route folded into
  Frontend Developer's own work doesn't yet justify a *separate* agent;
  real CRUD + database access at T3 is where the concerns genuinely diverge.
- `Integration Developer` → T2, not T1, on the reasoning that a marketing
  site's newsletter signup / analytics embeds are a more natural first real
  integration than completing T1's already-present (but unconfigured) email
  hook — but that hook could just as easily justify T1 if we wrote a spec
  variant with real email credentials.
- `Session Logger` / `Workflow Coordinator` / `Stuck Detector` → T4, on the
  reasoning that dedicated coordination/logging discipline only earns its
  keep once a workflow is complex enough (more steps, more branches, longer
  sessions) that ad-hoc `eventLogged` calls plus one Claude session aren't
  enough. `Reporting` pushed one further, to T5, since a genuinely
  comprehensive final report matters most at max complexity. All four are
  genuinely arguable as tier-agnostic and buildable any time.
- `Image Curator` (new, added 2026-08-22) → T2 (built and first exercised
  there), matching `plans/step-1/testing-plan.md`'s explicit "Image
  galleries" requirement for the Multi-Page Marketing Site test project.
  T1's own results are the clearest early signal it's needed soon: every T1
  spec shipped with no real imagery, and `photography-studio` — an
  image-forward business by definition — is the one visibly weak spot
  across all 3 T1 runs (its Gallery section has nothing real to show).
  Considered folding a single hero/background image pick into `Visual
  Designer`'s existing scope instead of building a dedicated agent —
  rejected: once `Image Curator` exists, every image need should route
  through it, a single hero image included, rather than splitting sourcing
  logic across two agents for no real benefit.

**What to build next** is generally: whatever the current test run actually
needs (see `container-tests/TEST-LOG.md`), informed by this table — not
dictated by it in isolation. T1 is now fully built (11/11) *and* validated
live (3/3 T1 specs passed — see `container-tests/HANDOFF-T1-TESTING.md` and
the per-spec `REPORT.md` files under `../autocatalysis-runs/`). **T2's first
spec passed live 2026-08-22** —
`specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`,
9/9 agents complete, zero escalations, `image-curator` validated live for
the first time (12 real Pexels gallery images + 2 About images sourced) —
see `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
None of `UX Designer` / `Integration Developer` / `Process Manager` /
`Runtime Error Debugger` / `Visual Validation` / `Accessibility Testing` were
needed by this spec. (`Process Manager` was reassigned T2 → T5 later the
same day — see the roster table above — since it turned out to have no
spec-level trigger at all; the remaining candidates are `UX Designer`,
`Integration Developer`, `Runtime Error Debugger`, `Visual Validation`, and
`Accessibility Testing`.) All 5 remaining candidates were subsequently
built anyway, later the same day, as a deliberate exception to that
discipline — see the "deliberate exception" note above the roster table
for the reasoning, and the two new T2 spec variants (below) for what they
were built against.

**T3, 2026-08-23: the build-ahead exception became the standing
methodology, not a one-off.** User's explicit reasoning: "we won't really
be able to tell whether we would have used them unless they are available
to be picked up" — now that Project Manager's step-selection logic exists
(see the restructuring note above), an unused candidate agent costs
nothing (skipped, logged, moves on), while an agent that's never built at
all can never be selected either. So the strategy going forward: build the
planned roster for a tier up front, wire it in, and let real runs (which
candidates actually get invoked, which stay permanently skipped) tell you
whether the planning judgment was right — same "a candidate that's never
picked is itself a real finding" framing already established for Dev
Advisors. All 6 T3 agents were built this way, before any T3 spec ran —
see "Built (this session)" below.

Two other T3 planning decisions, both explicit user calls: **database/auth
strategy is a per-project judgment call owned by `deployment-planner.md`**
(same pattern as its existing platform/framework decision, not hardcoded
anywhere), defaulting to `DATABASE_URL`-via-Postgres (human-provisioned,
same credential pattern as every other token in this project) and Auth.js
with the Credentials provider — chosen specifically so `Security Audit`
verifies the *usage* of a well-audited library rather than a hand-rolled
session mechanism. **One workflow file handles every project-type
complexity level**, not a fork per tier — `website-workflow.md` was
extended in place (9 → 13 → 18 steps across T2 and T3) rather than a new
`webapp-workflow.md` being created for T3's auth/database needs. Per-project
*generated* workflows (rather than one hand-authored file covering the full
range) is a real idea for later, explicitly deferred — not step-1 work.

---

## Built (this session)

- **Repo scaffold** — `Dockerfile`, `docker-compose.yml`, `.env.example`,
  directory layout (`container/` = ships in the image, `container-tests/` =
  validates it — see `README.md` for why).
- **Dockerfile** — Ubuntu 22.04, Node 22, git, gh, vercel CLI, Claude Code CLI,
  Playwright + Chromium, non-root user. **Built successfully 2026-08-21**
  (`docker compose build`, image `autocatalysis:local`) — no breaks. Verified
  inside the container: Node 22.23.2, npm 10.9.8, Claude Code CLI 2.1.239,
  gh 2.98.0, Playwright 1.62.1.
- **`container/mcp/project-state-server.js`** — Local MCP server (stdio)
  implementing an event-driven tool surface (14 tools: 5 event, 3
  context, 5 file op, + `requestEscalation`) against local JSON files
  (`.project-state.json`, `.session-log.jsonl`). **Runtime-verified
  2026-08-21** — `npm install` succeeded (SDK 1.30.0), and
  `container-tests/mcp/smoke-test.mjs` (a real MCP client over stdio, own
  package.json/deps, kept in the repo as a regression check) exercises all
  14 tools against a scratch workspace: all pass. `.project-state.json` and
  `.session-log.jsonl` are written correctly. `git_commit` wasn't exercised
  (needs a git-initialized workspace) but the implementation is a thin
  `git add -A && git commit` wrapper.
- **`container/agents/BASE-AGENT.md`** — Shared MCP tool reference, error
  handling ladder, decision framework, conventions.
- **7 priority agents**: `environment-validator`, `visual-designer`,
  `test-writer`, `frontend-developer`, `e2e-testing`, `deployment-agent`
  (originally combined; split 2026-08-22 into `deployment-planner` +
  `deployment-executor` — see below), `project-manager`.
- **`container/agents/debug/test-failure-debugger.md`** — First debugging
  agent, added 2026-08-22 after chained testing hit a real case for it (see
  `container-tests/TEST-LOG.md`, Step 5). Classifies a failing test as an
  app bug or a test-authoring bug and fixes whichever is actually wrong;
  reachable from `frontend-developer` (out of ideas) or directly from
  `e2e-testing` (previously-diagnosed failure, skips a pointless bounce
  through `frontend-developer`).
- **4 more T1 agents, 2026-08-22:**
  `container/agents/infrastructure/deployment-planner.md` (new — decides
  platform/framework early, before design/implementation start; Frontend
  Developer now reads its decision instead of silently defaulting) and
  `deployment-executor.md` (the old `deployment-agent.md`'s content,
  executing the planner's decision) replace the single combined
  `deployment-agent.md`. `container/agents/debug/build-error-debugger.md`
  (new — same isolated-repro discipline as `test-failure-debugger`, scoped
  to compile/build failures; already referenced in `frontend-developer.md`).
  `container/agents/validation/performance-testing.md` (new — a mandatory
  gate, not an optional consult like the Dev Advisors: Core Web Vitals,
  bundle size, image optimization, deliberately deeper than the pass/fail
  Lighthouse check already in the E2E suite). None of these 4 have been run
  yet — written but unverified.
- **`container/workflows/website-workflow.md`** — Now an 8-step sequence
  (was 6): `environment-validator` → `deployment-planner` → `visual-designer`
  → `test-writer` → `frontend-developer` → `e2e-testing` →
  `performance-testing` → `deployment-executor`, plus `test-failure-debugger`
  and `build-error-debugger` on the error path. Covers test project #1 only
  (see below).
- **`specs/`** (repo root) — reorganized 2026-08-22 into
  `specs/tier-0-smoke-test/consulting-firm.json` (the original spec, 2
  successful runs so far — see `container-tests/TEST-LOG.md` — kept as a
  pure pipeline sanity check, not meant to exercise the full T1 agent
  roster) and `specs/tier-1-simple-static-page/` (3 variants designed to
  actually exercise T1's agents — `artisan-bakery.json`,
  `fitness-studio.json`, `photography-studio.json`; none run yet). See
  `container-tests/TESTING-CONVENTIONS.md`, "Spec variety within a test
  tier," for the reasoning.
- **`container/agents/design/image-curator.md`** — First T2 agent, added
  2026-08-22. Sources real stock photography (`PEXELS_TOKEN` preferred —
  keys issue instantly; `UNSPLASH_TOKEN` fallback, since Unsplash now
  gates even Demo-tier keys behind a ~5-day review, discovered mid-session
  when actually trying to register one) for every image-bearing spec
  section instead of the placeholder graphics `frontend-developer` shipped
  for T1's `photography-studio` gallery. Wired into `website-workflow.md`
  right after `visual-designer`, before `test-writer` (now a 9-step
  sequence); hands off `design-system/images.json` (paths, alt text,
  licensing/attribution), which `test-writer` and `frontend-developer` were
  both updated to read. `environment-validator` and `.env.example` updated
  for the new optional `PEXELS_TOKEN`/`UNSPLASH_TOKEN`. **Validated live
  2026-08-22** — see the T2 run result below.
- **The remaining 5 T2 candidate agents, all added 2026-08-22 as a
  deliberate exception to "build against encountered need"** (see the note
  above the roster table) — `website-workflow.md` rewired from 9 steps to
  13 (3 marked **candidate** — see the Project Manager restructuring note
  below) to actually call them. **Validated live 2026-08-22** — 4 of the 5
  (`UX Designer`, `Integration Developer`, `Visual Validation`,
  `Accessibility Testing`) ran for the first time on the
  `riverbend-conservation-trust` run and worked correctly, including
  Accessibility Testing catching 2 genuine WCAG AA defects (a contrast
  failure, a missing landmark) that were fixed and re-verified within the
  same autonomous run — see
  `../autocatalysis-runs/run-2026-08-22_231048-tier2-riverbend-conservation-trust/REPORT.md`.
  `Runtime Error Debugger` still unexercised — no genuine runtime crash
  occurred in that run.
  - **`container/agents/design/ux-designer.md`** — candidate, after
    Visual Designer, before Image Curator. Designs the concrete state
    machine (steps, per-step validation, transitions) for any genuinely
    multi-step/stateful flow the spec names, writing
    `design-system/flows.json` (empty `flows` array — a valid, successful
    result — when nothing qualifies, which is most specs including every
    T1 run so far).
  - **`container/agents/develop/integration-developer.md`** — candidate,
    after Test Writer, before Frontend Developer. Connects a real named
    third-party service (an ESP, an analytics embed — whatever the spec's
    acceptance criteria specifically name) via a thin client wrapper under
    `lib/integrations/`, applying the same missing-credential
    log-fallback discipline already established for `ContactForm` rather
    than treating it as a hard blocker. A generic contact-form
    email/log-fallback doesn't qualify — that's Frontend Developer's own
    existing pattern.
  - **`container/agents/debug/runtime-error-debugger.md`** — reactive, not
    a fixed workflow step (like `test-failure-debugger`/
    `build-error-debugger`). Called by Frontend Developer's own existing
    Error Handling entry ("app crashes at runtime") or by E2E Testing on an
    already-diagnosed uncaught exception; classifies a crash as an app bug
    vs. an environment/config issue and fixes whichever is actually true.
    `website-workflow.md`'s step 8 no longer says this agent "isn't written
    yet" (only `logic-debugger` remains in that state).
  - **`container/agents/validation/visual-validation.md`** — core (always
    runs), after E2E Testing (whose own bounding-box responsive check
    explicitly disclaims being "a full visual regression tool"), before
    Performance Testing. Depth scales with actual layout complexity — a
    baseline smoke-test pass for every project, real depth only when the
    component inventory has something worth checking (masonry/
    variable-height grids, sticky-nav mobile collapse, lightbox/overlay
    open-dismiss behavior, active-state visual distinction).
  - **`container/agents/validation/accessibility-testing.md`** — core
    (always runs), after Performance Testing, before Deployment Executor.
    Same depth-scaling shape as Visual Validation: baseline contrast/
    keyboard-nav/heading-structure checks for every project (not just
    Lighthouse's aggregate score — the aperture run's Performance Testing
    already found a real 3.48:1 pairing that passed anyway since the
    aggregate score cleared 90), real depth only when the project has
    custom interactive components or an explicit stricter accessibility
    bar to check.
- **Project Manager restructured as a `BASE-WORKFLOW.md` "base agent,"
  2026-08-22 (prompted by the "candidate" tagging above needing an actual
  decision-maker).** Previously scoped only implicitly via a Prerequisites
  pointer in `website-workflow.md`; now declared in `BASE-WORKFLOW.md`'s
  new "Base Agents" section as included in every workflow regardless of
  project type — parallel to how `BASE-AGENT.md` is shared infrastructure,
  except Project Manager stays a real, distinct, counted agent file (still
  formally adopted as a role), not dissolved into prose the way an earlier
  pass of this same change wrongly tried. `project-manager.md` gained the
  actual step-selection responsibility: for each **candidate** step in a
  workflow file's own Agent Sequence, judge it against its stated trigger
  condition *before* adopting that role (before reading the full agent file
  or calling `agentStarted`) — same judgment quality as the agent's own
  self-check, since it's the same continuous session either way, just
  skipping the cost of a full role adoption for a step that was never going
  to do real work. Biased to invoke when uncertain (a wrongly-invoked
  candidate costs one cheap self-report-empty turn; a wrongly-skipped one
  costs a missed requirement surfacing much later as a real failure) and
  required to log every skip via `eventLogged` rather than a silent
  omission. `website-workflow.md`'s 13 steps are now explicitly marked
  **core** (10) or **candidate** (3: Image Curator, UX Designer, Integration
  Developer) instead of the previous ad hoc "conditional" language.
  **Validated live 2026-08-22–23, both directions.** The
  `riverbend-conservation-trust` run's very first log lines, before
  Environment Validator even started, are Project Manager stating its
  candidate judgment for all 3 (UX Designer, Image Curator, Integration
  Developer: all correctly judged needed), each later confirmed correct by
  that agent's own work. The `marrow-and-vine-bistro` run then exercised
  the complementary case: Project Manager correctly **skipped** both UX
  Designer and Integration Developer (no multi-step flow, no named
  third-party service in that spec — see its entry below), invoking only
  Image Curator, with real stated reasoning logged at each decision either
  way. Both directions of the selection logic now have live confirmation
  across the only two runs it's seen. Still unexercised: Project Manager
  correctly skipping *Image Curator* (both T2 variants had real image
  needs) — a text-only spec would be the next test of that specific path.
- **`specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`**
  — First T2 spec, added 2026-08-22. 6 real pages + `/spec-input`
  (Home/Portfolio/About/Services/Blog/Contact) with site-wide nav, a static
  blog listing, and a genuine 10+ image Portfolio gallery specifically to
  exercise `image-curator` and give `photography-studio`'s T1 weak spot a
  real retry. **Passed live 2026-08-22** — 9/9 agents, zero escalations,
  deployed to `workspace-wine-omega-70.vercel.app`; see
  `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
- **`specs/tier-2-multi-page-marketing-site/riverbend-conservation-trust.json`**
  and **`marrow-and-vine-bistro.json`** — T2's 2nd and 3rd spec variants,
  added 2026-08-22, originally written (before the 5-agent build-ahead
  decision above) to each target real acceptance-criteria need for a
  specific subset of what were then still-unbuilt T2 candidate agents (`UX
  Designer`, `Integration Developer`, `Runtime Error Debugger`,
  `Visual Validation`, `Accessibility Testing` — `Process Manager` was
  reassigned T2 → T5 the same day, see the roster table above, since it
  turned out to have no spec-level trigger at all) — same discipline as
  `photography-studio`'s deliberate Performance Testing stress at T1. Now
  that all 5 are built and wired into `website-workflow.md`, these two
  runs double as the first live exercise of that wiring, not just of the
  specs' own content.
  - `riverbend-conservation-trust.json` (nonprofit, `brand_colors: null` —
    the "no colors given" path aperture didn't test) targets
    `Integration Developer` (a real Mailchimp newsletter signup, not a
    static form), `UX Designer` (a 3-step Volunteer signup flow with its
    own step validation), and `Accessibility Testing` (an explicit
    keyboard-nav/ARIA/heading-hierarchy bar beyond the existing Lighthouse
    a11y gate, plus a real FAQ accordion needing correct `aria-expanded`/
    `aria-controls` state). **Passed live 2026-08-22** — all 13 applicable
    steps complete, zero escalations, Visual Designer chose its own palette
    (spec left `brand_colors: null`), UX/Integration Developer both
    correctly judged needed and ran cleanly, Accessibility Testing caught
    and Frontend Developer fixed 2 genuine WCAG AA defects (a contrast
    failure, a missing footer landmark) within the same autonomous run,
    deployed to `workspace-wine-omega-70.vercel.app`. First `.claude-usage.json`
    cost data ever captured: $7.06, cache-read:cache-creation ratio ~137:1
    (strong evidence the single-session design gets real prompt-cache
    reuse). See
    `../autocatalysis-runs/run-2026-08-22_231048-tier2-riverbend-conservation-trust/REPORT.md`.
  - `marrow-and-vine-bistro.json` (bistro, `customer_info: null` — the
    "no business identity given" path not yet tested at T2) targets
    `Runtime Error Debugger` (two independent dynamic detail-page routes,
    `/journal/[slug]` and `/events/[slug]`, generated from
    Frontend-Developer-invented content, with an explicit 404-not-crash
    requirement) and `Visual Validation` (a masonry gallery with a
    keyboard-dismissible lightbox, category tabs, and a sticky nav that
    must collapse correctly on mobile — real cross-viewport layout risk
    Lighthouse's performance/a11y scores don't catch). **Passed live
    2026-08-23** — first attempt died mid-`frontend-developer` to a Claude
    account session-limit 429 (`../autocatalysis-runs/run-2026-08-23_020810-tier2-marrow-and-vine-bistro-session-limit-fail/`,
    not a bug in anything built this session); clean retry after the limit
    reset completed all applicable steps, zero escalations. Project
    Manager **correctly skipped both `UX Designer` and `Integration
    Developer`** this time (no multi-step flow, no named third-party
    service in this spec) — the first live confirmation of the "correctly
    skip" half of the step-selection logic, complementing riverbend's
    "correctly invoke all 3." The dynamic `/journal/[slug]`/`/events/[slug]`
    routes this spec was built to stress built and passed cleanly — no
    runtime crash occurred, so `Runtime Error Debugger` is still
    unexercised after both T2 variants. `Performance Testing` and
    `Accessibility Testing` each caught one genuine, independent defect
    (plain `<img>` tags with no `next/image` causing a 0.4629 CLS spike on
    the Gallery page; a systemic `muted`-token WCAG AA contrast failure) —
    both fixed and re-verified autonomously. Deployed to
    `workspace-wine-omega-70.vercel.app`. See
    `../autocatalysis-runs/run-2026-08-23_025853-tier2-marrow-and-vine-bistro-SUCCESS/REPORT.md`.
- **`container-tests/run-single-agent.sh`** — Reusable Phase A test runner:
  `./container-tests/run-single-agent.sh infrastructure/environment-validator`
  runs one agent standalone against the live MCP server via `claude-run`,
  with the correct scoped `--allowedTools` (see below).
- **`container-tests/lib/common.sh`, `watch-run.sh`, `lib/format-log-line.mjs`**
  — added 2026-08-22 during T2 debugging. `common.sh` (`ensure_mcp_deps`,
  `run_claude`, `ALLOWED_TOOLS`) is now sourced by both `run-full-workflow.sh`
  and `run-single-agent.sh`, deduping what used to be duplicated verbatim
  across them. `watch-run.sh` tails `workspace/.session-log.jsonl` (through
  `format-log-line.mjs`, since `jq` isn't assumed present) for live progress
  — `claude -p` buffers all its own output (and any MCP server stderr) until
  the whole session completes, so the session log file is the only channel
  that actually updates live; run it in a separate terminal while a workflow
  is in progress.
- **`container/workflows/BASE-WORKFLOW.md`** — added 2026-08-22, parallel to
  `BASE-AGENT.md`: holds the coordinator-role framing (moved out of
  `BASE-AGENT.md`, since it's about workflow orchestration, not per-agent
  behavior, and doesn't apply to a standalone single-agent test run) plus
  baseline Prerequisites, Error Handling, and a Workflow Completion
  template. `website-workflow.md` now points to it and only states what's
  actually website-specific.
- **All 6 T3 agents, added 2026-08-23 as the new standing build-ahead
  methodology** (see the note above the roster table) — built and wired
  into `website-workflow.md` before any T3 spec ran. **Not yet validated
  live.**
  - **`container/agents/design/architecture-designer.md`** — candidate,
    after Deployment Planner, before Data Model Designer. Plans route
    groups, the public/admin split, and how the auth boundary is enforced
    (route-group-level middleware, not per-page checks that are easy to
    forget) when the spec has a login-gated admin section plus at least one
    CRUD resource. Also the reactive destination for `website-workflow.md`'s
    "issue looks architectural" decision point, which previously had
    nowhere to route since this agent didn't exist.
  - **`container/agents/design/data-model-designer.md`** — candidate, after
    Architecture Designer, before Visual Designer. Designs the Prisma
    schema/relationships for every persistent, admin-managed resource —
    Prisma chosen for the same "well-audited established tool" reasoning as
    Auth.js, giving Backend Developer type-safe queries and a real
    migration workflow instead of raw SQL.
  - **`container/agents/develop/backend-developer.md`** — candidate, after
    Test Writer, before Functional Testing. Applies the DB migration,
    implements login/session issuance, and builds CRUD API routes with
    validation and an explicit per-route authorization check (not relying
    on the middleware boundary alone). A missing `DATABASE_URL` when the
    spec genuinely needs one is a hard blocker (same precedent as Image
    Curator's missing-API-key case), not a log-fallback case.
  - **`container/agents/validation/functional-testing.md`** — candidate,
    same trigger as Backend Developer, runs immediately after it. Reruns
    its test suite independently and directly probes every CRUD route
    (valid/invalid/unauthenticated) before Frontend Developer builds UI on
    top of the API — the backend-layer equivalent of E2E Testing. Treats an
    auth-boundary bypass as its highest-severity possible finding.
  - **`container/agents/debug/logic-debugger.md`** — reactive, not a
    workflow step (like `test-failure-debugger`/`build-error-debugger`/
    `runtime-error-debugger`). Already referenced by name in
    `frontend-developer.md`'s Error Handling ("logically inconsistent...
    call logic-debugger") since before this agent existed. Classifies a
    reported behavior as a genuine logic bug vs. a requirement
    misunderstanding, proven via reproduction either way — and for an
    authorization-shaped bug specifically, checks whether the same class of
    issue exists on other routes before declaring the fix complete, not
    just the one reported case.
  - **`container/agents/validation/security-audit.md`** — core (always
    runs), after Accessibility Testing, before Deployment Executor. Same
    depth-scaling shape as Visual Validation/Accessibility Testing:
    baseline checks for every project (no exposed secrets, no unsanitized
    HTML injection path), real depth (parameterized-query-only enforcement,
    session cookie security, an independently-verified rejection of an
    unauthenticated admin request — deliberately overlapping with
    Functional Testing's own auth check, from a different angle, not
    redundant) only when the project actually has a database or auth.
    First tier this agent has real material — no T1/T2 spec ever had a
    database or login.
- **`container/agents/infrastructure/deployment-planner.md`** — extended
  2026-08-23 to also decide database and auth strategy per-project (default:
  `DATABASE_URL`-via-Postgres, Auth.js Credentials provider), same
  judgment-call-with-a-default pattern as its existing platform/framework
  decision. Zero effect on any T1/T2 spec — this only activates when a spec
  actually needs persistent/admin-managed data.
- **`container/workflows/website-workflow.md`** — extended 2026-08-23 from
  13 steps to 18 (11 core, 7 candidate) to wire in all 6 new T3 agents.
  Broadened framing per an explicit user call: one workflow file handles
  every complexity level this project type covers (a single static page
  through a database-backed admin app), rather than forking a separate
  workflow file per tier — extended in place instead. Every debugging agent
  this workflow can call now exists (`logic-debugger` was the last one).
- **`specs/tier-3-portfolio-with-admin/`** — 3 spec variants added
  2026-08-23, all at once rather than starting with 1 (a deliberate
  departure from T1/T2's "prove the pipeline with 1 first" discipline, per
  an explicit user call: generate all 3 up front so they collectively
  exercise the new agents in different ways from the start).
  - `aldercrest-design-studio.json` — single CRUD resource (Project), no
    relationships. The baseline variant: proves the auth/database/CRUD
    pipeline before the other two add real complexity. `brand_colors`
    explicit, `customer_info` populated. **Passed live 2026-08-23** — on
    the *second* attempt (first hung inside Backend Developer, see the
    incident note below; retry succeeded cleanly after the 3 structural
    fixes). All 18 applicable steps complete, zero escalations, first live
    validation anywhere for `Architecture Designer`, `Data Model Designer`,
    `Backend Developer`, `Functional Testing`, and `Security Audit` — all
    five passed. Project Manager's step-selection extended its perfect
    track record to all 3 of T3's candidate triggers. Real defects caught
    and fixed autonomously: a WCAG AA contrast failure (2 rounds — the
    first fix was incomplete, caught on re-audit), a schema mismatch
    against pre-existing live database state (from the hung first
    attempt), and a genuinely obscure bug where Next.js's `.env` loader
    silently mangled a bcrypt hash's `$` characters. `Logic Debugger` and
    `Runtime Error Debugger` remain unexercised — no genuine crash or
    business-logic bug occurred. Deployed to
    `workspace-wine-omega-70.vercel.app`, with login/auth boundary
    independently re-verified against the live URL post-deploy. See
    `../autocatalysis-runs/run-2026-08-23_133726-tier3-aldercrest-design-studio-SUCCESS/REPORT.md`.
    `marlowe-finch-law-partners.json` and `salt-and-ember-supper-club.json`
    below are **not yet run**.
  - `marlowe-finch-law-partners.json` — a real foreign-key relationship
    (Case Study belongs to Practice Area) plus a third, unrelated resource
    (Attorney) with a rich-text bio field that must be sanitized before
    rendering — stresses Data Model Designer's relationship design and
    gives Security Audit a genuine XSS-shaped check. `brand_colors: null`,
    `customer_info` populated.
  - `salt-and-ember-supper-club.json` — two independent resources (Menu
    Item, Event) with no relationship, compound visibility logic (an event
    must be both published *and* still upcoming to show publicly — real
    Logic Debugger bait), and an explicit, stricter acceptance criterion
    requiring every admin-mutating API route to be independently verified
    against an unauthenticated request (not just inferred from the UI
    hiding buttons) — giving Functional Testing/Security Audit's checks
    explicit spec-level teeth rather than only implicit best practice.
    `brand_colors` explicit, `customer_info: null`.
- **`container/agents/validation/BASE-VALIDATION.md`** — added 2026-08-23,
  drafted live during the aldercrest T3 run after the user noticed the
  category-level pattern: parallel to `BASE-AGENT.md` (shared across every
  agent) and `BASE-WORKFLOW.md` (shared across every workflow), this is
  what's specifically shared within the Validation category. Consolidates
  3 patterns confirmed genuinely duplicated (not just suspected) across the
  validation agent files: "standard gate, not organic/optional" +
  depth-scales-with-complexity self-scoping (independently restated in
  `visual-validation.md`, `accessibility-testing.md`, `performance-testing.md`,
  `security-audit.md` — 4 files), "distinguish a genuine finding from a
  measurement/tooling failure" (`performance-testing.md`,
  `accessibility-testing.md`, `security-audit.md` — 3 files, with
  `security-audit.md` explicitly cross-referencing Performance Testing's
  version of content that wasn't actually centralized anywhere), and "you
  are a gate, not a fixer" (explicit in `e2e-testing.md`, implicit
  everywhere else). All 6 validation agent files (`e2e-testing`,
  `performance-testing`, `visual-validation`, `accessibility-testing`,
  `security-audit`, `functional-testing`) now say "See BASE-AGENT.md and
  BASE-VALIDATION.md" and had their restated copies trimmed to a
  cross-reference, keeping only genuinely agent-specific detail (e.g.
  performance-testing.md keeps its own dev-shm/Lighthouse-tracing specifics,
  just references BASE-VALIDATION.md for the general principle). **Explicitly
  not yet done**: the parallel `BASE-DEVELOP.md` idea, and the test-data-
  hygiene-against-shared-persistent-state lesson from this same run (see
  the aldercrest REPORT.md) — that one spans Develop and Validation both,
  doesn't fit a category file cleanly, and still needs a home (candidate:
  `BASE-AGENT.md` itself, since it's really about behaving around state that
  outlives your own run, a concern broader than either category).

## Explicitly NOT built yet

- **17 of 40 planned agents, as of 2026-08-23** (this note went stale for a
  while before T2/T3 — trust the roster table above over this list if they
  ever disagree again). All 9 Dev Advisors; `Dependency Resolver`,
  `OS Troubleshooter`, `Process Manager` (Infrastructure, all T5);
  `Session Logger`, `Workflow Coordinator`, `Stuck Detector`, `Reporting`
  (Management, T4/T5); `Requirements Tracer` (Validation, T5).
- **Test project specs #4–#5** (SaaS app, community forum) — #1 (T1), #2
  (T2), and #3 (T3) all now have specs written; only #4/#5 remain entirely
  unwritten.
- **T3 specs not yet run at all.** All 3 T3 spec variants were written
  2026-08-23 but none have executed yet — see "Built (this session)" above.
- **Consistency reruns.** T1's test project has passed fully 3 times (2 of
  3 as of the note this replaced, since completed — see the per-spec
  `REPORT.md` files under `../autocatalysis-runs/`). T2 has 2 spec variants
  passed live. T3 has 0 runs yet. `plans/step-1/testing-plan.md`'s Phase C
  "3 runs" guidance was written with identical reruns in mind;
  `TESTING-CONVENTIONS.md`'s "Spec variety within a test tier" convention
  is what's actually been followed instead — 3 *distinct* variants per
  tier, not 3 runs of one.

## Recommended next steps, in order

1. ~~`docker compose build`~~ — **done 2026-08-21**, built clean, no breaks.
2. ~~`npm install` in `container/mcp/` + smoke-test the tool surface~~ —
   **done 2026-08-21**, all 14 tools verified via
   `container-tests/mcp/smoke-test.mjs`.
3. ~~Resolve local auth (API key vs. subscription) via `claude-run`~~ —
   **done 2026-08-21**, see below.
4. ~~Wire Claude Code up to the MCP server inside a running container and run
   `environment-validator` alone against it~~ — **done 2026-08-21**, passes
   cleanly. See `container-tests/run-single-agent.sh` for how to run any
   other agent the same way.
5. ~~Run the other agents standalone, then chain through the full
   workflow~~ — **done 2026-08-22**: `visual-designer` → `test-writer` →
   `frontend-developer` → `e2e-testing` → `test-failure-debugger` →
   `deployment-agent`, all passing, ending in a real deployed site
   (see `container-tests/TEST-LOG.md` for the full run, including 2 real
   infra bugs found and fixed along the way). Done as a manual chain
   (separate `claude -p` invocation per agent), not yet as one unattended
   autonomous session.
6. ~~Run a real unattended autonomous session (not a manual chain)~~ —
   **done 2026-08-22**: `container-tests/run-full-workflow.sh`, one
   continuous session given only the workflow file, self-orchestrated all
   6 steps with **zero manual intervention** — including finding and
   correctly fixing a genuinely new bug (Lighthouse/Chrome tracing failure
   from the container's small `/dev/shm`) entirely on its own. See
   `container-tests/TEST-LOG.md`, "Run 2."
7. ~~Write the remaining T1 agents~~ — **done 2026-08-22**:
   `deployment-planner`, `deployment-executor`, `build-error-debugger`,
   `performance-testing`. T1 is now fully built (11 of 11). None of these
   4 have actually been run yet, though — written but unverified.
8. ~~Run the 3 `specs/tier-1-simple-static-page/` variants
   (`artisan-bakery.json`, `fitness-studio.json`, `photography-studio.json`)~~
   — **done 2026-08-22**: all 3 passed (zero retries/escalations on
   artisan-bakery and fitness-studio; photography-studio hit an external
   Claude Code session-limit interruption mid-run, resumed cleanly with no
   rework once the limit reset — the MCP-persisted project state survived
   the interruption). 9 of T1's 11 agents got real live exercise;
   `test-failure-debugger`/`build-error-debugger` still haven't
   triggered — every real failure so far (Lighthouse `/dev/shm` tracing, a
   contact-form `fetch()` hang) got self-resolved inside
   `frontend-developer` without a hand-off. See
   `container-tests/HANDOFF-T1-TESTING.md` and the per-spec `REPORT.md`
   files under `../autocatalysis-runs/`.
9. ~~Fix recurring container infra friction found across all 3 T1 runs~~ —
   **done 2026-08-22**: `/opt/playwright-browsers` was chmod'd read-only
   for the `dev` user (EACCES on every no-op `playwright install` retry)
   and Docker's default 64MB `/dev/shm` broke Lighthouse tracing (forcing
   `--disable-dev-shm-usage` rediscovery each run). Both fixed at the
   `Dockerfile`/`docker-compose.yml` level (`chown` the browsers dir to
   `dev`; `shm_size: 1gb`) and verified inside a fresh container.
10. ~~Build `Image Curator`, a T2 spec that exercises it, and run it live~~
    — **done 2026-08-22**: `image-curator.md` written and wired into
    `website-workflow.md`; `specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`
    written (1 variant, same "start with 1 to prove the pipeline" discipline
    as T1) and **passed live** — 9/9 agents, zero escalations, 12 real
    Pexels gallery images + 2 About images sourced, deployed to
    `workspace-wine-omega-70.vercel.app`. Along the way: found and fixed a
    real infra bug (`container/mcp/node_modules` missing in a fresh
    worktree — see the session notes below), refactored the launcher
    scripts and added `BASE-WORKFLOW.md`, and added `watch-run.sh` for
    live-watching a run. Full account:
    `../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
    This spec didn't need any agent beyond `image-curator` — `UX Designer` /
    `Integration Developer` / `Process Manager` / `Runtime Error Debugger` /
    `Visual Validation` / `Accessibility Testing` are still the other T2
    candidates, none built yet; build the next one against whatever a
    future T2 variant actually needs.
11. Continue through test projects #3–#5, adding agents as each one's
    requirements demand them (auth, database/CRUD, search) — build agents
    against real, encountered need rather than writing all remaining agents
    speculatively.

## Open questions for a future cloud deployment

- Whether `requestEscalation` should get a formal cloud-side equivalent (e.g.
  a `project_errors` row or a dedicated internal endpoint) now, or be
  designed when that work actually starts.
- Whether a separate external MCP proxy service is needed at all, vs. the
  in-container server calling a project-tracking API directly when running
  in a cloud mode — leaning toward the latter for simplicity; see the
  architecture discussion captured in project notes.

## Resolved this session (2026-08-21)

- **Claude Code CLI invocation and auth.** `--bare` mode strictly requires
  `ANTHROPIC_API_KEY` and never reads OAuth/keychain auth (confirmed via
  `claude --help`) — a plain `claude --bg --bare` invocation would have
  silently forced metered API billing. For personal testing without buying
  API credits, `container/bin/claude-run.sh` (baked into the image as
  `/usr/local/bin/claude-run`) reads a single `CLAUDE_AUTH_TOKEN` from
  `.env`, routes it to `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` by
  prefix (`sk-ant-oat*` = OAuth/subscription, else = API key — the two can't
  coexist since API key silently wins if both are set), and execs `claude`
  without `--bare`. Verified end-to-end inside the built image:
  `claude-run -p "..."` returns a real model response under subscription
  auth. A real paying-customer deployment would still need a real
  `ANTHROPIC_API_KEY` per-project for metered billing — this wrapper is a
  local-testing convenience, not something to carry into a billed service.
- `environment-validator.md` updated to check for either
  `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` rather than hard-requiring
  the former, to match.

## Resolved this session (2026-08-22)

- **`apt-get` could hang forever inside the container — fixed at the root
  cause.** Found during chained agent testing (see
  `container-tests/TEST-LOG.md`, Step 4): a workspace-local
  `npx playwright install --with-deps chromium` triggered `apt-get install`
  of service-affecting libraries, and Ubuntu 22.04's `needrestart` package
  prompted interactively ("which services should be restarted?") with no
  tty to answer it — `DEBIAN_FRONTEND=noninteractive` doesn't reliably
  survive the `su root -c "..."` escalation used here (no `sudo` in this
  image). Result: an indefinite hang with zero automatic recovery; required
  manually killing the process tree via `docker exec --user root ... kill -9`
  to unblock it. Fixed by adding `/etc/needrestart/conf.d/no-prompt.conf`
  (`$nrconf{restart} = 'a'`) plus `NEEDRESTART_MODE=a`/`NEEDRESTART_SUSPEND=1`
  to the `Dockerfile` — verified with a full rebuild (reinstalled the exact
  package set that hung before, no hang) and a targeted test installing
  fresh service packages (`cron`, `rsyslog`), which completed in 3.2s with
  no prompt. `BASE-AGENT.md` also updated so agents never need
  `--with-deps` in the first place (system Playwright deps are already
  baked into the image).
- **Deliberately not fixed:** `execute_command` still has no timeout, so
  any *other* cause of a hung command would still block indefinitely. This
  was a conscious call — fix root causes as they're actually found rather
  than build generic defensive infrastructure pre-emptively — revisit if
  this class of problem recurs with a different underlying cause.
- **Removed fixed retry counts ("3 attempts") from the escalation ladder.**
  Found via chained testing: a numeric threshold encourages mechanically
  repeating the same fix rather than reasoning about whether there's
  anything meaningfully different left to try — and it doesn't account for
  a case proven unfixable on the *first* attempt (which happened: see
  `container-tests/TEST-LOG.md` Step 4/5). `BASE-AGENT.md`'s escalation
  ladder, `frontend-developer.md`, `project-manager.md`'s stuck detection,
  and `website-workflow.md`'s decision points all updated to a qualitative
  trigger ("out of meaningfully different things to try") instead.
- **Added `test-failure-debugger`** (see above) — the first debugging agent,
  written in response to a real case rather than speculatively. First real
  run: correctly diagnosed and fixed the `contact-form.spec.ts` bug via a
  proper isolated-repro proof (verified via `git show` on its commit).
- **Fixed a second real infra bug: Chromium invisible to the `dev` user.**
  The build-time global Playwright install runs as `root` (before `USER dev`
  in the `Dockerfile`), caching browsers under `/root/.cache/ms-playwright`
  — invisible to `dev`, who runs everything at runtime. This is what caused
  the recurring "Chromium missing" hiccups `test-writer`,
  `frontend-developer`, and `e2e-testing` each separately self-fixed earlier
  in this session — not flakiness, a structural gap that would've recurred
  on every fresh container indefinitely. Fixed by setting
  `PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers` before the install
  step (shared, not tied to any user's home dir) plus `chmod -R a+rX` after.
  Verified: fresh container, `dev` user, full 36-test suite — **36 passed
  (1.2m)**, real per-test timings, zero install step needed.
- **First live agent run: `environment-validator`, via `container-tests/run-single-agent.sh`.**
  Passes cleanly end to end. Two real findings along the way:
  - **Auth env vars aren't visible to `execute_command`.** Claude Code
    deliberately doesn't pass its own auth (`ANTHROPIC_API_KEY` /
    `CLAUDE_CODE_OAUTH_TOKEN`) through to spawned MCP servers — sensible
    credential isolation, not a bug — so a shell-level check for them via
    `execute_command` will always fail, and is redundant anyway (if the
    agent is executing at all, Claude's own auth already succeeded).
    `environment-validator.md` Step 3 rewritten to drop that check entirely.
  - **`git init` needs `safe.directory` + a committer identity.** The
    bind-mounted `/workspace` has a different owning UID than the `dev`
    user, so git refuses to operate on it by default. Rather than have every
    fresh container improvise this fix at runtime, `Dockerfile` now runs
    `git config --global --add safe.directory /workspace` plus a default
    `user.name`/`user.email` at build time. Confirmed: `git init` now
    succeeds on the first try with no improvisation needed.
- **Standard pattern for running an agent against the live MCP server:**
  use `--allowedTools` scoped to the exact `mcp__project-state__*` tool
  names (see `container-tests/run-single-agent.sh`), not
  `--permission-mode bypassPermissions` / `--dangerously-skip-permissions`.
  The broad bypass gets blocked by Claude Code's own safety classifier when
  invoked from within a session (since it looks like an unattended
  permission-escalation pattern); the scoped allowlist doesn't, and is more
  correct anyway — it enforces `BASE-AGENT.md`'s rule that agents only use
  MCP tools, never Claude's native Bash/Edit/Write.
- **Root-caused 4 consecutive `run-full-workflow.sh` failures on the first
  T2 attempt: `container/mcp/node_modules` doesn't exist in a fresh git
  worktree.** `container/mcp/` is bind-mounted from the host
  (`docker-compose.yml`), not baked into the image, and its `node_modules`
  is (correctly) gitignored — a worktree only carries git-tracked files, so
  it silently didn't come along, even though the main checkout's copy
  (installed once on 2026-08-21) was fine. Every attempt died at the very
  first MCP tool call any agent made (confirmed via the archived
  `workspace/` snapshots after each attempt — none contain
  `.project-state.json`, meaning `agentStarted` was never once successfully
  called); the inner agent, unable to detect or report this via its own
  (also-missing) MCP tools, improvised confusing native-tool fallbacks and
  misdiagnosed it as a permissions issue each time. An isolated
  `run-single-agent.sh` diagnostic misleadingly "worked" during
  investigation — only because it happened to run from the main checkout,
  not the broken worktree — which sent two rounds of `BASE-AGENT.md` edits
  chasing the wrong theory (native-tool habits, then `ToolSearch`
  discovery confusion) before the actual dependency gap was found and both
  rounds of edits were reverted. Fixed two ways: `npm install --prefix
  container/mcp` run once to unblock this worktree, and (the durable fix)
  both launcher scripts now auto-install it via a shared `ensure_mcp_deps`
  check before any container starts — see the scripts refactor below for
  why this couldn't live in `environment-validator.md` instead (if the MCP
  server never connects, Environment Validator's own reporting tools are
  among the ones missing).
- **Refactored `container-tests/run-*.sh` to dedupe shared setup, and added
  `container/workflows/BASE-WORKFLOW.md`.** `ALLOWED_TOOLS`, the
  `node_modules` pre-flight check, and the `docker compose run ... claude-run`
  invocation shape were duplicated verbatim across both launcher scripts;
  extracted into `container-tests/lib/common.sh` (`ensure_mcp_deps`,
  `run_claude`), which both scripts now source — each script is now just
  its own prompt text plus a couple of calls. Separately, `BASE-WORKFLOW.md`
  now holds what's generic across any workflow (the "you ARE the
  coordinator" framing — moved out of `BASE-AGENT.md`, since it's about
  workflow orchestration, not per-agent behavior, and doesn't apply to a
  standalone single-agent test run — plus baseline Prerequisites, Error
  Handling, and a Workflow Completion template), parallel to how
  `BASE-AGENT.md` is the shared base every agent file already points to.
  `website-workflow.md` now points to it and only states what's actually
  website-specific. Validated end-to-end via a real `run-single-agent.sh`
  call post-refactor.
- **Fixed a real (second occurrence of the same class of) secret-leak bug
  in `environment-validator.md`.** Step 3 never specified an exact command
  for checking optional env vars, so the agent improvised one each time —
  twice now producing a command (`${VAR:-unset}`, then a similar variant)
  that echoed the actual token values into tool output/logs instead of
  just presence/absence. Fixed by specifying the exact safe command
  (`env | grep -oE '^(NAME1|NAME2|...)=' | sed 's/=$//'`, which only ever
  outputs matched variable *names*) directly in the agent's instructions,
  with an explicit note not to improvise. If `GITHUB_TOKEN`/`VERCEL_TOKEN`/
  `PEXELS_TOKEN` values were exposed in a retained log from either
  occurrence, treat them as compromised and rotate.
- **No run has ever captured real token/cost data — fixed.** Discovered
  while scoping a token-usage-mitigation discussion for T2's remaining spec
  variants: `run_claude()` called `claude-run -p` with default text output
  and never redirected or captured it, so neither the aperture-photography
  success run nor its 4 failed predecessors left any usage numbers behind —
  only wall-clock durations in `REPORT.md`/`.session-log.jsonl`. Without
  real numbers, any tiering/restructuring decision would've been a guess.
  `run_claude()` (`container-tests/lib/common.sh`) now adds
  `--output-format json` and tees it to `/workspace/.claude-usage.json`
  (bind-mounted, so it archives to `autocatalysis-runs/run-*/` alongside
  `REPORT.md` via `reset-workspace.sh`) — this loses nothing visible live,
  since `claude -p` already buffers all its own output until the process
  exits. The field that actually matters for the single-continuous-session
  design (one `claude -p` call plays all 9 agent roles in sequence, see
  `run-full-workflow.sh`) is `usage.cache_read_input_tokens` /
  `cache_creation_input_tokens` — confirms or disproves whether that design
  is really getting the prompt-cache reuse it was assumed to get across
  steps, versus `--model` tiering per step (which the codebase doesn't do
  anywhere currently — no `--model` flag exists in either launcher script)
  but which would require breaking the monolithic session apart.
  **Validated 2026-08-22**: the `riverbend-conservation-trust` run's
  `.claude-usage.json` showed a ~137:1 cache-read:cache-creation ratio
  (26,544,677 : 194,174, only 362 tokens of genuinely fresh input across
  the whole 38-minute, 13-step run) — strong real evidence the
  single-session design is in fact getting the cache reuse it was assumed
  to get, a point against restructuring toward per-step model tiering
  without a much stronger reason.
- **Stray `next-server` process caused two false test failures in the
  `riverbend-conservation-trust` run, fixed at the root.** Frontend
  Developer manually started the built app (`npm run start &`) outside
  Playwright's own `webServer`-managed lifecycle, then tried to stop it via
  `pkill -f "next start"` — which doesn't match, since `next start`'s
  process renames itself to `next-server` once actually running. The stale
  server kept listening on the port, and Playwright's `reuseExistingServer`
  option reconnected to it instead of the fresh build, producing a
  transient failure Frontend Developer had to self-diagnose *twice* in one
  run (see `../autocatalysis-runs/run-2026-08-22_231048-tier2-riverbend-conservation-trust/REPORT.md`).
  Nothing in any agent file documented the correct kill pattern — Frontend
  Developer improvised the whole manual-start-and-kill sequence both times,
  the same "left to improvise → gets it wrong" shape as the
  `environment-validator.md` secret-leak bug earlier this session.
  First-pass fix just corrected the `pkill` pattern
  (`pkill -f "next-server"` instead of `"next start"`) — caught on review
  as still fragile: name-based pattern matching shouldn't be the *primary*
  mechanism for stopping a process you started yourself, since it depends
  on Next.js's internal process-title convention staying stable.
  Second-pass fix (`NEXT_PID=$!` as a shell variable, bypassing
  `npm run start` so `$!` is the real server's PID, not npm wrapper's) was
  itself caught as broken on further review: `execute_command`
  (`project-state-server.js`) runs every call in its own fresh subshell via
  Node's `execAsync` — no state, including shell variables, survives
  between separate `execute_command` calls, so a PID captured into
  `NEXT_PID` in a start call is already gone by the time a later call tries
  to use it. Corrected a third time the same day: `BASE-AGENT.md` now
  specifies writing the PID to a **file** in the same call that starts the
  server (`./node_modules/.bin/next start & echo $! > /tmp/next-server.pid`)
  and reading it back in the later call that stops it
  (`kill "$(cat /tmp/next-server.pid)"`) — the only thing that actually
  survives across calls. `pkill -f "next-server"` remains a fallback for
  cleaning up an orphan from an earlier, unrelated invocation only — the
  one case where no PID was ever captured to begin with. Three review
  passes to get a one-line fix right; worth remembering next time something
  here looks trivially simple.

## Resolved this session (2026-08-23)

- **Backend Developer hung for 20+ minutes on the first live T3 run
  (`aldercrest-design-studio`), froze the whole session with zero recovery
  possible, and the transcript is permanently unrecoverable — root cause
  found, three fixes made.** Reconstructed entirely from file timestamps
  (the session log had zero entries after `backend-developer started`):
  between 10:55:17–10:59:15 UTC it correctly wrote everything — `lib/prisma.ts`,
  `lib/auth.ts` (NextAuth v4 config), the NextAuth API route,
  `middleware.ts` (the auth boundary), validation, both public and admin
  CRUD API routes, `.env.local`, and genuinely **applied a real migration to
  the live Neon database** (`prisma/migrations/20260823105720_init/`) —
  using the pinned Prisma v6 and NextAuth v4 versions correctly, `bcryptjs`
  (no native-compile risk) as expected. Then at 11:01 UTC it ran
  `npm exec next start -p 3000` — per its own instructions, to manually
  verify a real login and a real unauthenticated-request rejection before
  moving on — and that's the last thing that ever happened. `next start`
  never exits on its own; a single `execute_command` call invoking it
  without backgrounding never returns, and `execute_command` had no
  timeout, so the entire session froze with no way to notice, report, or
  recover. Confirmed via `docker stats`/`ps` the morning after (0.27% CPU,
  zero new files, zero process changes across two checks 10 minutes apart)
  before stopping it manually, per a standing instruction from the user the
  night before ("if backend developer is truly stuck we can stop the test").
  **Whether it skipped backgrounding entirely or backgrounded correctly and
  hung on a *later* call (e.g. an untimed `curl` probe) is unknown and now
  unknowable** — `--output-format json` only writes `.claude-usage.json` at
  clean completion (0 bytes on this run), the container was `--rm`'d on
  stop so `docker logs` no longer works, and Claude Code's own internal
  session transcript was never bind-mounted, so it was deleted with the
  container. This was explicitly anticipated and deliberately deferred once
  already: the 2026-08-22 "apt-get could hang forever" entry above states
  *"Deliberately not fixed: `execute_command` still has no timeout... revisit
  if this class of problem recurs with a different underlying cause"* — it
  just did, in a completely different agent and situation, confirming that
  was the right thing to watch for rather than over-fix pre-emptively.
  Three fixes, all deliberately structural rather than guessing at the
  specific instructional gap (since we can't confirm what it actually was):
  1. **`container-tests/lib/common.sh`**: `run_claude()` switched from
     `--output-format json` to `--output-format stream-json --verbose` —
     writes one JSON object per line as events actually happen instead of
     buffering the whole session into one object printed only at clean
     completion. A future hang leaves a real, inspectable transcript up to
     and including the exact command that froze, instead of nothing. The
     summary/cost fields now live in the *last* line of
     `.claude-usage.json`, not the whole file as one object — read
     accordingly when writing a future `REPORT.md`.
  2. **`container/mcp/project-state-server.js`**: `execute_command` now has
     a 10-minute backstop timeout (`COMMAND_TIMEOUT_MS`, override via env
     var) — generous enough for any legitimately slow command (a big
     install, a slow build) but bounded, so a hang costs minutes of a
     wasted run instead of an indefinitely stuck session. On timeout, the
     tool returns a clear message explaining the command didn't return on
     its own and pointing at `BASE-AGENT.md`'s backgrounding guidance,
     rather than a generic timeout error — the point is to make the *next*
     agent's `agentFailed`/escalation actually useful, not just to unstick
     the process.
  3. **`container/agents/BASE-AGENT.md`**: new "Avoiding Unrecoverable
     Hangs" section (between Error Handling Framework and Decision-Making
     Framework, not buried in Conventions) stating the general principle —
     a hung command is worse than any handled failure because it breaks the
     Error Handling Framework itself (`agentFailed`/`requestEscalation`
     both require you to still be running) — rather than only the
     Next.js-specific worked example that already existed. Deliberately
     *not* duplicated into `backend-developer.md`/`functional-testing.md`
     specifically: since the actual point of failure is unconfirmed, a
     targeted instruction fix would be guessing: the general principle plus
     the two structural fixes above give the *next* occurrence (if any) real
     evidence to diagnose from, rather than accumulating unconfirmed
     agent-specific patches the way the `pkill` guidance did three times in
     a row before the real fix was found.
- **The aldercrest T3 run deployed twice — root cause found, fixed by
  splitting Deployment Executor into two agents.** User noticed 2 versions
  of the site in the Vercel dashboard shortly after the run reported
  success. Initial hypothesis (two parallel container processes racing on
  the same bind-mounted workspace, prompted by the earlier `b8lx85vqf`
  background-task "killed" notification mid-run) was **ruled out** by the
  archived workspace's `git log`: a completely clean, linear, single-branch
  history, one commit per step, no duplicate or conflicting commits — two
  processes genuinely committing to the same repo concurrently would not
  produce that. `vercel ls` showed the real evidence instead: two
  "Production/Ready" deployments of the `workspace` project exactly ~1
  minute apart, both timestamped inside the single window the session log
  showed as one Deployment Executor step. Root cause: `deployment-executor.md`'s
  own Step 3 curled the raw URL `vercel deploy` returned and treated any
  non-200 as a failure, retrying the deploy once — but Vercel's
  deployment-protection setting can legitimately redirect (302) the *raw
  per-deployment* URL even on a fully successful production deploy, a
  distinction this project had already learned and written up in the
  aperture T2 `REPORT.md` ("the raw per-deployment URL... returns 302 due
  to Vercel's deployment-protection redirect... the aliased production
  domain... is the correct public URL") but never fed back into the agent's
  own instructions — the same "lesson learned narratively, never
  propagated to the agent file" gap this session has now hit more than
  once. The false-negative curl check triggered the built-in retry-once
  logic, redeploying already-correct code and producing a second, genuinely
  separate production deployment — not a race condition, a single clean
  session that (harmlessly, since both deployments were identical) deployed
  twice.
  **Fix, per an explicit user call — verification is now a separate agent
  with multiple independent methods, not one probe:**
  - **`container/agents/infrastructure/deployment-executor.md`** trimmed
    to execution only — deploys, captures whatever URL Vercel returns,
    hands off. No longer curls it, no longer retries based on what that
    curl returns.
  - **`container/agents/infrastructure/deployment-validator.md`** — new,
    the actual last step. Verified against the real Vercel CLI before
    writing (`vercel inspect <url> --token=... --json` returns an
    authoritative top-level `readyState` field, confirmed `"READY"` on a
    real deployment; `vercel alias ls --token=...` reliably discovers the
    stable production alias domain — confirmed it correctly listed
    `workspace-wine-omega-70.vercel.app` as an alias of the raw
    deployment URL). Uses three genuinely different signals: Vercel's own
    `readyState` (sidesteps HTTP ambiguity entirely, since it's not an
    HTTP probe), an HTTP check against the *discovered* alias domain
    (never the raw URL), and a content-level check of at least one real
    page (not just a status code). Only reports a failure when signals
    actually disagree or agree on a real problem — a redirect from the raw
    URL alone, with a healthy `readyState` and working alias, is
    explicitly *not* treated as a finding.
  - **`container/workflows/website-workflow.md`** extended from 18 steps to
    19 (12 core, 7 candidate) — `Deployment Validator` added as the new
    final step after `Deployment Executor`, with its own Decision Point
    entry explicitly naming the false-negative pattern as expected
    behavior, not a finding.
  **Validated live 2026-08-23, via a targeted retest rather than a full
  rerun** (efficiency call: the split only touches the last 2 of 19 steps,
  so re-running everything before it would have cost ~$14/~100min to
  re-confirm work already proven twice; instead restored the archived
  successful `aldercrest-design-studio` build — including its intact
  `.vercel/project.json` project link — and ran `deployment-executor` then
  `deployment-validator` via `run-single-agent.sh` against it, for under $1
  and a few minutes). Result: **exactly one new production deployment**
  (`workspace-9kb843w7g-300-sxd.vercel.app`, confirmed via `vercel ls` —
  the prior incident's duplicate pair from `workspace-m0qb9lwma`/`-78qr4ubyx`
  is still there historically, untouched, but no new duplicate was
  created). `deployment-executor` captured Vercel's own reported URL with
  zero curl-based verification or retry, as intended — and it turned out
  `vercel deploy --prod` itself reports the production alias directly when
  one already exists, not just the raw per-deployment URL, so this
  particular case didn't even exercise the redirect scenario. `deployment-validator`
  ran all three intended methods for real (confirmed via the raw tool
  calls in `.claude-usage.json`, not just trusting its own summary):
  `vercel inspect --json` (`readyState: READY`), `vercel alias ls`
  (correctly discovered both aliases, matching what Deployment Executor
  reported), and a real HTTP + content-level check (200, business name
  found on the homepage) — not a rubber-stamp pass.
