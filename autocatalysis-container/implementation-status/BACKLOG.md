# Backlog

Deferred decisions, open questions, and follow-up work surfaced across this
project's documentation and live testing — collected here so they don't get
lost in `CHANGELOG.md`'s session-by-session narrative. Add an item the
moment something gets deferred; delete it the moment it's actually resolved
(move a one-line note to `CHANGELOG.md` if worth keeping a record, don't
leave it stale here).

Moved into `implementation-status/` (2026-08-30) alongside `STATUS.md`,
`AGENT-STATUS.md`, and `CHANGELOG.md` — see `STATUS.md` for how the four
files relate.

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

- **`architecture-designer.md`'s trigger condition is too narrow — conflates
  "has a login boundary" with "has structural complexity."** Current
  wording: "the spec's acceptance criteria describe a login-gated admin
  section *and* at least one CRUD resource." Parcelline has 6 real,
  related tables and 21 endpoints with genuine structural decisions (route
  grouping, how Product/Variant/Order/Tracking/History/Reports relate to
  each other) but no login of any kind (static API-key auth, not a session
  boundary) — so this trigger structurally can't fire for it even though
  there's real architecture to plan, and Workflow Planner's own reasoning
  for excluding it this run leaned on exactly that gap ("the route surface
  is already fully and exactly specified by data_contracts.endpoints, so
  there's no ambiguous public/admin boundary decision left for it to
  make" — true for this particular spec, but that's a fact about
  Parcelline's data_contracts doing the job unusually well, not a general
  reason the trigger's *shape* is right). Needs a trigger that asks about
  structural complexity directly (resource count, relationship depth,
  route surface) instead of using "login-gated admin section" as a proxy
  for it. Not designed yet — what the actual replacement condition should
  be is open.
- **`integration-developer.md`'s trigger is too narrow in the same
  direction — only recognizes outbound integration, not inbound.** Current
  scope: this app calling OUT to a named third-party service (Mailchimp,
  an analytics embed). Parcelline's own `data_contracts` block is a
  precise, explicit contract for INBOUND consumption by systems this
  project doesn't control — squarely integration-shaped work, just the
  opposite direction, and it's exactly the kind of thing this agent's
  framing should have something to say about. Right now nothing owns
  "does the built API actually match the documented contract" as its own
  dedicated job — Backend Developer builds it, Requirements Tracer checks
  it after the fact as one part of a broader trace, but no agent's actual
  purpose is contract fidelity. Not designed yet — whether this means
  widening Integration Developer's Role to cover both directions, or
  something else entirely, is open.
- **Project Manager's own inter-step coordination work is silent until it's
  already done, which reads as a stall to a live-watcher.** Observed
  directly: after data-model-designer's `agent_complete`, nothing appeared
  in `.session-log.jsonl` for ~2 minutes while Project Manager noticed and
  fixed a real problem (data-model-designer's commit had accidentally swept
  in `node_modules`, no `.gitignore` existed yet) — the fix *did* get
  logged (`agent_slug: project-manager, event_type: correction`), but only
  once it was already finished, not when PM started investigating. The
  mechanism (an ad-hoc `eventLogged` call under a custom `event_type`) works
  fine; the gap is *timing*, not capability. User's own framing: full
  `agentStarted`/`agentCompleted` brackets around Project Manager's own work
  would likely pollute the timeline, since `project-manager.md`'s own Role
  section already states it's "not a discrete step... active for the entire
  session," not something with a clean start/end the way a real agent step
  has. Leaning toward "log more/earlier" rather than new start/finish
  semantics — e.g. an `eventLogged` the moment PM notices something worth
  fixing, not just once the fix is done — but not designed yet.
- **The one-giant-commit pattern (already found and fixed in
  backend-developer.md/frontend-developer.md, see CHANGELOG's "commit-on-
  development not commit-on-verification" entry) is still present in other
  agents that loop-write multiple files.** Observed live: test-writer wrote
  its whole batch of API test files for Parcelline's 21 endpoints, then
  made exactly one trailing commit — the same shape the backend/frontend-
  developer fix specifically targeted, just never applied here. **Confirmed
  by inspection** (2026-09-02, mid-run): `test-writer.md` (Step 3 loops "one
  spec file per page/flow or endpoint/resource," Step 4 is a single
  `git_commit("test-writer", ...)` for everything) and `image-curator.md`
  (Step 4/5-ish loops "for each image need," Step 6 is a single trailing
  `git_commit("image-curator", ...)`) both still show the literal
  batch-then-commit shape backend/frontend-developer.md were rewritten away
  from — those two now describe committing per-item in prose ("commit it,"
  interleaved with each resource's own build/verify) instead of a single
  `git_commit(...)` call sitting alone in a trailing "Commit and report"
  step. **Full audit needed, not just these two** — every agent whose
  Process loops over multiple items and writes a file per item is a
  candidate: `visual-designer.md` (2 fixed files, lower risk but same
  shape), `ux-designer.md`, `architecture-designer.md`,
  `data-model-designer.md`, `integration-developer.md` (all currently
  produce few/single files per real run so far, hence lower observed risk,
  but not yet actually checked against this standard). Fix pattern is
  already known — match test-writer.md/image-curator.md to
  backend-developer.md/frontend-developer.md's current shape (commit each
  item immediately after it's written, described in prose per BASE-AGENT.md's
  Universal Work Cycle, not batched into one trailing commit step).
- **`progressUpdated` is effectively unused by build/validation agents —
  confirmed against this project's ENTIRE history, not just this one run.**
  Audited all 30 archived runs with a session log (`../autocatalysis-runs/`,
  2026-09-02): 109 `progressUpdated` calls total across all of history, but
  79 of those pre-date the 2026-08-24 fix that made `agent_slug` a required
  param (unattributable by agent — can't tell who called them). Since that
  fix, across **9 full runs before today** (marlowe-finch, salt-and-ember,
  basecairn, grainline, patchbay-collective, dice-and-ledger, switchback,
  terracotta-circle, plus one human-driven diagnostic session), every
  single call is from `project-manager` (1-5 per run) **except exactly 2**
  — both from `backend-developer`, one of which was in that diagnostic
  session (a human directly interrogating a resumed session, not a normal
  autonomous run). That leaves parcelline's 1 call (this session,
  "Scaffolding Next.js API-only app...") as **the only organic
  non-project-manager `progressUpdated` call in this project's entire
  history.** Zero, ever, from test-writer, visual-designer, frontend-
  developer, e2e-testing, functional-testing, performance-testing,
  security-audit, requirements-tracer, deployment-executor, or
  deployment-validator, across every T1-T6 tier — despite `BASE-AGENT.md`
  (line ~51) explicitly saying to call it "frequently." This isn't
  "agents sometimes forget" — the instruction has had essentially zero
  traction across the entire agent population, every run, for weeks. That
  points toward the instruction itself being wrong/unrealistic (it lives
  only in `BASE-AGENT.md`'s shared tool-reference bullet, never tied to any
  individual agent's own concrete Process steps) rather than a simple
  compliance gap fixable by nagging agents harder. Practical cost of the
  gap: a live-watcher genuinely cannot tell what's happening inside any
  multi-minute step (e.g. backend-developer's 66-minute execution on this
  run) beyond "still running" until the next `git_commit`/`agent_complete`
  lands. Separately, the same `event_type: progress` still covers two
  different meanings with nothing distinguishing them in the log (Project
  Manager's phase-transition progress vs. an individual agent's own
  narration) — `watch-run.sh`'s formatter shows both identically. Leaning
  toward: don't just re-word "call frequently" again — either wire a
  concrete `progressUpdated` call into specific Process steps of the
  agents most likely to run long (backend-developer, data-model-designer),
  or accept that build agents communicate progress via `git_commit`
  cadence instead and stop asking for something nothing ever does.
- **`pid-file-backgrounding` skill exists but isn't wired to
  `backend-developer.md` — real gap, not just a repeated fluke.** Two
  "gotcha" events fired 10 minutes apart (08:11 and 08:21 UTC): (1)
  `pkill -f "next start"` doesn't kill a running Next.js server (renames to
  `next-server` once actually running) — a stale server on port 3100 kept
  serving an old build, masking a newly-added route as 404 even after a
  fresh build; (2) `pkill -f "next-server"` matches its OWN invoking
  shell's command line (which contains the literal string as its
  argument), killing the shell before it can print anything — a classic
  self-referential `pkill -f` trap, worked around live with
  `pkill -f "[n]ext-server"`. Checked: gotcha #1 is **already fully
  documented** in `container/skills/pid-file-backgrounding.md` (its
  `orphan_process_name` parameter literally names the next-start-to-
  next-server rename) — but `backend-developer.md`'s "Skills Used" section
  only lists `nextauth-credentials-setup`, never `pid-file-backgrounding`.
  The one agent most likely to need this (starting/restarting a Next.js
  server, especially on a backend-only spec with no frontend-developer
  around) has no reason to ever read it, and re-derived the same
  already-known gotcha from scratch, live. Gotcha #2 isn't documented
  anywhere yet, including inside the skill itself — its own "Cleaning up
  an unknown orphan" procedure's `pkill -f "<orphan_process_name>"`
  example would hit the exact same self-referential trap if followed
  literally. Two-part fix, not yet applied: (a) add
  `pid-file-backgrounding` to `backend-developer.md`'s Skills Used, (b) add
  the bracket-escape trick to the skill's own orphan-cleanup procedure.
- **Commit attribution: a fix landed under the wrong agent's slug — worth a
  policy decision, not just a one-off note.** Commit `f40b831`'s message
  reads `"test-writer: fix noAuthHeaders() helper silently inheriting the
  config's default X-Api-Key via Playwright's header merge"` but is logged
  with `agent_slug: backend-developer` (~08:48 UTC) — Backend Developer
  found and fixed a bug in a test *fixture* test-writer had written, while
  verifying its own auth work. The underlying bug is real and worth caring
  about regardless of attribution: a shared Playwright request-context
  config's default `X-Api-Key` header was apparently being inherited even
  by a `noAuthHeaders()` helper meant to send NO auth header — which would
  have made the 401-rejection tests for missing/invalid API key silently
  pass without actually testing anything, until Backend Developer caught
  it. Open question: is "whoever notices during verification fixes it and
  logs under their own slug" the intended, correct behavior (matches
  BASE-AGENT.md's general error-handling framework — fix what you find),
  or should this have routed back to test-writer instead so the fix is
  attributed to whoever owns that file? No verdict formed yet.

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
  of the sleep duration? (Recurred again on grainline's T5 run, 2026-08-28,
  two separate times — manual `--resume` via a one-off script both times.
  Still not root-caused.)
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
  ceiling the whole time, not a real account-wide limit. See the new item
  just below.
- **GitOps-native deployment pipeline — could replace the manual curl-based
  Neon branch provisioning and Vercel CLI linking entirely.** Raised
  2026-09-02, prompted by hitting the Neon 10-branch cap above and
  realizing it was self-imposed. Three off-the-shelf pieces, not something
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

## From original planning docs (plans/step-1, plans/step-2)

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
  - `prisma-schema-setup` (from `data-model-designer.md` Step 3, including
    the real `prisma@^6` vs. unversioned-resolves-to-v7 gotcha)
  - `nextauth-credentials-setup` (from `backend-developer.md` Step 3,
    including the `NEXTAUTH_SECRET`/production-URL-derivation gotchas —
    notably still couples to Vercel internally for the URL-derivation
    step, flagged explicitly in the skill file rather than pretending it's
    platform-neutral)
  - `pexels-image-sourcing` (from `image-curator.md` Step 4). **Unsplash
    support removed entirely, not just left un-extracted (2026-08-31,
    explicit user call)** — `UNSPLASH_TOKEN` dropped from `.env.example`
    and `environment-validator.md`'s presence check, and
    `image-curator.md`'s Step 3-4 branch between the two providers is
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
- **Post-launch monitoring/observability has no owner.** `plans/step-1/container-spec.md`'s
  "What's NOT Included" names "monitoring/observability agents" and nothing
  since has picked this up — every agent built so far is about the *build*
  pipeline (design → dev → validate → deploy), nothing about watching a
  site after it's live. Distinct from `Deployment Validator`'s one-time
  post-deploy check.
- **`plans/step-1/workflow-spec.md`'s "Future Workflows" section is stale,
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
    `database-spec.md`, "Workflow Markdown Generation." Workflow Planner's
    `agentCompleted`-based plan recording (built 2026-08-28, generalized
    2026-08-30) already answers this in practice for the *plan itself*
    (the dynamic-MCP-tool option) — the roster document (`WORKFLOW.md`)
    that plan is composed *from* is still a static file, so this item isn't
    fully closed.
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
