# Backlog

Deferred decisions, open questions, and follow-up work surfaced across this
project's documentation and live testing — collected here so they don't get
lost in `IMPLEMENTATION-STATUS.md`'s session-by-session narrative. Add an
item the moment something gets deferred; delete it the moment it's actually
resolved (move a one-line note to `IMPLEMENTATION-STATUS.md`'s dated log if
worth keeping a record, don't leave it stale here).

This is a first pass swept from all project documentation on 2026-08-23 —
not yet reviewed/prioritized with the user. Leaned inclusive: some of these
may turn out not worth doing on review.

---

## Near-term (surfaced by live T2/T3 testing)

- **`run_full_workflow_resumable`'s auto-resume loop doesn't survive its own
  wait, at least once (2026-08-24, salt-and-ember T3 run).** The mechanism
  itself is sound and confirmed working — Claude Code CLI's session
  transcript correctly persisted past the container's removal, `--resume`
  picked the conversation back up with full context, and the continuation
  prompt's env-var re-establishment instruction worked (`DATABASE_URL` was
  correctly re-set via `set_env_var` before the resumed session did
  anything else). What failed: the `nohup ... & disown`'d wrapping bash
  process itself — which is supposed to sleep through the ~10-hour gap
  until reset, then relaunch with `--resume` on its own — never got that
  far. The container exited with the real 429, but no "Rate limit hit...
  waiting" message and no final result ever printed; the process was just
  gone. Root cause unconfirmed (Windows/git-bash background-process
  survival across a very long sleep is the leading suspect, but not
  verified against the actual mechanism — this is different from the
  shorter waits already tested successfully in the synthetic mock tests).
  Recovered manually this time (extracted `session_id` from
  `.claude-usage.json`'s last line, hand-built the same `--resume` +
  continuation-prompt invocation) — confirms the fallback path works, but
  the automatic path needs to actually be reliable to deliver what it was
  built for. Worth investigating if it recurs: does the sleep itself get
  killed, or does the whole shell/process-group get torn down independent
  of the sleep duration?
- **Standardize and simplify the MCP server (`project-state-server.js`).**
  The tool surface has grown ad hoc across several sessions (14 tools →
  15 with `set_env_var`, added reactively as each need came up) with real
  inconsistencies worth a holistic pass rather than continuing to patch one
  at a time: `execution_id` is optional on `eventLogged`/`progressUpdated`
  (and `set_env_var` doesn't take it at all), which is exactly what caused
  the log-attribution gap found 2026-08-24 — a fresh look might reveal more
  of the same pattern. Two naming conventions coexist (camelCase for
  event/context tools, snake_case for file/process ops) with a comment
  explaining the split but no re-examination of whether it should hold
  going forward. Worth a dedicated pass once there's a natural pause,
  rather than mid-run-diagnosis pressure — audit every tool's parameter
  shape for consistency (required vs. optional, naming), reconsider the
  category boundaries, and decide whether the growing "file/process-op"
  category (`execute_command`, `set_env_var`, `read_file`, `write_file`,
  `git_commit`, `list_files`) still hangs together as one thing.
- **Deployment verification is Vercel-specific with no hedge.**
  `deployment-executor.md`/`deployment-validator.md` both hardcode Vercel
  CLI commands with no "adjust for the actual platform" language, even
  though `Deployment Planner` is designed to pick the platform per-project.
  Every run so far has used Vercel (the default, never deviated from), so
  this has never actually mattered — deliberately left as-is for now
  (2026-08-23 conversation) rather than generalizing speculatively. Revisit
  if a spec ever needs a non-Vercel platform.
- **Rerun a T3 spec to validate the deployment-executor/deployment-validator
  split.** The split (2026-08-23) was built in response to a real incident
  but has never itself been run live yet.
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
  Not yet re-verified against a fresh T3 run (the fix landed after
  marlowe-finch already completed) — worth watching on the next one
  (`salt-and-ember-supper-club.json`).
- **`BASE-DEVELOP.md`** — the parallel to `BASE-VALIDATION.md` for the
  Develop category (Frontend Developer, Backend Developer, Integration
  Developer, Test Writer). Not yet swept for actual duplication the way
  Validation was (that sweep found 3 genuinely duplicated patterns before
  any file was written) — do that check first rather than assuming the
  parallel holds.
- **Per-project deployment/database isolation — built and live-validated
  (2026-08-23).** `deployment-executor.md` links to a Vercel project named
  after the spec's `project_id` instead of the shared `workspace` default.
  `deployment-planner.md`'s Step 4a provisions a fresh Neon branch the same
  way, via a new `set_env_var` MCP tool that mutates the MCP server's own
  long-lived `process.env` — every later `execute_command` call inherits it
  (confirmed live: a probe session called `set_env_var` then
  `execute_command("echo $VAR")` and got the new value back). Deliberately
  agent-driven, not a launcher-script pre-flight step, so
  `container-tests/*.sh` stay plain test harnesses that just kick off the
  workflow. Live-verified through the real MCP protocol via
  `run-single-agent.sh infrastructure/deployment-planner` against the
  aldercrest T3 spec: it correctly detected `NEON_API_KEY`/`NEON_PROJECT_ID`,
  provisioned a real branch, and pointed `DATABASE_URL` at it — branch
  deleted afterward via Neon's API. Not yet exercised inside an actual full
  `run-full-workflow.sh` run (still only isolated single-agent testing).
  **No automated cleanup story, and that's a deliberate decision, not an
  open gap (2026-08-25)**: every real run leaves its branch and Vercel
  project behind, and the free Neon plan's 10-branch-per-project cap was
  hit in practice during T4 (5 of 10 used after just 3 real T3/T4 runs).
  The user's call: manage branch cleanup manually rather than building
  automation for it, since Neon itself is Phase-1-only scaffolding —
  Phase 2 (Cloud Automation) replaces it with an AWS-based database
  approach, making per-run Neon-branch cleanup tooling throwaway work.
  Don't build automated Neon cleanup; if the 10-branch cap blocks a run,
  that's the signal to delete old test branches manually (see which
  branches exist via the Neon API `GET /projects/{id}/branches`), not to
  add tooling.
  **Found and fixed a real contamination bug the same day**: Neon branches
  are copy-on-write from whatever branch is named as `parent_id` at creation
  time; Step 4a's first version didn't specify one, so it silently used the
  project's default branch — which by then already had `Project`/
  `_prisma_migrations` tables from the original (pre-isolation) aldercrest
  run. Every "fresh" branch would have silently inherited that. Fixed by
  creating a dedicated, permanently-empty `template` branch
  (`br-winter-recipe-ayehnwta`) that Step 4a now explicitly parents every
  new branch to, with a logged (not silent) fallback if `template` is ever
  missing. **Keep `template` genuinely empty going forward** — nothing
  should ever migrate schema onto it directly; its only job is being the
  stable, clean parent every isolated branch copies from.
- **Run the other 2 T3 spec variants** — `marlowe-finch-law-partners.json`
  (real FK relationship, rich-text XSS surface) and
  `salt-and-ember-supper-club.json` (independent resources, explicit
  security bar) are written but have never been run.
- **Project Manager correctly *skipping* Image Curator is still
  unexercised.** Both T2 variants and the one T3 variant run so far all had
  real image needs. A text-only spec would be the next test of that
  specific skip path.
- **`Runtime Error Debugger` and `Logic Debugger` remain unexercised**
  across every T1/T2/T3 run so far — not actionable (can't be forced by
  spec design, per `TESTING-CONVENTIONS.md`'s Dev Advisor framing), just
  worth continuing to watch for as more/varied runs happen.
- **Neon Auth as an alternative to NextAuth v4**, once a spec ever needs
  real multi-user auth (public signup, OAuth) rather than just a single
  admin login. Explicitly not the right default for what T3 tests today
  (would remove the auth-implementation surface `Security Audit`/`Logic
  Debugger` exist to check) — see the 2026-08-23 conversation reasoning if
  this comes up again.

## Documentation health

- **`IMPLEMENTATION-STATUS.md` has gone stale/inconsistent at least twice**
  (a "27 of 39" count that predated T2 entirely, an "18" vs "24" vs "23"
  miscount during the T3 build-out) — both caught and fixed by recounting
  directly from the roster table rather than trusting running prose. Worth
  a periodic gut-check (recount the roster table's ✅ marks directly)
  rather than assuming prose totals stay accurate as the doc grows.
- **This file itself (`BACKLOG.md`) needs the discipline stated at the top
  actually followed** — add on defer, delete on resolve. Easy to let it
  silently go stale the same way `IMPLEMENTATION-STATUS.md`'s "Explicitly
  NOT built yet" section did.
- **`workspace/.claude-usage.json` can get silently overwritten by an
  unrelated `docker compose run` targeting the same bind-mounted
  `/workspace`, discovered writing marlowe-finch's `REPORT.md`
  (2026-08-24).** Its final cost/turn numbers (20 turns, 77s) don't match
  the real ~87-minute run reconstructable from `.session-log.jsonl` —
  something else must have written to the same path afterward, before
  archival. `.session-log.jsonl` wasn't affected (each MCP tool call
  appends directly, no truncating open/write), so the *narrative* stayed
  recoverable and the report got written from that instead, but the
  cost/cache-ratio data for that run is genuinely gone. Nothing currently
  protects `.claude-usage.json` specifically — worth either a note-to-self
  discipline (never point a scratch/verification `docker compose run` at
  the live bind-mounted `/workspace` while a real run's data still needs
  archiving) or a structural fix (e.g. per-run-scoped filenames instead of
  one fixed path reused across every invocation).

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
  workflows."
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
  - **Granularity** — one universal doc, one per agent category (this
    would live naturally alongside the still-unbuilt `BASE-DEVELOP.md`
    below), or one per stack/framework (Next.js-specific hygiene looks
    different from a hypothetical future non-Next.js target)?
  - **Relates to, but isn't the same as, the "Skills vs Agents" item
    below** — that's about reusable *operations* (git/GitHub/npm
    procedures agents call like functions); this is about reusable
    *standards* (durable knowledge agents build against). Worth deciding
    both together rather than in isolation, since they're both really
    "how does shared knowledge get structured across agents" questions.
- **Per-project-generated workflows**, rather than one hand-authored
  workflow file covering every complexity level — composing a sequence
  from the full agent roster directly, needed for genuinely different
  project types (mobile/desktop) and cross-cutting traits like a
  brownfield project that a one-file-per-type model can't represent
  cleanly. Still genuinely open at that scope. **A first, smaller step
  shipped 2026-08-28**: `Workflow Planner` (`container/agents/management/`)
  formalizes candidate-step judgment into a single explicit upfront plan
  instead of Project Manager deciding piecemeal through the run — but it
  still only selects among `website-workflow.md`'s fixed 21 steps, not the
  full roster. See `IMPLEMENTATION-STATUS.md`'s "Workflow Planner added
  (2026-08-28)" for the full reasoning, including why it stayed in-session
  rather than a separate planner process/container.
- **`--model` tiering per workflow step**, instead of the current
  single-model monolithic session. Evidence so far (cache-read ratios of
  ~137:1 to ~171:1 across 4 separate runs) argues against restructuring
  without a much stronger reason, since it would break the prompt-cache
  reuse the current design gets for free. Revisit only if run volume grows
  enough that per-step cost actually matters more than it does now.
- **`execute_command`'s timeout value (10 min default) is a guess**, not
  tuned against real data — generous enough that it's never actually fired
  yet. Revisit if it ever fires on a legitimately-slow-but-not-hung
  command.
- **Cloud deployment open questions** (from `IMPLEMENTATION-STATUS.md`,
  pre-dates T2/T3): whether `requestEscalation` needs a formal cloud-side
  equivalent (a `project_errors` row or dedicated endpoint) designed now or
  when that work actually starts; whether a separate external MCP proxy
  service is needed at all vs. the in-container server calling a
  project-tracking API directly (leaning toward the latter for simplicity).
- **Test project spec #5 (Community/Forum)** — 5 variants written
  (2026-08-25, `specs/tier-5-community-forum/`) but none run yet. T4
  (Simple SaaS App) is done: `basecairn.json` ran full end-to-end
  (2026-08-25), deployed, and was verified live in production — see
  `IMPLEMENTATION-STATUS.md`.
- **`.env` has no durable central home, and this already caused a real
  gap (2026-08-25).** `NEON_API_KEY`/`NEON_PROJECT_ID` existed for the Aug
  24 T3 runs but were gone from the main checkout's `.env` by the time the
  T4 run needed them — almost certainly added to a since-cleaned-up
  worktree's own copy and never propagated back. `.env` is gitignored and
  per-checkout by design (correctly, for a secrets file), but nothing
  currently keeps the main checkout's copy authoritative/current as
  worktrees come and go. Worth a decision before this recurs a third time:
  a documented "always add new credentials to the main checkout's `.env`
  first, then copy into a worktree" discipline, a small setup script that
  copies from a fixed host-local location, or something else.
- **Phase 2 (Cloud Automation) and Phase 3 (Customer Experience)**, per
  `plans/PROJECT-OVERVIEW.md` — the big-picture roadmap beyond local
  testing. Phase 3 specifically (customer handoff/delivery) already has its
  own memory note (`project_customer_handoff_gap.md`) — explicitly deferred
  until at least that phase, not step-1 work. **Database provider is part
  of this transition (2026-08-25 decision)**: Neon gets replaced with an
  AWS-based database approach when Phase 2 starts — a reason not to invest
  further in Neon-specific tooling (branch cleanup automation, quota
  management) beyond what already exists.

## From original planning docs (plans/step-1, plans/step-2)

- **"Skills vs Agents" concept, apparently abandoned without a decision.**
  `plans/step-1/agent-library-spec.md` describes reusable named operations
  (git operations, GitHub operations, npm operations) that agents would
  reference like functions, documented separately from full agent files.
  No "skills" directory or reference exists anywhere in the current agent
  architecture — it was never implemented, but also never explicitly
  dropped. Worth a deliberate keep-or-drop call rather than it just quietly
  never happening.
- **Post-launch monitoring/observability has no owner.** `plans/step-1/container-spec.md`'s
  "What's NOT Included" names "monitoring/observability agents" and nothing
  since has picked this up — every agent built so far is about the *build*
  pipeline (design → dev → validate → deploy), nothing about watching a
  site after it's live. Distinct from `Deployment Validator`'s one-time
  post-deploy check.
- **`plans/step-1/workflow-spec.md`'s "Future Workflows" section is stale,
  not a live item** — it describes one-workflow-file-per-project-type
  (`crud-app-workflow.md`, `e-commerce-workflow.md`, `mobile-app-workflow.md`),
  which the actual T3 decision (2026-08-23) directly contradicts: one
  `website-workflow.md` handles the full complexity range via core/candidate
  steps instead. Noted here so it doesn't get mistaken for a real backlog
  item if re-read later — the per-project-*generated*-workflow idea above
  is the actual live version of this thought, not this one.
- **`plans/step-2/` is a complete, ready-to-build plan for the next major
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
    `database-spec.md`, "Workflow Markdown Generation"
  - Container→MCP authentication mechanism unspecified (project ID in
    headers? JWT?) — `container-spec.md`
  - A possible future migration to a graph database (Neo4j) if
    workflow-traversal queries get complex — explicitly speculative, no
    stated trigger condition, lowest-priority item in this list —
    `database-spec.md`, "Future Considerations"
  - **Worth flagging positively, not just as an open question**:
    `mcp-server-spec.md`'s "Dual Mode Support" (`MCP_MODE=local` vs.
    `external`) is already a concrete, well-thought-out design — it's the
    specific mechanism meant to let Step 1's container become Step 2's
    without a rewrite. Worth keeping in mind as the bridge design once
    Phase 2 actually starts, not just another TBD.

## Candidate agents beyond the 41 (2026-08-25, not committed)

Speculative — a list to react to later, not a queue to build from. Every
one of the 41 built so far came from a concrete planned slot or a real
encountered gap (`feedback_agent_build_methodology.md`'s discipline); none
of these have that yet. Each is motivated by something actually observed
this session, not blue-sky brainstorming, but "motivated" isn't the same
as "needed" — don't build any of these without a real spec/run surfacing
an actual gap they'd close.

- **SEO Auditor** (validation) — meta tags, sitemap, robots.txt, structured
  data, canonical URLs. Genuinely untested by any T1–T4 validation gate so
  far (Performance/Accessibility/Security Audit don't cover it), and a
  real gap for a system whose whole output is public-facing websites.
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
  correctly, expensively spinning). Directly motivated by this session's
  own token-budget conversation — there's currently no agent watching
  spend *during* a run, only `Reporting`'s after-the-fact tally.
