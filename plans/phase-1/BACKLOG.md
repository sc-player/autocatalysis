# Backlog

Deferred decisions, open questions, and follow-up work surfaced across this
project's documentation and live testing — collected here so they don't get
lost in git history's own commit-by-commit narrative. Add an item the
moment something gets deferred; delete it the moment it's actually resolved
(a good commit message covers the record from there, don't leave it stale
here).

Moved into `implementation-status/` (2026-08-30) alongside `STATUS.md`,
`AGENT-STATUS.md`, and `CHANGELOG.md` — see `STATUS.md` for how those
files related at the time. Moved again (2026-09-12) to `plans/phase-1/`,
next to the rest of Phase 1's own planning docs and `AGENT-STATUS.md`
(moved the same day), since this file tracks Phase 1's open work
specifically rather than cross-phase build/session history.
`CHANGELOG.md` itself was removed the same day — git commit history is
detailed enough in this repo to serve as the changelog going forward, so
any "see `CHANGELOG.md`'s X entry" pointer below is now a pointer to
`git log` around the date named instead.

This is a first pass swept from all project documentation on 2026-08-23 —
not yet reviewed/prioritized with the user. Leaned inclusive: some of these
may turn out not worth doing on review.

---

## Surfaced live by the T6/parcelline run (2026-09-02, run complete — 22/22 acceptance criteria met, deployed, independently validated)

Full list from watching the run live plus a scratch-file pass afterward.
Run itself succeeded (see `CHANGELOG.md`/the archived `REPORT.md` at
`../autocatalysis-runs/run-2026-09-02_094632-tier6-parcelline-SUCCESS/`) —
everything below is process/tooling follow-up, not a build defect. Next
step: work through these as a batch.

- **Pure-discretion mechanisms don't work in this system — confirmed as a
  project-wide pattern, not a one-off gap, via a full audit of every such
  mechanism against this project's entire run history (2026-09-02).**
  Started from `progressUpdated` looking unused on the parcelline run;
  widened into auditing every mechanism in `container/agents/` whose only
  trigger is another agent's own in-the-moment judgment call (no upfront
  Workflow Planner judgment, no concrete failure forcing the question).
  **19 such mechanisms found. 18 have never fired once, ever, across all
  30+ archived runs (`../autocatalysis-runs/`):**
  - All 9 Dev Advisors (`accessibility-expert`, `api-design-expert`,
    `nodejs-expert`, `performance-expert`, `react-expert`,
    `responsive-design-expert`, `security-expert`, `sql-expert`,
    `typescript-expert`) — `BASE-AGENT.md`'s Decision-Making Framework:
    "consult... when you judge it would genuinely help... no fixed
    trigger." **0 calls, all 9, ever.** **Real fix applied (2026-09-02)**:
    user's own framing — "a step where we determine if/which advisor could
    help with this unit of work... basically part of 'determine the
    work.'" Added to `BASE-AGENT.md`'s Universal Work Cycle itself: for
    each meaningfully distinct unit built (not every trivial loop
    iteration), explicitly checking the new Advisor catalog (also added,
    one line per advisor) against what the unit actually is is now a
    **required** part of "determine the work," with the determination
    logged via `eventLogged` either way. The *decision* stays genuine
    judgment (whether a given unit's domain actually matches an advisor,
    same as ever) — what changed is that making the judgment is no longer
    optional, closing the actual gap the audit found: not that judgment
    fails, but that nothing ever forced it to be exercised in the first
    place. Deliberately universal (every agent's Universal Work Cycle, not
    9 separate per-advisor-per-agent wirings) rather than the narrower
    per-pairing approach considered first (`api-design-expert`/Backend
    Developer, etc.) — same "keep it in the base, don't scatter it"
    conclusion as the dependency-resolution catalog fix just above.
    **Exercised live 2026-09-02 (the `backstop` T6 run, a spec deliberately
    engineered to give this the clearest possible shot) — did NOT fire.**
    Checked the raw `.session-log.jsonl` directly, not just the formatted
    log: zero occurrences of any advisor name and zero of the required
    "checked, no advisor domain applies" `eventLogged` call, across a run
    with real password-hashing/login, real SLA/report aggregation queries,
    and real async webhook retry logic (a race condition in it, found and
    fixed by `e2e-testing`) — `security-expert`/`sql-expert`/
    `nodejs-expert`'s exact domains, all genuinely present. The prose
    requirement in the Universal Work Cycle didn't translate into observed
    behavior. See `CHANGELOG.md`'s "T6 spec #2 (Backstop)" entry for full
    detail; this is now an open follow-up, not a closed fix.
  - 3 of the 4 debuggers (`build-error-debugger`, `logic-debugger`,
    `runtime-error-debugger`) — reactive, invoked on a concrete
    test/build/runtime/logic failure another agent can't resolve itself.
    **0 calls, all 3, ever.** (The 4th, `test-failure-debugger`, is the
    **one exception in the entire audit** — fired exactly once, on
    `grainline`, T5 — see below for why this one's different.)
  - All 3 infrastructure helpers (`dependency-resolver`,
    `os-troubleshooter`, `process-manager`) — reactive, invoked before a
    new package install / when a debugger's classification lands on
    "environment-level" / whenever a long-running process needs managing.
    **0 calls, all 3, ever.** `os-troubleshooter`/`process-manager` are
    plausibly genuine "hasn't come up yet" cases (no run has hit a real
    environment failure or needed manual server lifecycle management
    beyond what the calling agent handled inline). **`dependency-resolver`
    is NOT excused the same way — checked directly against every archived
    run's actual `package.json`** (2026-09-02): `bcryptjs`/`zod` get added
    the moment auth/validation is needed, every T3+ run, with zero
    resolution; `sharp`, `sanitize-html`/`isomorphic-dompurify`,
    `embedded-postgres` each appear in exactly one run for a genuine
    spec-specific need; `vitest`/`@axe-core/playwright`/`lighthouse` are
    present in *some* runs with an obvious matching need (a T3+ auth
    surface, an accessibility-testing pass, a performance-testing pass)
    and absent in *other* runs with the same need — inconsistent, not
    policy-driven, exactly the drift a real resolution step should
    prevent. The trigger condition ("a new third-party package not
    already in `package.json`") has fired dozens of times across this
    project's history, every time with zero consultation — this belongs
    in the same demonstrated-need bucket as the advisors, not the
    genuinely-dormant bucket. **Real root cause found and fixed
    (2026-09-02)**: `dependency-resolver.md` itself hardcoded "Next.js/
    React/TypeScript versions already in place" as the assumed baseline
    to resolve against, instead of reading Deployment Planner's actual
    recorded framework choice the way every other agent that needs it
    does (`getPreviousAgentOutput("deployment-planner")`) — fixed to read
    the real decision. This doesn't by itself explain the *zero
    consultations* (that's the broader discretion-mechanism question
    above), but it was a real, independent bug on top of it: even if
    something had consulted it, it would've been resolving against an
    assumed stack, not the actual one, for any project that ever deviated
    from the Next.js default. Broader sweep of the whole `container/agents`
    tree for the same class of hardcoded-default-stack assumption (2026-
    09-02): every other Next.js/Prisma/React mention checked out as a
    legitimate current-default framing (advisors like `react-expert`/
    `nodejs-expert` are deliberately scoped to the current stack by name,
    same pattern as the platform-named skills; `sql-expert.md` already
    hedges with "Prisma schema or equivalent"; `security-audit.md`'s
    Prisma-specific injection check and `performance-testing.md`'s
    Next.js-specific build-output parsing are consistent with the rest of
    the system's "this is the current default, revisit when a second real
    stack appears" discipline) — `dependency-resolver.md` was the one
    genuine contradiction, since its whole job is resolving against the
    *actual* stack, not an assumed one. **Real fix applied (2026-09-02),
    not just documented**: the common case doesn't need this to be an
    agent at all — it's a bounded procedure (confirm the package, resolve
    the version, install into the right manifest section, verify the
    build, commit), the same shape `pid-file-backgrounding` already is.
    Extracted `container/skills/dependency-resolution.md` (generalized
    per user request beyond just `package.json`/npm — distinguishes
    `runtime`/`test`/`build` dependency placement, and explicitly flags
    that a non-Node stack needs its own manifest/package-manager mapping
    in Phase 1, not designed speculatively now) and made it a **required**
    step — not a discretionary consult. **Went one step further than a
    single-category fix, then simplified once more** (user's own framing,
    2026-09-02: "any agent may need to install dependencies... we can't
    fully anticipate when skills are needed," then "keep all skills in the
    base-agent, I think the develop agents can figure out which skills
    they need"): added a full skills catalog to `BASE-AGENT.md` itself
    (every skill that exists today, one line each, read by all 42 agents)
    with `dependency-resolution` stated there as required project-wide.
    Deliberately did **not** also duplicate the reference in each Develop
    agent's own "## Skills Used" — `BASE-DEVELOP.md`'s pointer and the
    4 individual agent-file mentions were all removed again, since the
    catalog entry already says "required" and a scattered copy adds
    bookkeeping, not additional signal (each agent still keeps its own
    Skills Used entries for the genuinely step-specific skills, e.g.
    `nextauth-credentials-setup` at `backend-developer.md`'s Phase 3 —
    just not this one, which applies universally rather than at one known
    point). `dependency-resolver.md` (the agent) stays, rewritten to be
    the escalation path for the genuinely hard case (a non-trivial
    conflict, real ambiguity between two options) — exactly the
    `pid-file-backgrounding`/`process-manager.md` relationship, applied
    here. **Exercised live 2026-09-02 (`backstop`, designed to need 2
    genuinely new runtime dependencies — `jsonwebtoken`/`bcryptjs` — with
    no real ambiguity about which package) — did NOT fire, and the bypass
    is directly visible in the commit history.** Both packages were
    hand-written straight into `package.json` inside `data-model-
    designer`'s own commit, not by any of the skill's 3 named callers
    (`backend-developer`/`frontend-developer`/`integration-developer`). No
    dedicated `<agent>: add <package> for <need>` commit, no
    build-verification step tied to the addition, no skill invocation at
    all — the same bypass the fix was meant to close, just quieter (a
    package silently appearing in the manifest is harder to notice than an
    agent visibly never calling a named tool). See `CHANGELOG.md`'s "T6
    spec #2 (Backstop)" entry; this is now an open follow-up, not a closed
    fix.
  - All 3 discretionary Base/Management Agents (`session-logger`,
    `workflow-coordinator`, `stuck-detector`) — `WORKFLOW.md`: "invoked at
    Project Manager's own judgment... not something Workflow Planner
    judges against the spec up front." **0 calls, all 3, ever.**
  - `progressUpdated` (the original finding, folded in here): 3 total
    calls across 9 full runs since `agent_slug` became attributable
    (2026-08-24), 2 of them `project-manager`'s own — effectively the same
    pattern as the 18 agents above, just a tool call within an agent
    rather than a whole separate agent. Full detail preserved: since
    2026-08-24, every `progressUpdated` call across 9 full runs (marlowe-
    finch, salt-and-ember, basecairn, grainline, patchbay-collective,
    dice-and-ledger, switchback, terracotta-circle, plus one human-driven
    diagnostic session) is from `project-manager` except exactly 2 (both
    `backend-developer`, one in that diagnostic session) — parcelline's 1
    call is the only organic non-PM call ever, despite `BASE-AGENT.md`
    saying to call it "frequently." **Removed entirely (2026-09-02),
    not fixed the same way as the advisors.** First tried the same
    required-per-unit mechanism that fixed the advisors, then checked what
    `progressUpdated` actually *did* before shipping that — it turned out
    to write to a `state.progress` snapshot field (`.project-state.json`)
    with **zero consumers anywhere in Phase 1**: no report, no dashboard,
    nothing reads it. Its own tool description said so plainly:
    "Update customer-visible progress" — this is Phase 3 (Customer
    Experience) infrastructure, not a live-monitoring tool, despite
    looking like one. The actual live-visibility need (can a human
    watching a run tell "still working" from "stalled") is already served
    by `eventLogged`/`git_commit`'s own auto-logging, which agents already
    use constantly and naturally. Requiring more calls to populate an
    unread field would have been solving a Phase 3 problem with Phase 1
    effort. Removed the tool and handler from
    `container/mcp/project-state-server.js` (14 tools → 13, re-verified
    live via `container-tests/mcp/smoke-test.mjs` — all pass), the
    `state.progress`/`currentPhase` fields from the state shape, and every
    reference across `BASE-AGENT.md`, the 5 agent files that mentioned it,
    `WORKFLOW.md`, `common.sh`'s tool allowlist, `README.md`'s tool count,
    and the smoke test itself. Revisit if Phase 3 actually builds a
    customer-facing progress display — the tool's shape (an
    activity_description + milestone snapshot) is a reasonable starting
    point if that day comes, just not needed now.
  **The one real exception, and why it's different**: `test-failure-
  debugger` fired because a concrete, un-ignorable failure existed (a
  test actually failed) — not because an agent proactively judged "this
  would help." **Cross-check that confirms this is the right dividing
  line, not just "agents skip optional stuff":** `architecture-designer`
  — a *Workflow-Planner-judged conditional* agent, not purely
  discretionary — was actually included in **8 real runs**. So the
  failure mode isn't "agents never do anything beyond the bare minimum";
  upfront judgment (even conditional) works fine. It's specifically *pure
  in-the-moment discretion, with no upfront judgment and no concrete
  failure forcing the question*, that has ~0% traction as a mechanism —
  for 18 different mechanisms, across every tier, for weeks.

  **Status (2026-09-02): 10 of the 19 agent-shaped mechanisms fixed, plus
  `progressUpdated` (a related but separate, 20th finding) resolved a
  different way.** 10 fixed with the same underlying pattern — make the
  moment of judgment required, even though the judgment itself stays
  real: the 9 advisors (→ a required "does a domain apply" consideration
  in `BASE-AGENT.md`'s Universal Work Cycle, logged either way) and
  `dependency-resolver` (→ a required skill consultation, see below — the
  1 of the 3 infrastructure helpers actually confirmed to have a
  demonstrated, recurring need). `progressUpdated` looked like the same
  problem at first but turned out to be different on inspection — not
  unused because discretion failed, but because it wrote to Phase-3-only
  state nothing in Phase 1 reads. **Removed entirely rather than fixed**
  (see its own entry above) — applying the "make it required" fix would
  have just produced more calls populating a field nobody reads. That
  distinction — check what a mechanism actually does before assuming it
  needs the same fix as everything else in this list — matters more than
  the count.

  **Update, 2026-09-02, same day: live-tested via the `backstop` T6 run,
  mixed result.** Of the 2 testable "make it required" fixes, only 1
  actually changed observed behavior. `architecture-designer`'s separately
  widened trigger (a Workflow-Planner-judged conditional, not a purely
  discretionary mechanism — the same category that already had 8 real
  runs before this one) fired and did genuine design work. The advisor
  consideration and `dependency-resolver`'s required skill — the two
  purely-discretionary mechanisms actually fixed this session — **both
  failed to fire on a spec built specifically to give each the clearest
  possible shot**: zero advisor mentions or required `eventLogged` calls
  anywhere in the raw session log despite real auth/SQL/async material
  genuinely present, and `jsonwebtoken`/`bcryptjs` added by hand straight
  into `package.json` with no skill invocation, no dedicated commit, by an
  agent that isn't even one of the skill's 3 named callers. Both fixes
  added the requirement as *prose* (an instruction in `BASE-AGENT.md`),
  with nothing checking that the required moment actually happened — no
  different, mechanically, from the 18 purely-discretionary mechanisms the
  original audit found at ~0% usage. See `CHANGELOG.md`'s "T6 spec #2
  (Backstop)" entry for the full account.

  **First fix attempt, `dependency-resolution` only (2026-09-02, same
  session): stronger, action-triggered language added to `BASE-AGENT.md`,
  not yet re-tested live.** Checked whether `dependency-resolution` was
  actually representative of all 9 catalog skills, or an outlier: it was
  the outlier — the only one of 9 with zero concrete `"## Skills Used"`
  wiring anywhere in the entire `container/agents/` tree (the other 8 —
  `pid-file-backgrounding`, `neon-branch-provisioning`,
  `prisma-schema-setup`, `nextauth-credentials-setup`,
  `pexels-image-sourcing`, `vercel-project-linking`, `vercel-env-var-push`,
  `vercel-deployment-status-check` — all have real, point-specific wiring
  into at least one calling agent's own Process, and all have confirmed,
  repeated, successful live invocations across this project's history,
  `prisma-schema-setup` included in this very `backstop` run). Fix applied
  to `BASE-AGENT.md`: (1) a new required, no-judgment stop-and-check added
  directly to "The Universal Work Cycle" — before touching a dependency
  manifest, run the skill first, framed around the triggering *action*
  rather than a list of "likely" agents, since it was exactly the
  non-obvious caller (`data-model-designer`) that skipped it; (2) the
  file's own prior reasoning (2026-09-01) that a single catalog mention
  was sufficient is now explicitly marked tested-and-wrong, so a future
  editor doesn't cite it uncorrected; (3) generalized into a standing rule
  for the catalog as a whole — any skill that's genuinely required must be
  reachable via point-specific wiring (pattern A, the default, confirmed
  working) or an explicit Universal-Work-Cycle gate tied to a triggering
  action (pattern B, for a skill that applies unpredictably across any
  agent) — a bare catalog listing, however strongly worded, isn't
  sufficient on its own; a new skill should be wired via (A) or (B) in the
  same change that adds it, not deferred. **Still an open question**:
  whether stronger prose alone is enough to bind, or whether this needs a
  structural backstop too (e.g. a validation-gate check flagging a
  manifest change with no matching `dependency-resolution`-shaped commit
  trail, the way `security-audit`/`requirements-tracer` already flag other
  classes of gap) — 1 failed run plus 1 prose fix isn't enough evidence
  either way yet. The next spec that needs a genuinely new dependency is
  the real test.

  **Second fix, same day, both mechanisms at once (2026-09-02, user's own
  framing: keep agents/skills generic, but let Workflow Planner plan which
  skills could be used and tip the agents off).** Grounded in this
  project's own confirmed data point that upfront Workflow-Planner-judged
  conditionals work where pure in-the-moment discretion doesn't
  (`architecture-designer`: 0 uses as purely discretionary → 8 real runs
  once judged upfront) — applied the same lever to skills and advisors.
  `workflow-planner.md` gained a new Phase 3a: while composing the Agent
  Roster (already reading the full spec for that), also note a
  non-binding `watchlist` of plausibly-relevant skills/advisor domains
  from the same read, recorded in `agentCompleted`'s new `watchlist`
  field. `deployment-planner.md` gained a new Step 4b: refine that rougher
  watchlist into concrete expected package names once the real stack/auth
  decision is actually known (Workflow Planner runs before that decision
  exists, so it can only guess "auth looks non-standard"; Deployment
  Planner can say "jsonwebtoken + bcryptjs"), recorded in its own
  `expected_dependencies` field. `BASE-AGENT.md`'s advisor-consideration
  and dependency-manifest paragraphs both now point at the relevant field
  as worth checking in the moment. **Deliberately, repeatedly stated as a
  tip-off, not a replacement for either required check** — the real risk
  of this fix, if done carelessly, is an agent treating "not on the
  watchlist" as license to skip a check that's supposed to fire
  unconditionally regardless of whether anything predicted the need; both
  required gates stay unconditional. Not yet exercised live — the next run
  is the test of whether upfront priming actually changes behavior where
  prose alone (fix 1, above) may or may not be enough by itself. See
  `CHANGELOG.md`'s "Two follow-up fixes from the Backstop finding" entry.

  **Correction, same day, caught by the user asking "do agents have access
  to the skills tipoff array or however it's saved?"**: they didn't, not
  for advisors. `expected_dependencies` was fine (11 agent files already
  call `getPreviousAgentOutput("deployment-planner")` as part of their own
  established Process, so the new field rides along for free), but
  `watchlist.advisors` was only reachable via
  `getPreviousAgentOutput("workflow-planner")` directly — and nothing
  except `project-manager` ever calls that. The cross-reference in
  `BASE-AGENT.md` was a prose mention with no concrete wiring behind it,
  reproducing the exact "catalog entry, no point-specific call" failure
  just diagnosed for `dependency-resolution`, for the advisor watchlist,
  in the same session. Fixed by having `deployment-planner.md`'s Step 4b
  also relay `watchlist.advisors` unchanged into its own widely-read
  output as `advisor_watchlist`, and pointing `BASE-AGENT.md`'s
  advisor-consideration paragraph at that instead. See `CHANGELOG.md`'s
  "Correction to Fix 2" entry.

  **Live-tested again 2026-09-03 (`roundhouse`, T5-shaped — see its own
  entry below): mixed result, same pattern as `backstop`, but now with a
  genuine success story alongside the repeat failure.** `dependency-
  resolution`'s stronger, action-triggered fix (fix 1, above) is now
  **confirmed working, not just applied** — the skill file was actually
  read 6 separate times across the run (once per new dependency need) and
  every subsequent `npm install` matched its procedure exactly (pinned
  versions, correct `runtime`/`-D` section). This is the first real
  evidence any of the "make it required" fixes actually changes observed
  behavior. The advisor watchlist (fix 2, above), by contrast, **failed
  again, the same way**: `deployment-planner`'s own output explicitly
  watchlisted `sql-expert`/`security-expert` and named the exact reason
  ("RSVP capacity must never be oversold under real concurrent requests —
  needs correct transaction/locking design, the hardest requirement in
  this spec"); Backend Developer went on to write exactly that code (a
  row-lock transaction) and never consulted either — confirmed by grepping
  the full session transcript for real `Read` tool calls against
  `/agents/advisors/sql-expert.md`/`security-expert.md` specifically (not
  just text mentions, which appear dozens of times from `BASE-AGENT.md`'s
  own doc content alone): zero. The only advisor that fired all run was
  `accessibility-expert`, once, by Visual Designer — the same one that
  already worked before any of this session's fixes existed. Two data
  points now (`backstop`, `roundhouse`), both showing the tip-off-only
  watchlist doesn't make an agent stop and consult, even when the
  watchlist names the exact advisor for the exact code about to be
  written, with the reason spelled out.

  **New design direction, discussed 2026-09-03, not yet built.** The
  user's own reframing: a watchlisted advisor should be roster-mandatory,
  the same category of decision as Workflow Planner deciding Backend
  Developer itself is needed, not a true in-the-moment discretion call —
  matching this project's own confirmed pattern (`architecture-designer`:
  0 uses as purely discretionary → 8 real runs once judged upfront). The
  "where" half of that — which advisor applies to which sub-feature —
  turns out to already be mostly solved: `deployment-planner`'s existing
  `advisor_watchlist.reason` field already names the specific sub-feature
  (see the `sql-expert` quote above), so the actual gap is enforcement,
  not precision. Two placements were weighed: (A) pre-invoke the
  watchlisted advisor during planning, before Backend Developer starts,
  feeding its guidance in as context (structurally airtight — no reliance
  on Backend Developer noticing anything — but the advisor reviews the
  *requirement*, not the *code*, so it can prescribe a strategy but can't
  catch a buggy implementation of it); (B) keep it mid-build, tied to
  Backend Developer's own Universal Work Cycle, but make invocation
  mandatory (not discretionary) once a unit matches a watchlist reason
  (keeps the "sees real code" advantage, still depends on Backend
  Developer recognizing the match, though that's a narrower factual-match
  judgment than "would this help"). **Landed on a third option that
  resolves the code-review tradeoff directly: a new dedicated Code Review
  agent** (see "Candidate agents beyond the 42" below) that runs in the
  Validation phase, after development — mandatory whenever
  `advisor_watchlist` is non-empty, loops through it and invokes each
  named advisor against the real, finished code. This gets (A)'s
  structural guarantee (roster-composed by Project Manager, no discretion
  left for any agent to skip) with (B)'s advantage (advisor reviews actual
  code, not just the spec) — without requiring Backend Developer to
  self-recognize anything mid-build. Not fully designed yet — open
  questions: does it run once per watchlist entry or once total covering
  all entries; does it run parallel to or sequenced with
  `security-audit`/`e2e-testing` (some overlap seems likely, e.g.
  `security-expert`'s domain vs. `security-audit`'s own sweep); can/should
  the advisor invocations themselves parallelize (raised 2026-09-03,
  genuinely just a "start parallelizing here" note, not designed).

  **Remaining 8 of the 19, not fixed, and not necessarily the same
  problem**: `session-logger`, `workflow-coordinator`, `stuck-detector`,
  `os-troubleshooter`, `process-manager`, and 3 of the 4 debuggers
  (`build-error-debugger`, `logic-debugger`, `runtime-error-debugger`)
  each have a genuinely narrow, situational trigger (a run long enough to
  need summarizing, a genuinely non-linear dependency graph, an actual
  environment failure, a build/runtime/logic failure that needs
  escalation beyond what the building agent resolves inline) that
  plausibly just hasn't occurred yet in 30+ runs of a similar shape —
  unlike the advisors (constantly-true trigger condition, e.g. "this run
  has React code," yet still 0 usage) or Dependency Resolver (confirmed
  the trigger condition *has* fired repeatedly). The 19th, `test-failure-
  debugger`, is neither "fixed" nor "remaining" — it already fired once
  organically (a concrete failure existed to trigger it), the one
  mechanism in the whole audit that worked as originally designed. Don't
  apply the same fix to the remaining 8 without first confirming they're
  actually being missed, not just rare — same discipline that corrected
  the initial mistaken assumption about Dependency Resolver.
  **Folds in the `integration-developer.md` inbound-contract question**
  (previously its own item): concluded `integration-developer.md` itself
  stays outbound-only — `api-design-expert.md` already exists and is
  already scoped almost exactly right for inbound contract-boundary work
  (it already names Backend Developer/Integration Developer as typical
  callers, already checks URL structure/status codes/error-shape
  consistency). The only real gap was that it checks against "the
  project's existing routes" (discovered incrementally) rather than an
  explicit `data_contracts` block (authoritative from the first route) —
  and that nothing points Backend Developer at it for that case. That's
  now just one concrete test case for whatever general discretion fix
  gets designed here, not a separate design question.
- **UI-vs-backend-only is hardcoded as an inline `if/else` branch in
  multiple agent files, not handled through a generic extension point —
  won't scale as more project shapes get added.** User's own framing
  (2026-09-02): flagged this directly as "a non-generic series of
  instructions... something to look at when we get to more kinds of tech
  stacks and projects." Concretely present in 3 files edited this same
  session: `test-writer.md` (Phase 2/3: "If the spec has pages: ... If the
  spec is backend-only: ..."), `e2e-testing.md` (Step 4/5/6, same shape),
  `performance-testing.md` (Phase 2/3, same shape). Works fine for exactly
  2 categories (website / backend-only), but the pattern doesn't extend
  cleanly — a future mobile app, CLI tool, or desktop app spec would mean
  either a 3rd/4th branch bolted onto each of these same files (growing
  unboundedly) or, worse, silently falling through one of the two existing
  branches incorrectly. **This is the same underlying question as two
  existing Longer-term/strategic items below**, showing up in a third
  place now: the "best practices reference" item (durable,
  stack/project-type-specific knowledge currently gets encoded reactively
  into individual agent files rather than through one consistent
  mechanism) and the "Skills vs Agents" concept (skills already exist
  specifically so an agent doesn't hardcode one stack-specific option
  inline — `nextauth-credentials-setup`, `prisma-schema-setup`,
  `pexels-image-sourcing` are exactly this pattern for a *single* varying
  choice each, e.g. "which auth library"). What's different and harder
  here: those existing skills each pick between options *within* one
  fixed project shape (a website); this is project *shape* itself varying
  (does the project have pages at all), which changes what an agent's
  entire Process looks like, not just one parameter within an unchanged
  Process. Genuinely open, not designed: does this become a "project-shape
  skill" each affected agent consults early (`getPreviousAgentOutput` or a
  new mechanism) to get its own shape-appropriate Process, or something
  else? Don't design this in the abstract — wait for the actual next new
  project shape (per the "Skills vs Agents" precedent: build for a real
  second/third case, not speculatively) and use it to find the right
  extension point.
  **The same assumption goes one layer deeper than agent instructions —
  it's baked into the container image itself (raised 2026-09-02, user's
  own framing: "it's not just backend only specs, it could be desktop
  apps or mobile apps as well").** Measured directly: `autocatalysis:local`
  is 4.86GB, of which 656MB (~13.5%) is the Playwright-installed Chromium
  browser + headless shell + ffmpeg — dead weight for parcelline's
  backend-only run, which used Playwright's `request` fixture (pure HTTP)
  and never launched a browser. At today's ratio (30 of 31 real runs have
  needed a browser) baking it into the one shared image is still the right
  call over re-downloading ~650MB on every UI run (the Dockerfile's own
  comment already reasons through exactly this tradeoff) — Vercel CLI
  (272MB) and the Playwright npm package itself (19MB) are NOT waste the
  same way, since Vercel deployment and `@playwright/test`'s HTTP-only
  mode both still apply to a backend-only spec. But a genuinely different
  project *category* — a desktop app (native GUI, not a browser at all) or
  a mobile app (needs Appium/an emulator/platform SDKs, not Chromium) —
  doesn't just tip that ratio, it breaks the underlying assumption
  entirely: the whole image (Ubuntu + Node/npm + Chromium + Vercel CLI) is
  built around "the output is a browser-facing or HTTP-facing Node.js
  service deployed to Vercel," which may not apply *at all* to a desktop
  or mobile target, not just partially. Not a "shave off some MB" question
  once framed this way — it's whether one shared image model survives
  genuinely different project categories, or whether that needs its own
  image variant per category the way `docker-spec.md`'s eventual cloud
  design might already anticipate. **Don't design this now** — same
  discipline as the item above: no real mobile/desktop spec exists yet,
  and speculatively building multi-image infrastructure for project types
  that don't exist would be exactly the premature generalization this
  project has consistently avoided elsewhere. Revisit when either project
  shape becomes a real, written spec — that's what will reveal what the
  image actually needs to look like, not abstract design now.

## Surfaced live by the T6/backstop run (2026-09-02, run complete — 24/24 acceptance criteria met, deployed, independently confirmed READY)

Product-level findings from `../autocatalysis-runs/run-2026-09-02_160334-backstop/REPORT.md`'s own "Real Gaps and Caveats" section — distinct from the discretion-mechanism findings this run was actually designed to test (see the section above). All 3 are real, honestly self-flagged in the code rather than silently assumed; none blocked the run's 24/24 pass.

- **Vercel Cron frequency degraded from the intended schedule by an
  account-tier limit, not a design choice.** `vercel.json` was meant to run
  SLA-breach detection and webhook-retry processing every 5 minutes
  (`*/5 * * * *`), but this Vercel account is on the Hobby plan, which only
  permits daily cron schedules — `deployment-executor` caught this at
  deploy time and switched both jobs to once-daily rather than deploying
  something that would silently fail. Both job endpoints
  (`/api/jobs/detect-sla-breaches`, `/api/jobs/process-webhook-retries`)
  stay directly callable at any time with an Agent session or
  `CRON_SECRET`, so an external scheduler could still drive them more
  frequently. Not something to fix in the build — either upgrade the
  Vercel account to Pro when real sub-daily cron is needed, or note this as
  a standing account-tier constraint future backend-microservice specs
  should expect.
- **The requester-endpoint rate limiter (`lib/rateLimit.ts`) is in-process,
  not distributed — correct for this run, not for real multi-instance
  production traffic.** It's an in-memory sliding window: correct for the
  single running instance every test in this run verified against, but
  concurrent serverless instances in real Vercel production traffic would
  each keep their own independent counter, meaning the effective rate
  limit is (limit × instance count), not the stated limit. `backend-
  developer` noted this honestly in the code rather than presenting it as
  a complete solution. Worth a real fix (e.g. a shared store like Upstash
  Redis) the first time a backend-microservice spec's acceptance criteria
  actually depend on the limit holding under real concurrent load — no
  spec has needed that precision yet.
- **The same Neon branch served both this run's own test traffic and the
  "production" deployment — a test-harness artifact, not a customer-facing
  gap.** No separate prod-only database was provisioned this run, so the
  production database contains both seed data and leftover fixture rows
  from this session's own test runs (e.g. tickets named "Empty comment
  probe"). Functionally harmless for a backend test/demo microservice, but
  would need a real prod/test database split before any T6 spec's
  deployment is treated as more than a validation artifact — consistent
  with Neon branch provisioning here being a Phase 1 (local container)
  test-harness concern, not the Phase 2 (AWS) production database design.

## Surfaced by the T7/roundhouse work (2026-09-02→03)

- **True concurrent multi-deployment/microservices support — needs
  Workflow Planner opened up to compose multiple agent-execution instances,
  coordinated via `workflow-coordinator`, not just one linear roster.** The
  T7 mechanism built 2026-09-02 (`deployment-planner`'s `deployments` array;
  `deployment-executor`/`deployment-validator` looping over it) only ever
  deploys **one shared build** more than once — deliberately scoped down
  after the user simplified their actual ask (several cooperating
  microservices plus two separately-deployed frontend sites) down to "one
  unified backend + one frontend, deployed twice," specifically because that
  shape needed none of the 4 hard problems a real multi-service capability
  costs (spec schema, workspace/tool scoping, Project Manager's execution
  loop, Deployment Planner/Executor's output shape). Genuine microservices —
  separate services with their own independent build/test/deploy
  lifecycles, not one codebase served twice — still needs those 4 problems
  solved. `roundhouse.json` itself was also descoped back to a single
  deployment (2026-09-03, moved to `tier-5-community-forum/`) before the T7
  mechanism ever ran live, so the multi-target `deployments` array remains
  entirely unexercised in addition to true microservices being unbuilt.
  **User's own framing for the actual mechanism (2026-09-03)**: use
  `workflow-coordinator` — one of the 3 purely-discretionary Base/Management
  Agents the T6/parcelline discretion-mechanism audit found with **0 calls,
  ever** (`WORKFLOW.md`: "invoked at Project Manager's own judgment... not
  something Workflow Planner judges against the spec up front") — to
  actually orchestrate multiple agent instances being called for genuinely
  separate services, rather than leaving it in the same "hasn't come up yet"
  bucket as the other dormant mechanisms. Not designed yet — genuinely
  open: does each service get its own Project Manager execution loop, its
  own workspace subdirectory, its own spec sub-object; does
  `workflow-coordinator` sit above multiple Project Manager instances or
  does Project Manager itself gain the fan-out; how cross-service
  dependencies (e.g. a frontend calling a separate backend's real deployed
  URL) get sequenced. Don't design this in the abstract — same discipline as
  every other "wait for the real case" item in this file; work it out
  against a real multi-service spec once it's time to build it.

  **Design worked out in conversation, 2026-09-03, same session as the
  management-pipeline/parallel-batch work above — genuinely unblocked by
  it, not just adjacent to it.** The exact thing this item was waiting on
  ("Workflow Planner opened up to compose multiple agent-execution
  instances") is precisely what got proven live twice that same night:
  Project Manager backgrounding one real sibling process, then
  `skills/parallel-agent-dispatch.md` backgrounding five. **Still not
  built** — this is the design, not the implementation — but every open
  question above now has a concrete answer:

  - **Spec schema**: `.spec.json` gains `project_type: "multi-service"` and
    a top-level `services: [{ id, service_type, depends_on: [ids],
    requirements, acceptance_criteria }]` array — each entry shaped exactly
    like today's single-service spec (same `requirements`/
    `acceptance_criteria` nesting), so no existing agent needs to learn a
    new schema, just read a scoped slice of it. A real example now exists:
    `specs/tier-7-multi-deployment-system/quickdesk.json` (3 services — see
    its own entry below).
  - **Workspace/tool scoping — one shared git repo, not one per service**,
    decided deliberately after considering both: each service builds under
    `services/{id}/` within the *same* `/workspace` git repo, isolation
    enforced entirely by `git_commit`'s already-required `files` param
    (exactly the mechanism that fix was built for, just applied at the
    service level instead of the per-agent level — no new `git_commit`
    signature change needed at all). One shared repo also means one
    unified `git log`/`.session-log.jsonl` for the whole run instead of N
    disconnected histories, and — the user's own reasoning — meaningfully
    better for eventual customer handoff (see `project_customer_handoff_gap`
    memory note) than juggling separate repos "until we get to really
    insane levels of complexity, if we get there." One real wrinkle this
    surfaces: two services' `environment-validator` steps could race to
    `git init` the one shared repo — resolved by having Project Manager do
    that once, itself, before dispatching any service siblings, rather than
    each service's own `environment-validator` independently checking/
    creating it.
  - **State tagging**: `agentStarted`/`getPreviousAgentOutput` gain an
    optional `service_id` — so two services' own executions (each has its
    own `deployment-executor`, say) don't collide or shadow each other in
    the one shared `.project-state.json`, and a dependent service can
    specifically ask for *another* service's result
    (`getPreviousAgentOutput("deployment-executor", service_id: "backend")`)
    rather than "whichever ran most recently."
  - **Orchestration**: Project Manager's kickoff generalizes from "one
    main-pipeline sibling" to "one sibling per service" — same
    backgrounding/PID-tracking/bounded-polling mechanism already live-
    verified twice, one level up. Needs a new skill (parallel to
    `parallel-agent-dispatch.md`, but dispatching whole scoped `WORKFLOW.md`
    sub-builds instead of single agent roles — different enough prompt
    construction that it's a new skill, not an overload of the existing
    one, matching this project's own point-specific-extraction precedent).
  - **Cross-service dependency — one real rejoin point, not a whole-build
    dependency.** The key simplification: a dependent service's own *code*
    only needs an environment variable (e.g. `NEXT_PUBLIC_API_URL`), not
    the other service's literal URL, until the moment it's actually
    deployed — so Setup & Design/Development/most of Validation &
    Deployment proceed fully in parallel and independently. The one real
    synchronization point is a service's own Deployment Executor step:
    before deploying, it checks its own `depends_on`, reads the depended-on
    service's real URL via the `service_id`-scoped
    `getPreviousAgentOutput` above, and *waits* (bounded poll, same
    discipline as everywhere else this project backgrounds/monitors
    something) if that service hasn't deployed yet, rather than deploying
    with a missing or guessed URL. `quickdesk.json` deliberately pins the
    backend's own route paths in its spec (rather than leaving route
    organization a build-time decision, the way some other backend-only
    specs do) specifically so this stays a true single rejoin point at
    deploy time — a dependent frontend can be built against a *known* API
    shape from the start and only needs the real deployed URL at the end,
    not an intermediate cross-service read of the backend's own
    architecture decision mid-build. That's a real, deliberate scope
    narrowing for this first attempt, not an oversight — a frontend needing
    to read a dependency's *architecture* decision mid-build (not just its
    final URL) is a harder, genuinely different question, worth its own
    later attempt once this simpler shape is proven.

  **Not yet built or exercised** — this is a design to build from next,
  not a shipped mechanism. See the `quickdesk.json` entry immediately
  below for the actual test spec this should be built against.

- **`specs/tier-7-multi-deployment-system/quickdesk.json` — written
  2026-09-03, same session, not yet buildable (the mechanism above doesn't
  exist yet).** A minimal support-ticket system as 3 real services: `backend`
  (pure JSON API, no UI — staff JWT auth, `Agent`/`Ticket` CRUD, pinned
  routes, one real concurrency requirement — two agents racing to claim the
  same unassigned ticket, exactly one wins), `staff-frontend` (the internal
  dashboard, `depends_on: ["backend"]`), `customer-frontend` (the public
  side — submit a ticket or check status, deliberately no login anywhere,
  `depends_on: ["backend"]`). The two frontends don't depend on each other
  at all — genuine fan-out (two independent siblings both depending on one
  shared backend), not just a single pairwise dependency, deliberately
  chosen to exercise more of the real shape than the minimal 2-service case
  would. Every frontend acceptance criterion explicitly requires the *real*
  backend URL (`NEXT_PUBLIC_API_URL`), not a mock or same-origin call, and
  each service has its own spec-verification surface (`GET /api/spec` for
  the backend, `/spec-input` for each frontend) rendering the complete
  3-service spec. This is the spec the multi-service mechanism design above
  should be built and verified against, per this project's own "don't
  design in the abstract, work it out against a real spec" discipline.

## Surfaced by the T7/subagent-dispatch work (2026-09-08→12)

- **Container-per-service architecture — proposed 2026-09-11, not yet
  designed.** Real, measured evidence now exists *twice* that a supervisor
  session coordinating worker siblings costs more than a single continuous
  session doing the same work, and gets worse under interruption rather than
  just costing more on average. This branch's own live test
  (`t7-multi-service-subagent-dispatch`, quickdesk) cost $31.74 and hit 2
  rate limits without even finishing Validate, against the singular-pipeline
  design's $29.61 for a fully completed, deployed 3-service build with only
  1 interruption — and surfaced a real bug along the way: `dispatch_group`'s
  whole-pipeline `resolveMember` treats any `status: "escalated"` as
  permanently unresumable, even when the escalation was Project Manager
  narrating an infrastructure death (a dead sibling process) rather than a
  genuine business-logic dead end from inside `WORKFLOW.md` itself — so a
  second interruption after an escalation would loop forever rather than
  resume. This mirrors the dual-pipeline branch's own earlier finding
  (2026-09-07 cost comparison): its main-pipeline coordinator alone cost more
  than every actual unit of distributed work combined.

  **The proposed alternative removes the supervisor entirely rather than
  trying to make it cheaper.** Instead of one container running a supervisor
  session that dispatches sibling processes per service, run N independent
  containers — one per service — each executing the plain singular-pipeline
  design (`WORKFLOW.md` read directly, no Project Manager, no
  `dispatch_group`: the architecture that's actually won both empirical
  comparisons so far). Dependency ordering (a frontend needs its backend's
  real deployed URL) becomes a host-level sequencing concern — start the
  depended-on service's container, wait for it to actually finish and
  deploy, then start whatever depends on it — not a live session babysitting
  concurrent work. This should remove the coordinator-overhead cost category
  altogether (nothing plays that role anymore) and the interruption-
  compounding effect with it: an interrupted container resumes exactly the
  way a single-service project already does today, since there's no second
  process that also has to re-diagnose what happened.

  **Prerequisite: a frontloaded spec-decomposition step, not yet built.**
  Every multi-service spec today (`quickdesk.json` above included) is
  hand-authored — a person writes the full `services[]` array, including
  each service's own `depends_on`, before any container ever starts. For
  this architecture to work from a customer's raw description rather than a
  human pre-decomposing it into JSON, something needs to read that
  description and produce the spec(s) a container run actually consumes,
  up front. **Scoped down deliberately, per this project's own "step one
  toward a larger goal" discipline** (see "Management pipeline / main
  pipeline split" above for the precedent): build the single-spec case
  first — a process that takes a raw customer description and produces the
  one `spec.json` a single-service project already needs today, replacing
  what's currently a manual authoring step. The harder N-way decomposition
  (splitting one description into several services' worth of specs,
  inferring `depends_on` between them) is real future work this doesn't
  attempt yet.

  **Genuinely open, not just undetailed**: where this decomposition step
  actually runs (a lightweight container of its own? a plain host script?
  one non-agentic model call vs. a full agent pass?); what triggers moving
  from "one spec" to "N specs" for a request that actually describes several
  services — the same judgment `workflow-coordinator`/`workflow-planner`
  already make today, just needed earlier, before any container exists to
  run either of them; and how a host-level sequencer decides a depended-on
  service's container is actually done and deployed (poll its own
  `.project-state.json`? its own live URL?) rather than assuming the
  container process exiting means success.

## Near-term (surfaced by live T2/T3 testing)

- **Standardize and simplify the MCP server (`project-state-server.js`) —
  audit pass done 2026-08-31.** Findings and fixes, verified live against a
  real MCP client via `container-tests/mcp/smoke-test.mjs` (all 15 tools
  pass) plus a one-off scratch script confirming the new behavior end to
  end: `getPreviousAgentOutput`'s one outlier param (`agentName`) renamed to
  `agent_slug`, matching every other tool. `execution_id` is now a
  consistent optional param logged as `execution_id ?? null` across every
  tool that calls `appendLog` (`requestEscalation` and `git_commit` didn't
  take it at all before; `set_env_var` didn't either) — `requestEscalation`
  additionally now marks the specific escalating execution's status in
  `.project-state.json`, not just the top-level run status, when given one.
  The camelCase/snake_case split and the "only some file-op tools log"
  split were both real, but on inspection each is a deliberate, defensible
  design choice rather than an oversight — documented explicitly in the
  server file itself (2 new comment blocks) instead of unifying either.
  **Found and fixed 2 more pre-existing bugs along the way**, unrelated to
  this audit's original scope: `smoke-test.mjs`'s own `progressUpdated`,
  `eventLogged`, and `requestEscalation` calls all omitted the
  already-required `agent_slug` param — the smoke test itself was passing
  by accident (each `step()` call swallows the error and reports FAIL
  without stopping the suite), so this had been silently broken for a
  while. All fixed, full suite now genuinely all-green.
- **Deployment verification is Vercel-specific with no hedge.**
  `deployment-executor.md`/`deployment-validator.md` both hardcode Vercel
  CLI commands with no "adjust for the actual platform" language, even
  though `Deployment Planner` is designed to pick the platform per-project.
  Every run so far has used Vercel (the default, never deviated from), so
  this has never actually mattered — deliberately left as-is for now
  (2026-08-23 conversation) rather than generalizing speculatively. Revisit
  if a spec ever needs a non-Vercel platform.
- **Test-data hygiene against shared persistent state — resolved
  2026-08-24, found a home in `BASE-AGENT.md`'s Conventions** (a general
  "clean up what a CREATE-flow test creates against real persistent
  state" rule) **plus a concrete teardown instruction in
  `test-writer.md`.** What made this urgent rather than theoretical: the
  marlowe-finch T3 run's E2E tests used fixed names for deterministic
  assertions but never cleaned up, and the suite ran multiple times within
  one workflow session against the database that became production —
  result, 4 duplicate attorneys and 3 duplicate practice areas visible on
  the live deployed site, found by the user, not by any validation gate.
  Re-verified clean on later T3/T4/T5 runs — no recurrence.
- **Remaining category sweeps (advisors/debug/design/infrastructure/
  management), same BASE-VALIDATION/BASE-DEVELOP discipline — done
  2026-08-31.** Swept all 5 remaining categories in parallel via 3 research
  passes before writing anything. Results:
  - **`BASE-ADVISOR.md` built** — the strongest case of any category swept:
    2 passages were byte-identical across all 9 `advisors/` files (the
    opening cross-reference line, the closing "Next Agent" line), plus a
    rigid 4-step Process template and 3 more near-verbatim shared decision
    rules (narrow-fix-vs-recommend, the specificity requirement, the
    epistemic-honesty rule). Trimmed all 9 files' opening line to a
    1-line cross-reference (was a 3-line restatement in each). Documented
    `typescript-expert.md`'s extra `build_verified` output field and
    `api-design-expert.md`'s deliberate exception to the epistemic-honesty
    rule as intentional, not oversights.
  - **`BASE-DEBUG.md` built** — 4 near-verbatim patterns confirmed across
    3-4 of the 4 `debug/` files (the "When Called" opening, the
    Testing-agent direct-call framework, "root cause proven not guessed,"
    and especially "fix doesn't resolve on rerun → reclassify, don't retry
    a guess-variation," which `build-error-debugger.md` already explicitly
    credited to `test-failure-debugger.md` before this file existed).
  - **`BASE-DESIGN.md` built, thin** — one genuine new pattern
    (`write_file` fails → retry once with a corrected path before
    escalating, 4/5 `design/` files, `image-curator.md` the honest
    outlier). Separately, 4/5 files were independently restating a rule
    `BASE-AGENT.md`'s Decision-Making Framework already states — trimmed
    those to a cross-reference instead of adding a new file for it.
  - **`infrastructure/`: narrow, scoped `BASE-DEPLOYMENT.md` added** —
    deliberately not `BASE-INFRASTRUCTURE.md`, since it covers only the 3
    deployment-pipeline agents (`deployment-executor.md`,
    `deployment-planner.md`, `deployment-validator.md`), not the 4
    situational troubleshooters, which share nothing with them. "Retry once
    for a transient network/API error" was repeated 5× across those 3
    files — now stated once. Also fixed a cross-reference gap:
    `environment-validator.md` restated the credential-presence-check
    command inline without citing `BASE-DEVELOP.md`, which already
    centralizes it (and names `environment-validator.md` as its origin) —
    added the pointer without removing the origin-story content.
  - **`management/`: no action, confirmed clean.** Everything that looked
    similar on a skim turned out, on direct comparison, to already be
    covered by `WORKFLOW.md`'s Base Agents section or already properly
    cross-referenced between files. Honest negative finding, not
    manufactured.
  - **Bonus fix found while reading**: `BASE-AGENT.md` itself had a stale
    directional cross-reference ("...under 'Avoiding Unrecoverable Hangs'
    below..." when that section is actually above) — fixed.
  - **None of this has been exercised live yet** — same caveat as
    `BASE-DEVELOP.md` above; the next run that invokes agents from any of
    these categories is the first real test that trimming didn't lose
    anything a build-time agent actually needed inline.
- **Per-project deployment/database isolation — built and live-validated
  (2026-08-23).** `deployment-executor.md` links to a Vercel project named
  after the spec's `project_id` instead of the shared `workspace` default.
  `deployment-planner.md`'s Step 4a provisions a fresh Neon branch the same
  way, via a `set_env_var` MCP tool that mutates the MCP server's own
  long-lived `process.env` — every later `execute_command` call inherits
  it. **No automated cleanup story, and that's a deliberate decision, not
  an open gap (2026-08-25)**: every real run leaves its branch and Vercel
  project behind, and the free Neon plan's 10-branch-per-project cap is a
  real constraint in practice (7/10 used as of 2026-08-30, after grainline
  and patchbay-collective). The user's call: manage branch cleanup manually
  rather than building automation for it, since Neon itself is
  Phase-1-only scaffolding — Phase 2 (Cloud Automation) replaces it with an
  AWS-based database approach, making per-run Neon-branch cleanup tooling
  throwaway work. Don't build automated Neon cleanup; if the 10-branch cap
  blocks a run, that's the signal to delete old test branches manually, not
  to add tooling. A dedicated, permanently-empty `template` branch
  (`br-winter-recipe-ayehnwta`) is the parent every isolated branch copies
  from — keep it genuinely empty, nothing should ever migrate schema onto
  it directly. **Hit the cap for real 2026-09-02** (10/10, blocking the
  first T6/`parcelline` run) — manually deleted the oldest fully-archived
  branch (`marlowe-finch-law-partners`, T3, `REPORT.md` already saved),
  back to 9/10. Also confirmed the same day: Neon's Free plan is actually
  100 *projects* × 10 branches *each* (raised from 10 projects total,
  2026-01-15) — this project has been putting every run's branch into one
  shared project, so the 10-branch cap has been an artificial, self-imposed
  ceiling the whole time, not a real account-wide limit.
  **Resolved 2026-09-02 (same day, user's own framing: "the fix was that we
  would use projects instead of branches"):** `neon-branch-provisioning.md`
  replaced with `neon-project-provisioning.md` — `deployment-planner.md`'s
  Step 4a now provisions a brand-new Neon *project* per run instead of a
  branch of the one shared project, sidestepping the cap by ~10x
  (`NEON_PROJECT_ID` no longer read/required; only `NEON_API_KEY` is).
  Also drops the `template`-branch machinery entirely — a fresh project's
  default branch is inherently empty, so there's no shared base to
  protect. See `CHANGELOG.md`'s "Neon: projects instead of branches" entry
  for full detail. Not yet exercised live.
- **GitOps-native deployment pipeline — could replace the manual curl-based
  Neon provisioning and Vercel CLI linking entirely.** Raised 2026-09-02,
  prompted by hitting the Neon 10-branch cap above and realizing it was
  self-imposed. **Deprioritized, not dropped, now that the item above
  removes the immediate pressure** — the per-project fix is a much smaller
  change that solves the actual pain (hitting the cap mid-testing); this
  stays a legitimate longer-term direction (real GitHub-integrated
  lifecycle management, not hand-rolled curl calls) worth returning to
  later, just no longer urgent. Three off-the-shelf pieces, not something
  to build from scratch:
  1. **The container pushes to a real GitHub repo** for each run (new or
     reused repo/branch per `project_id`) — nothing in `container/` does
     git push/PR/repo management today (confirmed empty during the
     `neon-branch-provisioning` skill extraction, 2026-08-31's "Explicitly
     considered and dropped" note in the item below).
  2. **Neon's own GitHub integration** — auto-creates a branch per PR/push
     and deletes it when the PR closes. This is exactly the
     create-on-run/delete-on-done lifecycle `neon-branch-provisioning.md`
     currently hand-rolls via direct API calls, and would also sidestep the
     "one project, 10 branches" self-imposed ceiling above by fitting
     Neon's own intended usage pattern instead of working around it.
  3. **Vercel's own Neon integration** (official marketplace integration) —
     auto-provisions/links a database per deployment and injects
     `DATABASE_URL`, potentially replacing `deployment-planner.md` Step 4a
     and part of `deployment-executor.md`'s manual env-var push.
  Not evaluated in depth yet — whether these three actually compose the way
  described (does Vercel's Neon integration handle preview/branch
  deployments the way this project's per-run isolation needs; does Neon's
  GitHub integration require a PR-based workflow this container doesn't
  currently use) is unconfirmed. A direction to investigate, not a design
  already worked out.
- **Project Manager correctly *skipping* Image Curator is still
  unexercised.** Every real spec run so far has had real image needs. A
  text-only spec would be the next test of that specific skip path.
- **`Runtime Error Debugger` and `Logic Debugger` remain unexercised**
  across every run so far — not actionable (can't be forced by spec design,
  per `TESTING-CONVENTIONS.md`'s Dev Advisor framing), just worth
  continuing to watch for as more/varied runs happen.
- **Neon Auth as an alternative to NextAuth v4**, once a spec ever needs
  real multi-user auth (public signup, OAuth) rather than just a single
  admin login. Explicitly not the right default for what T3 tests today
  (would remove the auth-implementation surface `Security Audit`/`Logic
  Debugger` exist to check).
- **`git_commit`'s new session-stream logging (2026-08-30) hasn't been
  exercised live yet** — requested and built same day, but no run has made
  a commit through it since. Confirm on the next T5 run that a `git_commit`
  event with message + hash actually shows up in `.session-log.jsonl`.

## Documentation health

- **28 of 46 `container/agents/**/*.md` files had CRLF line endings in
  the working tree — resolved 2026-08-31 via `git add --renormalize .`,
  committed alongside that session's content changes.** Root cause: the
  `eol=lf` attribute was added 2026-08-25, but git only re-applies line
  ending conversion when it *writes* a file (checkout, merge), not
  retroactively when `.gitattributes` changes — any file checked out
  before that date, on a machine with `core.autocrlf=true` (true here),
  kept its CRLF until something touched it. The committed blobs are now
  confirmed clean LF. One residual, harmless quirk: some local working-tree
  files still show CRLF bytes on disk even after `git checkout -- .`, since
  git's checkout optimization skips rewriting a file it judges unchanged
  after filtering — cosmetic only, doesn't affect the repo, other clones,
  or CI. If this specific class of friction (a raw multi-line regex/`perl`
  script silently failing to match) recurs, check for this before assuming
  the regex itself is wrong.
- **This file (`BACKLOG.md`) needs the discipline stated at the top
  actually followed** — add on defer, delete on resolve. Easy to let it
  silently go stale, which is exactly why `IMPLEMENTATION-STATUS.md` got
  split into this `implementation-status/` folder in the first place
  (2026-08-30) — periodically re-read this file end to end and delete
  anything a later `CHANGELOG.md` entry has already resolved, rather than
  letting resolved items accumulate.
- **`workspace/.claude-usage.json` overwrite protection — fixed
  2026-08-31.** Root incident: it got silently overwritten by an unrelated
  `docker compose run` targeting the same bind-mounted `/workspace`,
  discovered writing marlowe-finch's `REPORT.md` (2026-08-24) — the run's
  real cost/cache-ratio data was genuinely lost, though
  `.session-log.jsonl`'s narrative survived (append-only, not subject to
  the same overwrite risk). Fix: `run_claude`/`run_full_workflow_resumable`
  (`container-tests/lib/common.sh`) now copy `.claude-usage.json` to a
  timestamped, uniquely-named snapshot immediately after each run
  completes, still inside that same container session, before anything
  else gets a chance to touch the same fixed filename.
  `reset-workspace.sh` needed no changes (it already archives everything in
  `workspace/`). `reporting.md` still reads the fixed filename by default,
  but its Error Handling now checks for a timestamped snapshot first before
  falling back to reconstructing from `.session-log.jsonl` alone. **Not
  yet exercised live** — no run has hit this path since the fix landed.

## Longer-term / strategic (from original planning docs)

- **A "best practices" reference (per project-type/stack) for durable
  engineering hygiene, instead of encoding each one reactively into a
  specific agent file as it's individually discovered.** Raised explicitly
  (2026-08-24) after the third same-shaped fix in one session: missing
  `NEXTAUTH_SECRET` (backend-developer.md), test-data cleanup against
  shared persistent state (BASE-AGENT.md), and missing double-submit
  protection on mutating forms (frontend-developer.md/e2e-testing.md) are
  all instances of the same underlying pattern — a piece of "this is just
  correct engineering, regardless of what spec you're building" knowledge
  that nobody wrote down until a specific run surfaced it. That pattern
  works (each fix is real, targeted, and now prevented going forward) but
  doesn't scale as a *strategy* — it only ever catches what's already gone
  wrong once, never the next unknown class of issue. The user was explicit:
  "I don't want to code in every bad piece of design into agents and
  workflows." (A fourth instance surfaced 2026-08-28: a stale-closure
  double-submit race pattern recurred across grainline's forms even after
  the T4-era fix — see `CHANGELOG.md` — reinforcing that this remains open.)
  Genuinely open, not to be resolved without more thought:
  - **Consultation mechanism** — a new read step each relevant agent takes
    (a `frontend-best-practices.md` the way `getPreviousAgentOutput` reads
    another agent's decision), or leaning harder on the *existing*
    Dev Advisor system (`BASE-AGENT.md`'s Decision-Making Framework already
    has React/security/performance/accessibility/responsive-design
    advisors, currently fully discretionary — "consult when you judge it
    would help") by making certain build steps consult one as a matter of
    course rather than optional judgment? A static doc and a
    less-optional advisor consultation aren't mutually exclusive — an
    advisor's standing knowledge *is* effectively a best-practices doc,
    just invoked live instead of read directly.
  - **Granularity** — one universal doc, one per agent category (the
    5 category `BASE-*.md` files built 2026-08-31 — `BASE-DEVELOP.md`,
    `BASE-ADVISOR.md`, `BASE-DEBUG.md`, `BASE-DESIGN.md`,
    `BASE-DEPLOYMENT.md` — are a natural home for this if it goes this
    route), or one per stack/framework (Next.js-specific hygiene looks
    different from a hypothetical future non-Next.js target)?
  - **Relates to, but isn't the same as, the "Skills vs Agents" concept
    built 2026-08-31 (`container/skills/`)** — that's reusable
    *operations* (a callable procedure, e.g. `neon-branch-provisioning`);
    this is reusable *standards* (durable knowledge agents build against,
    not something with steps to follow). Worth deciding this one with that
    precedent in mind rather than in isolation, since they're both really
    "how does shared knowledge get structured across agents" questions.
  - **Survey done 2026-08-31, discussion held off pending more thought**:
    audited every specific incident-driven rule found across
    `container/agents/`/`container/skills/` and sorted by how well-backed
    each actually is —
    1. **Gate-enforced** (an independent validation agent re-checks the
       artifact regardless of what the building agent remembered):
       double-submit protection (`e2e-testing.md` Step 6), per-route
       authorization (`security-audit.md`), no placeholder images
       (`image-curator.md`'s own Success Criteria).
    2. **Centralized in a skill or `BASE-*.md`**, no independent gate but
       one canonical source instead of scattered copies: the
       `NEXTAUTH_SECRET`/production-URL derivation, the Prisma version
       pin, PID-file backgrounding, Neon branch parenting, the 3 Vercel
       procedures, Pexels sourcing, secret-safe presence checks, the
       Playwright `--with-deps` trap, `execute_command` hang avoidance.
    3. **Only in one build agent's own file, no gate, no centralization**
       (the actually fragile bucket — the shape that let the double-submit
       bug recur once already, via `SearchForm`): just **one** case found —
       CREATE-flow test-data cleanup (`test-writer.md`'s `afterEach`
       instruction, `BASE-AGENT.md`'s stated principle, but nothing
       independently scans the database afterward for leftover rows).
    Bucket 3 turned out much smaller than expected going in — most rules
    that looked like scattered incident-driven knowledge already have a
    real home. If this comes back, the sharper question may be "does
    test-data cleanup specifically need a gate" rather than a
    general-purpose consultation mechanism.
- **A recurring-bug feedback mechanism — surface a pattern once it's shown
  up more than once, instead of relying on someone happening to notice.**
  Distinct from the "best practices reference" item above: that one is
  about *where durable knowledge lives* once something's known; this one is
  about *how anyone finds out something's recurring* in the first place.
  Motivated directly by the 2026-08-31 commit-bundling investigation: the
  bug (backend-developer/frontend-developer collapsing an entire step into
  one commit) had been present, live, in every single T3/T4/T5 run going
  back to `aldercrest` (2026-08-23) — six runs, one instruction, silently
  recurring the whole time — and it was found by a human manually pulling
  `git log` out of 6 archived run directories and eyeballing the pattern by
  hand, only because a live run that same day happened to make it visible
  enough to ask about. Nothing would have surfaced it otherwise. Same shape
  as the stale-closure double-submit race that recurred on grainline
  (2026-08-28) after an earlier fix — see the "best practices" item's own
  history — both cases were only caught because someone happened to be
  looking, not because anything was watching.
  Genuinely open, not to be resolved without more thought:
  - **Where does the comparison happen?** Something would need to look
    across multiple archived runs' `.session-log.jsonl` `fix` events,
    `git log` messages, or `REPORT.md` findings and match "this is the same
    underlying issue" across runs with differently-worded descriptions —
    that matching problem is the hard part, not the diffing itself.
    Candidates: extend `Reporting` (it already has per-run access to this
    data, but runs once per run, not across runs); a separate periodic
    cross-run audit step (run manually, or after every N runs, rather than
    live); or something even simpler — a checklist `Reporting` appends to
    per pattern-class, that a human skims periodically rather than a fully
    automated matcher.
  - **What counts as "recurring" enough to surface?** Twice is what it took
    to notice both real cases so far, but a threshold picked from n=2 isn't
    really tuned to anything.
  - **Where does a surfaced pattern go once found?** Straight into
    `BACKLOG.md`, a new `CHANGELOG.md` entry proposing a fix, or a direct
    edit to the relevant agent/`BASE-*.md` file for a human to review —
    each implies a different amount of autonomy for whatever's doing the
    surfacing.
  - Relates to the "best practices" item's own Bucket 1/2/3 audit
    (2026-08-31) — that was this exact exercise, done once, by hand, across
    the whole `container/agents/` tree rather than across run history. The
    two might end up being the same mechanism looking at two different
    inputs (static rule text vs. live run outcomes), worth deciding
    together rather than separately if this comes back.
- **`--model` tiering per workflow step**, instead of the current
  single-model monolithic session. Evidence so far (cache-read ratios of
  ~137:1 to ~171:1 across several separate runs) argues against
  restructuring without a much stronger reason, since it would break the
  prompt-cache reuse the current design gets for free. Revisit only if run
  volume grows enough that per-step cost actually matters more than it does
  now.
- **`execute_command`'s timeout value (10 min default) is a guess**, not
  tuned against real data — generous enough that it's never actually fired
  yet. Revisit if it ever fires on a legitimately-slow-but-not-hung
  command.
- **Cloud deployment open questions** (pre-dates T2/T3): whether
  `requestEscalation` needs a formal cloud-side equivalent (a
  `project_errors` row or dedicated endpoint) designed now or when that
  work actually starts; whether a separate external MCP proxy service is
  needed at all vs. the in-container server calling a project-tracking API
  directly (leaning toward the latter for simplicity).
- **`.env` fresh-worktree gap — half-fixed 2026-08-31.** New
  `ensure_env_file()` in `container-tests/lib/common.sh`, called from both
  launcher scripts alongside the existing `ensure_mcp_deps()` (same
  pattern, not a new script) — if the current checkout has no `.env` at
  all, copies it from the main checkout (resolved via the same
  `git rev-parse --git-common-dir` trick `reset-workspace.sh` already
  uses). Leaves an existing `.env` alone rather than overwriting it, even
  if it's missing a key the main checkout has since gained. **This only
  closes the "fresh worktree has no `.env` at all" half of the original
  gap.** The other half — the actual root cause of the T4 incident
  (2026-08-25): a credential added to a worktree's `.env` never
  propagating back to the main checkout before that worktree was cleaned
  up — is still a discipline this doesn't automate; a script can't know a
  human just added a credential somewhere. Still worth remembering: add a
  new credential to the *main* checkout's `.env` first, then let it flow
  out to new worktrees from there.
- **Phase 2 (Cloud Automation) and Phase 3 (Customer Experience)**, per
  `plans/PROJECT-OVERVIEW.md` — the big-picture roadmap beyond local
  testing. Phase 3 specifically (customer handoff/delivery) already has its
  own memory note (`project_customer_handoff_gap.md`) — explicitly deferred
  until at least that phase, not Phase 1 work. **Database provider is part
  of this transition (2026-08-25 decision)**: Neon gets replaced with an
  AWS-based database approach when Phase 2 starts — a reason not to invest
  further in Neon-specific tooling (branch cleanup automation, quota
  management) beyond what already exists.
- **A separate management "thread"/session running alongside the main
  workflow session, so `process-manager`/`stuck-detector`/other
  process-facilitating agents actually get exercised (2026-09-03, user's
  own idea, explicitly not fleshed out yet).** Today, one Claude session
  plays every agent role in sequence — `WORKFLOW.md` is explicit that
  "there is no separate orchestrator process — you *are* the coordinator,"
  and each "agent invocation" is that same continuous session adopting a
  role for a turn, not a genuinely separate process (`run-full-workflow.sh`
  itself only ever runs one `claude -p` invocation; `run-single-agent.sh`,
  which does drive one agent at a time via separate processes, is
  explicitly documented as a stricter test rig, not the real target
  design). The idea: split this into two concurrent sessions — one running
  the actual build workflow starting with Workflow Planner (roughly what
  exists today), and a second running Project Manager, Stuck Detector, and
  the other currently-unused/rarely-used process-facilitating agents
  (`session-logger`, `workflow-coordinator` — see also the T7/roundhouse
  item above, which already wants `workflow-coordinator` doing real
  orchestration work — `os-troubleshooter`, `process-manager`) watching the
  first session and actually intervening, rather than those agents sitting
  at the 0-calls-ever end of the discretion-mechanism audit (see the
  "Pure-discretion mechanisms" item above) because nothing ever puts them
  in a position to act. **Genuinely not designed — real open questions,
  not just details**: does this require two actual separate Claude
  sessions/processes communicating purely through `.project-state.json`
  and `.session-log.jsonl` (the only channel that exists today), which
  would be a real architectural departure from "one continuous session,"
  or something lighter-weight; what does the supervisory session actually
  *do* when it notices something (today `requestEscalation` stops and
  waits for a human — would a supervisory session resolve some classes of
  problem itself, and if so which); how the two sessions avoid racing on
  the same workspace/git state. Don't design this in the abstract — same
  discipline as every other "wait for the real case" item in this file,
  except here there isn't yet a concrete failure this would have caught to
  design against, which makes it a harder item to size than most on this
  list.

  **One concrete prerequisite resolved, 2026-09-03 — the third open
  question above ("how do the two sessions avoid racing on shared state")
  answered with real evidence, not left for whenever the rest of this gets
  designed.** Before any supervisory-session design is worth attempting,
  two genuinely separate processes have to be able to touch
  `.project-state.json`/`.session-log.jsonl` at all without corrupting
  them — confirmed they could NOT, live: `container-tests/mcp/concurrency-
  stress-test.mjs` (new, spawns two separate `project-state-server.js`
  processes against the same workspace, mirroring two separate `claude`
  sessions each spawning their own MCP server subprocess over stdio — the
  real architecture, not a simplification of it) showed 49 of 50
  concurrent `agentStarted`/`agentCompleted`/`eventLogged` calls getting
  silently lost almost every run on the unpatched server — every reader
  saw the same stale state before any writer's save landed, so whichever
  writer saved last simply clobbered the other 49's work. Root cause:
  `loadState`/`saveState` were plain, unlocked `fs.readFile`/`fs.writeFile`
  — a classic cross-process lost-update race, unsurprising once looked
  for, but previously untested.

  **Fixed** in `container/mcp/project-state-server.js`: a cross-process
  advisory lock (`fs.open(lockPath, "wx")` — atomic exclusive create,
  retry-with-backoff while it's held, a 10s staleness timeout so a
  crashed holder can't deadlock every future call) wraps every handler
  that mutates `.project-state.json` or appends to `.session-log.jsonl`
  (`agentStarted`, `agentCompleted`, `agentFailed`, `requestEscalation`,
  `eventLogged`, `set_env_var`, `git_commit`) — one lock covering both
  files, not two, since call volume is low enough that the simplicity of
  a single lock outweighs any micro-throughput cost. `writeJson` also
  became write-then-rename (atomic on the same filesystem) so a reader
  (`getProjectState`, `getPreviousAgentOutput`) can never observe a torn
  write even without holding the lock itself. One real Windows-specific
  gotcha found and fixed along the way, live, via the same stress test:
  Node's `fs.open(path, "wx")` can throw `EPERM` instead of `EEXIST` on
  Windows when the lock file already exists (a known Node-on-Windows
  quirk) — the lock's own retry branch only checked for `EEXIST`, so an
  `EPERM` was escaping as a fatal error instead of triggering the retry it
  should have. Fixed by treating both the same. (`/workspace` is a
  Windows bind mount in this project's actual dev environment even from
  inside the Linux container, via Docker Desktop — so this isn't a
  test-harness-only artifact, it's directly relevant to how this code
  actually runs today.) Re-verified clean after each fix: 15/15 stress
  runs at the original load, an isolated run at 4x the load (200 total
  concurrent calls, ~16s) clean, and `container-tests/mcp/smoke-test.mjs`
  (the existing single-client regression check) still passes all 14
  tools with no change in behavior for the normal single-session case.

  **Scope boundary when this was first written**: this only protected the
  *metadata* files, and did not make it safe for two agents to both
  `git commit` the same working tree expecting clean attribution. **That
  second half closed the same day** (2026-09-03, in response to the
  user's own follow-up question) — see `git_commit`'s entry immediately
  below. The user's own actual near-term goal isn't concurrent
  *code-writing* agents (no plan to have two agents editing the same
  source files at once) — it's concurrent test/validation and
  planning-phase agents, which mostly touch disjoint files, making the
  attribution fix directly sufficient for that case without needing full
  workspace isolation (separate worktrees/branches per agent) at all. The
  three original open questions above are otherwise still fully open (two
  real sessions vs. something lighter-weight; what a supervisor actually
  *does*).

- **`git_commit` now requires naming its own files — Built 2026-09-03,
  same session, direct follow-up to the concurrency fix above.** The lock
  above serializes *when* commits happen but does nothing about *what*
  gets staged — `git add -A` swept in everything sitting in the tree
  regardless, so even with commits perfectly serialized, one agent's
  commit could still silently absorb another concurrently-running agent's
  in-progress, not-yet-ready edits. Fixed by making `git_commit`'s `files`
  parameter (workspace-relative paths, a file or directory) **required, not
  optional** — the call now fails schema validation outright without it,
  and there is no `git add -A` code path left in the tool at all. Chose
  required-not-optional deliberately, per this project's own repeated
  lesson that a prose-only version of a rule like this reliably gets
  silently skipped (`dependency-resolution` as a catalog entry, advisor
  consultation as pure discretion, the watchlist tip-off — all failed the
  same way until made structural). `BASE-AGENT.md` updated in two places:
  the `git_commit` tool description, and a new paragraph in "The Universal
  Work Cycle" stating the discipline (you already know which files you
  touched — you just wrote them).

  **Verified live**: `container-tests/mcp/smoke-test.mjs` (extended, no
  longer skips `git_commit`) now git-inits its scratch workspace and
  proves both directions — a commit scoped to one file leaves a second,
  deliberately-unrelated file untouched and still untracked afterward (the
  actual attribution guarantee under test, not just that the call
  succeeds), and a call omitting `files` is correctly rejected with a
  schema validation error. All 14 tools still pass.

  Deliberately did **not** rewrite the ~15 existing terse
  `git_commit("slug", "message")` citations scattered across individual
  agent/skill files (`visual-designer.md`, `dependency-resolution.md`,
  etc.) — those already omit the also-real `execution_id` param without
  causing confusion, since `BASE-AGENT.md` (read first, by every agent) is
  the authoritative source for the tool's actual contract, not those
  narrative pointers. Revisit only if real confusion shows up in practice,
  not preemptively.

- **Management pipeline / main pipeline split — Built 2026-09-03, same
  session, first real step on the original item above.** Both real
  prerequisites (the concurrency lock, `git_commit` scoping) landed first;
  this is the actual architectural departure from "one continuous session"
  those existed to make safe. New `container/workflows/MANAGE-PIPELINE.md`
  — a structural peer to `WORKFLOW.md`, now the actual entry point.
  `project-manager.md` rewritten: no longer plays every build/validate/
  deploy role inline; instead starts `WORKFLOW.md`'s execution as a
  genuine sibling `claude` process (backgrounded via `execute_command`,
  PID-tracked per `skills/pid-file-backgrounding.md` — the same "two
  `claude` processes in one container" mechanism
  `concurrency-stress-test.mjs` already proved safe, now with real agent
  prompts), then checks on it periodically (a stated, overridable
  interval — `MANAGEMENT_CHECKIN_INTERVAL_SECONDS`) rather than
  continuously, invoking Stuck Detector on a cadence instead of relying on
  in-the-moment self-judgment from inside the session doing the work.
  `stuck-detector.md` rewritten to match — it's now *always* an outside,
  whole-history view by construction, not a discretionary second opinion
  Project Manager asks for when uncertain. `workflow-planner.md`'s "When
  Called"/"Next Agent" updated (no Project Manager role exists inside the
  main pipeline to invoke it or receive control back from it anymore).
  `run-full-workflow.sh`'s `AGENT_PROMPT` now points at
  `MANAGE-PIPELINE.md`.

  **The three-way split agreed in conversation, and where each piece of
  Project Manager's old bundled job actually ended up**: (1) orchestration
  and stuck-detection moved fully to the management pipeline; (2)
  confirming prerequisites, tracking phase transitions, recognizing
  completion, and invoking Session Logger/Workflow Coordinator stayed as
  baseline behavior of whatever session executes `WORKFLOW.md` — these
  have to happen in real time from inside the session doing the work, so
  they structurally couldn't move out; (3) Project Manager and Stuck
  Detector are removed from `WORKFLOW.md`'s Base Agents entirely.

  **Deliberately scoped small, per the user's own framing** — this is step
  one toward a larger goal (concurrent test/planning agents *inside* the
  main pipeline was a separate, later item at the time this was
  written — **built same session, see "Parallel validation batch" below**;
  the T7/roundhouse `workflow-coordinator` multi-service item above is
  still genuinely later, blocked on a real spec), not the whole vision at
  once. Two roles only (Project Manager, Stuck Detector). v1 behavior on a
  `stuck: true` verdict is escalate, not auto-remediate — real value
  already from a
  second, outside, periodic check catching a stall or a genuinely dead
  process the main pipeline can no longer self-report (because that
  in-the-moment judgment doesn't exist inside it anymore), without taking
  on the much bigger "what should a supervisor auto-fix" design question.

  **One known, deliberately unaddressed gap**: `run_full_workflow_
  resumable`'s automatic resume-on-rate-limit protection now only covers
  the top-level management-pipeline session. The main-pipeline process
  Project Manager backgrounds via a plain `claude-run` call has no
  equivalent — if *it* gets rate-limited mid-build, it just dies, the same
  way every run did before that resume protection existed at all. Worth
  fixing once this design is otherwise proven out, not before.

  **Exercised live, 2026-09-03, and more informative than a clean run
  would have been** — ran `run-full-workflow.sh` against
  `specs/tier-0-smoke-test/consulting-firm.json` with
  `MANAGEMENT_CHECKIN_INTERVAL_SECONDS=30`. Confirmed, with real evidence,
  every piece of the design: `ps aux` inside the container showed two
  genuinely separate `claude` processes (the management-pipeline session
  and the main-pipeline session it backgrounded), each with its own
  `node /mcp/project-state-server.js` subprocess, both writing to the same
  `.session-log.jsonl` with zero corruption under real (not synthetic)
  concurrent load — the concurrency lock holding up in practice, not just
  in `concurrency-stress-test.mjs`. `workflow-planner` ran as the main
  pipeline's own genuine first step, composed a real, well-reasoned
  include/exclude plan with no Project Manager role involved. Project
  Manager's periodic check-ins (7 of them) were substantive and accurate,
  not filler — correctly judging a 7.5-minute quiet gap during Next.js
  scaffolding as not-yet-concerning, then actually invoking Stuck Detector
  on schedule per its own stated cadence, which correctly returned
  `stuck: false` with real evidence both times it ran. Real `git_commit`
  calls under the new required-`files` contract worked cleanly throughout
  (scaffold, per-component commits, a mid-build fix) with no friction from
  the schema change.

  **Then a real rate limit hit mid-run (during `e2e-testing`), and the
  run's behavior under that failure was the most valuable evidence of
  all.** `run_full_workflow_resumable`'s existing auto-resume mechanism
  correctly resumed the *management-pipeline* session in a new container
  (`claude --resume`, same as it always has). On resuming, Project Manager
  correctly determined the main-pipeline's sibling process had **not**
  survived the restart — precisely the one known, deliberately unaddressed
  gap already documented above (a plain backgrounded `execute_command`
  child has no resume mechanism of its own) — confirmed via the dead
  session's own final stream event (`is_error: true`, execution left
  `in_progress`). Rather than silently failing or attempting to restart
  the pipeline itself (explicitly out of v1 scope, see `project-
  manager.md`'s Error Handling), it checked whether any `set_env_var` call
  had happened that would need re-establishing (none had, correctly
  confirmed by grepping the log rather than assuming), confirmed every
  completed unit of work through Frontend Developer was safely committed
  to git, and called `requestEscalation` with a complete, accurate,
  genuinely well-written account of exactly what happened and why. This is
  the escalate-not-auto-remediate v1 design working exactly as intended,
  under a real failure this design didn't specifically anticipate hitting
  during its own first live test — not a designed scenario that happened
  to go right, a genuinely unplanned one that still resolved safely.

  Confirms the resume-protection gap is real (not just a documented
  theoretical risk) and confirms the system's response to it is safe: no
  corruption, no silent failure, no hang — a clean, accurate escalation a
  human can act on directly (including the dead session's own ID, in case
  someone wants to resume the orphaned main-pipeline session by hand).
  Fixing that gap moved from "worth doing eventually" to a real, next
  concrete candidate for this backlog, now that it's been shown to
  actually occur in practice, not just reasoned about in advance.

  **Superseded, 2026-09-07→12 — reverted, not just deprioritized.** The
  T7 multi-service work put this design under real cost measurement for
  the first time (see "Surfaced by the T7/subagent-dispatch work," earlier
  in this file) and found the opposite of what this entry assumed: the
  management-pipeline session's own coordinator overhead cost more than
  every actual unit of distributed work combined, on more than one
  comparable run. `MANAGE-PIPELINE.md` and `project-manager.md` are
  deleted; `WORKFLOW.md` is back to one continuous session with no
  separate supervisor, per the singular-pipeline design that won the
  comparison. `stuck-detector.md` is self-invoked again rather than run on
  an external cadence — see "Stuck Detector gap on the singular-pipeline
  branch," at the end of this file, for the real capability that reverting
  this split gave up (detecting a genuinely dead/frozen session, not just
  an in-progress stuck pattern). Kept here rather than deleted as the
  accurate record of why this was tried and what it cost — the container-
  per-service proposal is the current direction, not this.

- **Parallel validation batch — Built 2026-09-03, same session, direct
  follow-up to the management-pipeline split above.** The deferred "we'll
  do that in a minute" item from the pipeline-classification discussion,
  circled back to. Confirmed 5 of `WORKFLOW.md`'s Validation & Deployment
  agents — `code-review`, `visual-validation`, `performance-testing`,
  `accessibility-testing`, `security-audit` — are genuinely independent of
  each other (none reads another's own output via
  `getPreviousAgentOutput`; they were only ever sequenced because one
  continuous session processes things one at a time). `e2e-testing` stays
  a sequential gate before the batch (the "does this even build and pass
  its own suite" check — the deeper agents shouldn't spend cost auditing
  code about to change anyway); `requirements-tracer` stays sequential
  after it (a real dependency — it explicitly cross-checks the others'
  passes).

  **Same decide-vs-execute split as the management pipeline**:
  `workflow-coordinator.md` (one of the 3 Base/Management Agents the
  discretion-mechanism audit found with 0 calls ever — see "Pure-
  discretion mechanisms don't work" above) decides the dependency
  structure and hands back a `parallel_groups` entry — it already had this
  concept, written before real concurrent dispatch was possible, so
  "parallel" only ever meant same-session interleaving; now it means real
  dispatch. It does not itself background/wait/aggregate — that's the new
  `skills/parallel-agent-dispatch.md`, invoked directly by whatever
  session is executing `WORKFLOW.md` when it receives a `parallel_groups`
  entry back. The skill generalizes the exact single-sibling-process
  mechanism `project-manager.md` already uses and this session already
  live-verified, to N: each batch member gets `run-single-agent.sh`'s own
  proven `AGENT_PROMPT` construction ("Act as the `{slug}` agent ONLY..."),
  backgrounded via its own `execute_command` call (not one call chaining
  all N with a shell `wait`, so no single call risks approaching
  `execute_command`'s own timeout), PID-tracked per `skills/pid-file-
  backgrounding.md`, polled with the same bounded-sleep-and-check loop
  `project-manager.md`'s own monitoring already proved live.

  **Decided in conversation: collect all findings before routing back,
  don't stop at the first failure** — wait for every batch member to
  resolve even if one fails early, aggregate every finding into one list,
  hand it back together. Each of the 5 agents' own `.md` files had
  hardcoded chain language left over from single-session sequencing
  (`visual-validation.md` said "before Performance Testing," its own "Next
  Agent" pointed straight at it, etc.) — all five updated: "When Called"
  now names the batch instead of a specific predecessor/successor,
  "Next Agent" now says control returns to the dispatching session, which
  moves to `requirements-tracer` once the whole batch resolves (success)
  or routes the aggregated findings to the owning developer (failure) —
  not an immediate one-at-a-time hand-off.

  **First live attempt (2026-09-03) found and fixed a real, different bug
  before ever reaching the batch itself** — the main pipeline's own child
  process died with zero real work done, because it could see `/workspace/
  .main-pipeline.pid` (its own tracking file, written by the management
  pipeline) in the same shared workspace, misread the alive PID it named
  as evidence a sibling process already claimed the work, and deferred/
  exited. Project Manager's own escalation logic correctly diagnosed this
  from the dead process's own output and escalated rather than retrying
  blindly — the resilience design working correctly again, under yet
  another real failure mode this design didn't specifically anticipate.
  **Fixed**: PID/usage-tracking files for both the single-sibling
  (`project-manager.md`) and now-N-sibling (`skills/parallel-agent-
  dispatch.md`) cases moved from `/workspace` to `/tmp` — matching
  `pid-file-backgrounding.md`'s own pre-existing example, which already
  used `/tmp` (a convention this design should have followed from the
  start). `/tmp` isn't part of any `--add-dir` grant a dispatched session
  receives, so it's structurally outside what any of them would ever
  legitimately encounter — not just a filename convention, a real
  boundary. The parallel batch's own siblings carry this risk against
  *each other's* PID files too, not just their own, so the same fix
  applies there even though this specific run never got far enough to
  exercise the batch mechanism itself.

  **Second live attempt (2026-09-03, same day): the dispatch mechanism
  itself worked — genuinely well — and surfaced a second, more important
  bug in the process.** `workflow-coordinator` correctly identified the
  5-member group; Project Manager dispatched all 5 as real sibling
  processes (distinct PIDs, all `agent_start` within 6 seconds of each
  other — real parallelism, not sequential); every member did real,
  substantive, independent work — `code-review` consulted 3 real advisors
  (one, `responsive-design-expert`, found and directly fixed a real
  44px-touch-target violation and committed it), `performance-testing`
  ran a real Lighthouse audit (99 perf / 100 a11y), `visual-validation`
  did a real breakpoint sweep, `security-audit` did a real baseline
  check — and, most importantly, `accessibility-testing` found a
  **genuine WCAG 2.1 AA 1.4.11 failure** (ContactForm's input/textarea
  border contrast ~1.24:1 against a 3:1 requirement) with a specific,
  actionable fix suggestion already recorded. This is the validation
  batch doing exactly its job, for real.

  **But right after dispatching, the main-pipeline process ended its own
  turn ("monitoring continues in the background — no action needed from
  me until the batch resolves") — and because it runs as a single
  non-interactive `claude -p` process, ending that turn exited the whole
  process immediately.** The 5 siblings kept running independently
  (they're real separate processes) and did finish, but nothing was left
  to read their results or route the accessibility finding anywhere.
  `requirements-tracer`/`deployment-executor`/`deployment-validator`/
  `customer-report`/`reporting` never ran. Project Manager (the
  management pipeline, genuinely a different, separate process) caught
  this correctly at its next check-in: confirmed the dead PID, read
  `/tmp/.claude-usage-main.json` to reconstruct exactly what happened,
  confirmed the real accessibility finding and its fix suggestion, and
  escalated with a complete, accurate, actionable report (including a
  recommended next step: fix the contrast issue, then resume the main
  pipeline from `requirements-tracer` onward) — the resilience design
  working correctly for the third distinct real failure mode tonight.

  **Fixed**: `skills/parallel-agent-dispatch.md`'s Phase 3 and
  `WORKFLOW.md`'s own reference to it now state explicitly and forcefully
  that a `-p` process has no "later" — producing a final response before
  the whole group resolves exits the process with nothing left to act on
  results, unlike the top-level management-pipeline session, which
  genuinely does survive a turn ending (a real, separate `--resume`
  mechanism). The polling loop must be a sequence of tool calls within the
  *same* continuous reasoning, never something described as happening "in
  the background."

  **Still not yet exercised live with this fix in place** — re-verify via
  `run-full-workflow.sh` against `specs/tier-0-smoke-test/
  consulting-firm.json`, confirming the dispatching session actually stays
  alive through the whole batch this time and correctly routes the
  aggregated findings (very likely including this exact real accessibility
  fix, since nothing about the underlying border-contrast bug has changed)
  to `frontend-developer` before continuing to `requirements-tracer`.

- **Customer-supplied images — Built 2026-09-03**
  (`requirements.customer_assets` in the spec schema,
  `container/agents/design/image-curator.md`'s Steps 2a/3/4/4a). Resolves
  the photography slice of this item — the concrete case that actually
  motivated it (Image Curator always reaching for Pexels stock even when a
  real customer would want their own venue/product/team photos). Decided
  **Phase 1 scope**, not deferred to Phase 3: the user's own call, made
  deliberately analogous to Phase 2's eventual upload path rather than
  throwaway scaffolding — see the reasoning below.

  **Schema**: `requirements.customer_assets: [{ path, applies_to,
  description }]`, `path` workspace-relative, expected to already exist
  when the agent reads it. `[]`/absent (every existing spec) is unchanged
  behavior — 100% Pexels-sourced, same as before this change.

  **Why this is a real Phase 2 analog, not a Phase 1 hack**: checked
  `plans/phase-2/project-api-spec.md` directly — zero mentions of
  file/image/upload today, so there's no existing Phase 2 design to mirror
  literally. But `mcp-server-spec.md`'s dual `MCP_MODE=local`/`external`
  design already establishes the right shape: an agent shouldn't need to
  know whether an input arrived via a local file or a real API call, only
  that it's there at a known point when read. Applied to files the same
  way: Phase 1 seeds `workspace/customer-assets/` via the existing
  `./workspace:/workspace` bind mount (`docker-compose.yml`) — the same
  manual mechanism that already seeds `.spec.json` itself — and Phase 2
  will later materialize an uploaded file into the same workspace path
  before the session starts instead. Image Curator only ever reads a file
  at a known path; it doesn't change when Phase 2 arrives.

  **Object/file storage — resolved, not deferred**: no new storage agent,
  skill, or S3/Blob provisioning built for Phase 1. Customer-supplied
  images get committed into `public/images/` and served by Vercel's static
  hosting, exactly like Pexels images already are — that already works at
  Phase 1's testing scale. Real object storage is a genuine Phase 2/3 need
  once real customer upload volume exists (git-committing every customer's
  photos doesn't scale to production), but building it now with no real
  volume to validate it against would be speculative infrastructure — the
  same trap `progressUpdated` fell into (built, ~0 real consumers, removed
  2026-09-02). Revisit once Phase 2 has real volume to design against.

  **Scope cut, deliberate**: only `image-curator.md` consumes
  `customer_assets` in this pass. Visual Designer using customer brand
  guidelines and Architecture Designer using customer site-map/diagram
  references — the broader framing this item originally carried — is a
  separate, real, **deferred** follow-up, not built now: neither has an
  existing mechanism to extend the way Image Curator's Pexels sourcing did,
  and neither has an obvious automated way to verify the agent actually
  used the reference material correctly, unlike photography (the manifest
  shows `source: "customer"` and the right file lands in `public/images/`).
  Worth a real backlog item of its own once a concrete need surfaces,
  rather than building it speculatively alongside this.

  **Exercised live, 2026-09-03, real success**: ran
  `container-tests/run-single-agent.sh design/image-curator` against a
  workspace seeded with `marrow-and-vine-bistro.json` (its
  `customer_assets` entry + the sibling
  `marrow-and-vine-bistro-customer-assets/hero.png`). Result: `Hero` came
  back `source: "customer"` at `public/images/hero/1.png`, no
  `photographer`/`attribution_url`; `MenuHighlight` (4 images) and
  `Gallery` (10 images) — neither covered by `customer_assets` — still
  sourced from Pexels exactly as before, full photographer/attribution
  metadata intact. Commit history shows the right per-unit shape (a
  separate `image-curator: place customer-supplied image for Hero` commit,
  distinct from the two Pexels-sourcing commits). Zero escalations,
  `agent_complete` reported cleanly. One real gap this run surfaced and
  fixed: Step 4a originally said the target path literally ends `.jpg` —
  the agent correctly judged that was shorthand for the directory
  convention, not a mandate to transcode the customer's actual `.png`
  file, and logged that reasoning via `eventLogged` rather than guessing
  silently — `image-curator.md`'s Step 4a now says so explicitly
  (`{n}.{ext}`, preserving the source extension) so the next run doesn't
  have to re-derive the same judgment call.

  Schema validation/versioning (the other thread "spec canonicalization"
  originally named) stays untracked/unbuilt — genuinely a separate concern
  from customer-supplied assets, not folded in here after all.

## From original planning docs (plans/phase-1, plans/phase-2)

- **"Skills vs Agents" concept — built 2026-08-31.** New
  `container/skills/` directory (mounted at `/skills`, `--add-dir /skills`
  added to both launcher scripts in `container-tests/lib/common.sh`), one
  markdown file per skill (Purpose/Parameters/Procedure/Output/Error
  Handling), referenced by an agent's own new "## Skills Used" section
  (parallel to "## MCP Tools Used") — documented as a convention in
  `BASE-AGENT.md`. 5 built, none with a real second caller yet — each
  justified differently, not a blanket "extract everything":
  - `neon-branch-provisioning` (from `deployment-planner.md` Step 4a)
  - `vercel-project-linking` and `vercel-env-var-push` (from
    `deployment-executor.md` Steps 2-3)
  - `vercel-deployment-status-check` (from `deployment-validator.md`'s
    entire Process) — deliberately platform-named rather than generic,
    reserving the extension point for a future `<platform>-deployment-
    status-check.md` sibling per the "Deployment verification is
    Vercel-specific" item below, without speculatively building that
    sibling now
  - `pid-file-backgrounding` (from `BASE-AGENT.md`'s Conventions *and*
    `process-manager.md`'s Process — this one had a genuine 2-file
    duplication even with only one real caller)
  **Explicitly considered and dropped**: GitHub operations (nothing in the
  codebase does repo/collaborator management) and npm operations (every
  reference is already a single bare command, no procedure to extract) —
  confirmed empty, not just skipped.
  **3 more built the same day, same platform-named reasoning as
  `vercel-deployment-status-check`** — a project's real technology choices
  (ORM, auth library, image-sourcing provider) each get their own skill
  instead of the agent that uses them hardcoding one option inline:
  - `prisma-schema-setup` (from `data-model-designer.md` Phase 3, including
    the real `prisma@^6` vs. unversioned-resolves-to-v7 gotcha)
  - `nextauth-credentials-setup` (from `backend-developer.md` Phase 3,
    including the `NEXTAUTH_SECRET`/production-URL-derivation gotchas —
    notably still couples to Vercel internally for the URL-derivation
    step, flagged explicitly in the skill file rather than pretending it's
    platform-neutral)
  - `pexels-image-sourcing` (from `image-curator.md` Step 4). **Unsplash
    support removed entirely, not just left un-extracted (2026-08-31,
    explicit user call)** — `UNSPLASH_TOKEN` dropped from `.env.example`
    and `environment-validator.md`'s presence check, and
    `image-curator.md`'s Phase 3-4 branch between the two providers is
    gone; Pexels is now the only path, hard-blocking if `PEXELS_TOKEN` is
    absent. Reinstating Unsplash later means restoring the branch in
    `image-curator.md` (or building a parallel `unsplash-image-sourcing`
    skill) plus the env var, not a from-scratch design — this was a
    removal of working code, not a gap that was never built.
  **Considered and ruled out as not skill-shaped**: Next.js/React/Tailwind
  (the framework itself) and Playwright (the test framework) — both are
  woven through nearly every agent rather than being one bounded procedure
  within one agent's job; extracting either would mean pulling out "how to
  use the framework," not "one operation."
  **Not yet exercised live** — the next T3/T4/T5 run that invokes any of
  the deployment agents, Process Manager, Data Model Designer, Backend
  Developer, or Image Curator is the first real test that dispatching to a
  skill file actually works inside the container.
- **Post-launch monitoring/observability has no owner.** `plans/phase-1/container-spec.md`'s
  "What's NOT Included" names "monitoring/observability agents" and nothing
  since has picked this up — every agent built so far is about the *build*
  pipeline (design → dev → validate → deploy), nothing about watching a
  site after it's live. Distinct from `Deployment Validator`'s one-time
  post-deploy check.
- **`plans/phase-1/workflow-spec.md`'s "Future Workflows" section is stale,
  not a live item** — it describes one-workflow-file-per-project-type
  (`crud-app-workflow.md`, `e-commerce-workflow.md`, `mobile-app-workflow.md`),
  superseded twice over: first by the T3 decision (2026-08-23) that one
  `website-workflow.md` handles the full complexity range via core/candidate
  steps, then by the 2026-08-30 generalization that replaced
  `website-workflow.md` itself with `WORKFLOW.md`'s roster-composition
  design (see `CHANGELOG.md`). Noted here so it doesn't get mistaken for a
  real backlog item if re-read later — genuinely new project types
  (mobile/desktop, brownfield) remain unbuilt and unrepresented, which is
  the live version of this thought, not the stale per-type-file idea.
- **`plans/phase-2/` is a complete, ready-to-build plan for the next major
  phase** (cloud infra: ECS Fargate, RDS Postgres, an external MCP service,
  a full DB schema, a REST API, its own testing strategy) — treat the whole
  directory as one standing backlog pointer rather than re-enumerating it
  here. The genuinely *unresolved* decisions within it (not just "later
  phase," actually undecided):
  - IaC tool choice explicitly TBD (Terraform vs. CloudFormation vs. CDK vs.
    Pulumi) — `infrastructure-spec.md`
  - Where the future DB-generated workflow markdown actually lives — 3
    options on the table (S3 bucket / baked into the image / generated
    dynamically via an MCP tool), explicitly undecided —
    `database-spec.md`, "Workflow Markdown Generation." Workflow Planner's
    `agentCompleted`-based plan recording (built 2026-08-28, generalized
    2026-08-30) already answers this in practice for the *plan itself*
    (the dynamic-MCP-tool option) — the roster document (`WORKFLOW.md`)
    that plan is composed *from* is still a static file, so this item isn't
    fully closed.
  - Container→MCP authentication mechanism unspecified (project ID in
    headers? JWT?) — `container-spec.md`
  - `container-spec.md`/`mcp-server-spec.md` both still describe
    `progressUpdated` (→ "Update projects table") as part of the future
    cloud tool surface — removed from the actual Phase 1 implementation
    2026-09-02 since nothing read the state it wrote. Not a contradiction
    to fix now (a `projects` table a real dashboard reads is exactly the
    real consumer Phase 1 never had), just a reconciliation point to
    revisit when Phase 2 actually starts: re-add it then if that table
    still gets built, rather than assuming the Phase 1 removal carries
    forward automatically.
  - A possible future migration to a graph database (Neo4j) if
    workflow-traversal queries get complex — explicitly speculative, no
    stated trigger condition, lowest-priority item in this list —
    `database-spec.md`, "Future Considerations"
  - **Worth flagging positively, not just as an open question**:
    `mcp-server-spec.md`'s "Dual Mode Support" (`MCP_MODE=local` vs.
    `external`) is already a concrete, well-thought-out design — it's the
    specific mechanism meant to let Phase 1's container become Phase 2's
    without a rewrite. Worth keeping in mind as the bridge design once
    Phase 2 actually starts, not just another TBD.

## Candidate agents beyond the 42 (2026-08-25, not committed)

Speculative — a list to react to later, not a queue to build from. Every
one of the 42 built so far came from a concrete planned slot or a real
encountered gap (`feedback_agent_build_methodology.md`'s discipline); none
of these have that yet. Each is motivated by something actually observed
this session, not blue-sky brainstorming, but "motivated" isn't the same
as "needed" — don't build any of these without a real spec/run surfacing
an actual gap they'd close.

- **SEO Auditor** (validation) — meta tags, sitemap, robots.txt, structured
  data, canonical URLs. Genuinely untested by any validation gate so far
  (Performance/Accessibility/Security Audit don't cover it), and a real gap
  for a system whose whole output is public-facing websites.
- **Content/Copy Editor** (design or validation) — reviews generated
  marketing/UI copy for tone consistency, grammar, and clarity. No current
  agent checks *written content quality* as its own dimension — Visual
  Designer covers the design system, Frontend Developer implements
  correctly, but nothing reads the actual words for quality the way
  Accessibility Testing reads contrast ratios.
- **Billing/Payments Expert** (Dev Advisor) — T4 established real
  multi-user SaaS patterns for the first time; a future SaaS spec that
  actually needs subscriptions/payments (Stripe or similar) has no
  advisor coverage today, unlike every other domain API Design Expert
  already covers structurally.
- **Cost Guard** (management) — mid-run spend/turn monitoring distinct
  from `Stuck Detector`'s workflow-*correctness* focus (a run can be
  correctly, expensively spinning). Directly motivated by an early
  token-budget conversation — there's currently no agent watching spend
  *during* a run, only `Reporting`'s after-the-fact tally.
- **Code Review agent** (validation) — **Built 2026-09-03**
  (`container/agents/validation/code-review.md`), wired into
  `WORKFLOW.md`'s roster right after `e2e-testing`. Runs after
  development, loops through Deployment Planner's `advisor_watchlist`, and
  invokes each named advisor in turn, from that advisor's specific domain
  perspective, against the real, finished code (not the spec/requirements
  the way `deployment-planner` itself reads). Directly motivated by this
  session's confirmed, repeated finding (see the "Pure-discretion
  mechanisms" item above) that watchlisted advisors get silently skipped
  when consultation is left to the building agent's own in-the-moment
  discretion, even when the watchlist names the exact advisor for the
  exact code being written. Closes that gap the way `architecture-designer`
  and `dependency-resolution` already do — roster-mandatory, not left to
  per-agent discretion — while still reviewing real code (unlike
  pre-invoking the advisor during planning, before anything exists to
  review). Open questions resolved during the build: **always included**
  in the roster (like `e2e-testing`/`requirements-tracer`), not gated on
  `advisor_watchlist` at Workflow Planner's plan-composition time — that
  watchlist doesn't exist in its final, relayed form until Deployment
  Planner runs, which is after Workflow Planner has already composed the
  whole plan, so gating inclusion on it wasn't workable; real work happens
  only when the watchlist it reads at its own Phase 1 is non-empty, same
  "always run, depth scales" shape as Security Audit. **One invocation per
  watchlist entry**, not one covering all entries. **Sequential, not
  parallel** — this project has no mechanism yet for concurrent agent
  execution within one session (see "management thread/session
  separation" below); revisit once that exists. **No special-case overlap
  handling needed against `security-audit`/`e2e-testing`** — treated the
  same way Functional Testing and Security Audit's own auth-boundary
  checks already coexist (two independent checks, two different lenses),
  not as redundant effort to avoid. **Not yet exercised live** — first
  real test needs a spec whose `advisor_watchlist` comes back non-empty,
  the same way `backstop`/`roundhouse` tested the discretion-mechanism
  fixes this agent exists to backstop.
- **Customer-report agent — Built 2026-09-03**
  (`container/agents/management/customer-report.md`), wired into
  `WORKFLOW.md`'s roster right before `reporting`. A second, distinct
  reporting agent alongside the existing `reporting.md`, which writes
  `REPORT.md` for an internal/technical audience (agent-by-agent
  narrative, findings, cost/turn stats). This one writes
  `CUSTOMER-REPORT.md` — a plain-language "here's what was tested and
  verified about your site" summary, translated from the same real
  validation/deployment results, for a non-technical reader.

  **Overrode the Phase 3 deferral, deliberately** — the user's own call,
  same reasoning as the customer-images item above: real *delivery* to an
  actual customer (a portal, email, handoff flow) is still genuinely Phase
  3 and wasn't built here; the report *artifact itself* is useful today,
  read directly by the project's own operator after a Phase 1 test run, not
  only by a future real customer.

  **Both open questions from the original entry resolved**: (1) **new
  agent, not a mode on `reporting.md`** — the two audiences pull in
  opposite directions on the same content (`reporting.md`'s own Success
  Criteria require candor about internal debugging/cost; the customer
  version has to actively omit that same material while still surfacing
  anything genuinely customer-relevant), and mixing both into one agent
  with a mode flag risked either audience's Success Criteria quietly
  compromising the other's — same parallel-single-purpose-agents idiom
  this project already uses (Security Audit vs. Functional Testing;
  Code Review vs. Security Audit). (2) **reads the same underlying sources
  `reporting.md` reads** (`getProjectSpec()`, `getProjectState()`,
  `getPreviousAgentOutput()` against each validation/deployment agent that
  ran) — a genuinely separate read of the validation agents' own outputs,
  not a filtered re-parse of `reporting.md`'s own markdown file. Doesn't
  need `execute_command`/`compute-agent-report.js` at all, since cost/turn
  accounting is deliberately excluded — that stays `reporting.md`'s job,
  not duplicated here in translated form.

  Content: what was built (plain-language, from the spec's own
  `description`), what was tested and verified (one plain-language line
  per validation agent that actually ran — never a line for one that
  didn't), the acceptance criteria checklist (sourced from the spec's own
  already-English `acceptance_criteria`, not the internal file-path-
  annotated version), the live deployment URL, and — preserving
  `reporting.md`'s own "candid, not marketing copy" principle, scoped
  differently — any real, customer-relevant gap (an unmet criterion, a
  genuine limitation), while deliberately omitting anything
  engineering-internal (a container restart, a cost-table reconciliation
  gap, jargon) that a customer has no use for.

  **Exercised live, 2026-09-03, real success — even better than planned**:
  the roundhouse run's own archived `.project-state.json`/`.spec.json`
  (`../autocatalysis-runs/run-2026-09-03_015138-tier5-roundhouse-SUCCESS/`)
  turned out to still exist, complete with every real agent result —
  `reset-workspace.sh`'s dotglob archival copies them along with everything
  else. Seeded a workspace with the *real* files directly (no synthetic
  reconstruction needed) and ran
  `container-tests/run-single-agent.sh management/customer-report` against
  them. Result: clean `agent_complete`, summarized all 5 validation
  categories that actually ran (e2e-testing, functional-testing,
  performance-testing, accessibility-testing, security-audit), correctly
  pulled real numbers straight from each agent's actual stored `result`
  (Lighthouse 99-100 on both pages, "found and fixed one small
  accessibility issue" from a real `issues_fixed: 1` field) rather than
  inventing or omitting them, listed all 20 real acceptance criteria as
  met (matching `requirements-tracer`'s real `gaps: []`), named the real
  deployment URL, and correctly produced **no** Known Gaps section since
  the real run had nothing to report there. Zero cost figures, turn
  counts, or engineering jargon anywhere in the output. Confirms the
  design's core bet — reading each validation agent's actual `result`
  object directly, rather than only the fields each agent's own doc
  minimally specifies, surfaces real detail (like the Lighthouse scores)
  that isn't guaranteed by the documented schema but is genuinely present
  in practice.
- **Object/file storage planning — resolved 2026-09-03, no new
  infrastructure built.** Two originally-distinct threads here: (1) the
  `roundhouse` site looking comparatively bare, traced to `roundhouse.json`
  simply not declaring any image-driven sections (no `Gallery`, no
  photo-backed `Hero`) — `workflow-planner` correctly excluded
  `image-curator` per its own documented trigger condition, a spec-content
  gap, not a bug. **Still open**: whether image-forward sections should be
  considered more often when writing/reviewing specs, or whether there's a
  real gap in how image needs get identified in the first place — no
  action taken on this thread yet. (2) Whether real object storage
  (S3/Vercel Blob/Cloudinary) and customer-provided-vs-stock sourcing were
  needed — **both resolved together with the customer-supplied-images item
  above**: no dedicated storage agent/skill/provisioning, Image Curator's
  existing git-committed `public/images/` mechanism already covers
  customer-supplied images the same way it already covers Pexels ones; see
  that item's own "Object/file storage — resolved, not deferred" for the
  full reasoning (real object storage is a Phase 2/3 concern once real
  customer upload volume exists, not something to build speculatively now).

## Stuck Detector gap on the singular-pipeline branch (2026-09-12)

Surfaced while stripping management/dual-pipeline references out of agent
prompts on `t7-multi-service-singular-pipeline-v2` — checking whether
`stuck-detector.md`'s self-invoked design is still coherent now that the
separate management-pipeline session it was built to run inside (see
"Management pipeline / main pipeline split," above) no longer exists on
this branch.

**Still works**: recurrence/oscillation/non-convergence scanning against
full history. The checkpoint cadence (every phase transition, every 5
completed steps) is mechanical, not a self-assessed "do I feel stuck" —
a session quietly looping (retrying the same fix, oscillating on a
symptom) still hits these checkpoints and still gets a fresh whole-history
reread, the same value the role always had.

**Doesn't work**: a genuinely dead or frozen session. That entry above
built the management/main-pipeline split specifically for "a second,
outside, periodic check catching a stall or a genuinely dead process the
main pipeline can no longer self-report" — an OS-process-liveness check
made by a real outside watcher, independent of whether the target can run
anything at all. Self-invocation structurally can't do this: if the
session hangs on a frozen tool call, it never reaches its next checkpoint,
so the checkpoint mechanism that's supposed to catch this never fires.
This is also the exact failure `BASE-AGENT.md`'s own "Avoiding
Unrecoverable Hangs" section calls "the main failure condition to actually
worry about... worse than any error you could hit and correctly handle."
`execute_command`'s own backstop timeout bounds one specific version of
this (a hung foreground command) to minutes instead of forever, but that's
a tool-level safety net, not stuck detection, and doesn't cover every way
a session could wedge.

**Not fixed, deliberately** — same cost-vs-coverage tradeoff that led to
reverting to this branch in the first place (the dual-pipeline/subagent-
dispatch cost comparison: multi-process dispatch turned out too costly for
what it bought). Two ways to close this gap without reintroducing
per-poll LLM cost, neither built:
- Accept it as a known limitation of the cheaper architecture.
- A watchdog with zero LLM turns — a plain shell script (e.g. inside
  `run-full-workflow.sh`) checking `.session-log.jsonl`'s mtime and the
  container's own process liveness, restoring "is this actually still
  alive" detection without a second Claude process polling for it.

Genuinely open which (if either) is worth building — revisit if a real
run actually hangs and this gap turns out to be what let it go unnoticed,
rather than designing preemptively against a failure that hasn't happened
on this branch yet.
