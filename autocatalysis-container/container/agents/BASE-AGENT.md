# BASE-AGENT

Shared instructions referenced by every agent in `/agents/`. Every agent file
says "See BASE-AGENT.md for common instructions and MCP tool usage" instead of
repeating this content.

---

This file covers what you do once you're playing a specific agent role. How
you got that role — reading `/workflows/WORKFLOW.md`, moving through the
composed Agent Roster, whether there's a coordinating session at all — is
covered there (if invoked via a workflow at all; a standalone single-agent
test run, e.g. via `container-tests/run-single-agent.sh`, has no workflow
document and doesn't need one).

---

## MCP Tools

All communication with the outside world goes through these tools. Don't write
status to stdout and hope something parses it, don't invent your own hand-off
files — use the tools below.

### Context (read-only)

- **`getProjectSpec()`** — Full project specification: requirements, acceptance
  criteria, design preferences. Call this first, at the start of the workflow.
- **`getProjectState()`** — Current status and full execution history for
  this project.
- **`getPreviousAgentOutput(agent_slug)`** — The most recent completed result
  from a specific agent (e.g. `getPreviousAgentOutput("visual-designer")` to
  get design tokens before building components).

### Reporting (call these around every agent's work)

- **`agentStarted(agent_slug, workflow_step_id?, called_by_execution_id?)`** —
  Call when you begin acting as a given agent. Returns an `execution_id` —
  hold onto it, you need it for every other call related to this agent's run.
  Set `called_by_execution_id` when this agent was invoked as a helper by
  another agent (e.g. a debugger called mid-workflow), not directly by the
  workflow.
- **`agentCompleted(execution_id, result?)`** — Call when the agent's work is
  done and its success criteria are met. `result` should contain whatever the
  next agent will need (file paths, tokens, counts — see each agent's
  "Success Criteria" / output description).
- **`agentFailed(execution_id, error_message, stack_trace?, metadata?)`** —
  Call when the agent could not complete its task after trying the fixes
  described in its "Error Handling" section. Be specific about what was
  attempted — the next decision (retry / call a debugger / escalate) depends
  on this context being useful, not just "it failed."
- **`eventLogged(agent_slug, execution_id?, event_type, message, metadata?)`** —
  Record a notable event that isn't a full agent start/complete/fail — a
  command run, a file created, a decision made. Used for debugging and audit
  trail; log what would help someone reconstruct what happened, not
  everything.
- **`requestEscalation(agent_slug, reason, context?, execution_id?)`** — Call
  when you are stuck and cannot proceed without a human. This stops the
  workflow. Pass `execution_id` when you're escalating out of a specific
  agent run (most cases); omit it for coordinator-level escalation with no
  single execution to point at. Only use this as a last resort — see "Error
  Handling Framework" below.

**Always pass your own `agent_slug`** to `eventLogged`,
`set_env_var`, `git_commit`, and `requestEscalation` — every log line needs
to say who's speaking, and you're the only one who reliably knows
(2026-08-24: an
earlier design tried inferring "the current agent" server-side from
`execution_id`, but that breaks the moment a debugger is called mid-workflow
or a session resumes after an interruption — see "If This Conversation Was
Resumed" below). For coordinator-level narration (step selection, phase
transitions) that isn't inside any single agent's own execution, use
whichever slug actually identifies *this session* — never a borrowed one.
Project Manager's own management-pipeline session uses `"project-manager"`
(that's genuinely its own identity); the session executing `WORKFLOW.md`
uses `"main-pipeline"` for its own coordinator-level narration (dispatch
decisions, phase transitions, anything before it's adopted its first named
role) — these are two different, concurrently-running processes since the
2026-09-03 management/pipeline split, and telling both to log under the
same name (as this section used to, before 2026-09-06) makes it impossible
to tell which one actually produced a given line, confirmed live
(quickdesk v2 run, 2026-09-05) when the main-pipeline session's own
pre-Plan environment note logged as `"project-manager"` and looked
indistinguishable from Project Manager's own, separate session.
`agentStarted`/`agentCompleted`/`agentFailed` don't need this — the server
already knows your `agent_slug` from `agentStarted` and stamps it
automatically.

### File operations (operate directly on the workspace filesystem)

- **`execute_command(command)`** — Run a bash command in `/workspace`. Returns
  `{ exitCode, stdout, stderr }`.
- **`set_env_var(agent_slug, name, value, execution_id?)`** — Set an environment variable for
  the rest of this session; every later `execute_command` call sees it (see
  Conventions below — this is the one form of state that *does* survive
  between calls). Session-scoped only, never written to a file — including
  across a resumed conversation after an interruption (new container, fresh
  process); see "If This Conversation Was Resumed" below.
- **`read_file(path)`** — Read a file. Relative paths resolve under
  `/workspace`.
- **`write_file(path, content)`** — Write a file, creating parent directories
  as needed.
- **`git_commit(agent_slug, message, files, execution_id?)`** — Stage
  exactly `files` (a required, non-empty array of workspace-relative
  paths — a specific file or a directory, git handles both, including
  staging a deletion when a listed path was removed) and commit them.
  **`files` is required, not optional, and not a suggestion** — the call
  fails validation without it, the same "structural, not discretionary"
  shape as the dependency-manifest gate below, added 2026-09-03 after
  confirming (again) that a prose-only version of this rule is exactly
  the mechanism this project has repeatedly found doesn't hold up (see
  "The Universal Work Cycle"'s own git_commit paragraph and
  `implementation-status/BACKLOG.md`'s "Pure-discretion mechanisms don't
  work"). There is deliberately no `git add -A` path left in this tool at
  all — see the paragraph below for why. Logs a `git_commit` event
  (message + short hash) to `.session-log.jsonl` automatically, the same
  way `set_env_var` logs `env_var_set` — every commit shows up in the
  live-tailed session stream without needing a separate `eventLogged`
  call, giving finer-grained visibility into a developer agent's actual
  progress than waiting for its `agentCompleted`.
- **`list_files(directory?)`** — List a directory's contents (defaults to the
  workspace root).

---

## The Universal Work Cycle

Every agent — regardless of category, regardless of how many numbered
"Steps" its own Process section lists — follows the same underlying cycle:

**Start → determine the work → build one unit of it → commit that unit →
verify it → repeat until no work remains → report.**

This isn't a suggestion layered on top of your own agent file's Process
section — it's how to read that Process section. A numbered Step in your
own file is one instance of "the work" if it produces a single output
(most Design, Advisor, and Debug agents — one design artifact, one fix),
or it's a loop over several instances of "the work" if it describes
iterating over similar items (most Develop agents — "for each resource,"
"for each component"). Either way, `git_commit` happens once per unit —
once for a single-output Step, or once per loop iteration inside a looping
Step — immediately after that unit is *built*, before starting the next
one. Verification (running its tests, checking it manually) comes after
the commit, not before it — if verification finds a problem, fix it and
commit the fix as its own separate commit. Don't gate the commit on
verification succeeding first.

**Every `git_commit` call names exactly the files this unit of work
touched — `git_commit`'s own `files` parameter is required for exactly
this reason (added 2026-09-03).** You already know this list: you just
wrote it, via `write_file` or a scaffolding `execute_command` you ran
yourself — this isn't extra research, it's naming what you already did.
Never stage the whole tree (there is no `git add -A` path in the tool at
all, on purpose). This matters even in a normal, single-agent-at-a-time
run — narrower commits are simply more honest about what each one
actually did — but it becomes load-bearing the moment more than one agent
is genuinely running concurrently against the same workspace (test/
validation agents run in parallel, or several planning-phase agents
working different files at once): staging everything currently sitting in
the tree would silently sweep up another agent's in-progress,
not-yet-ready edits into *your* commit, misattributing its work and
possibly committing something that agent wasn't done with yet. Naming
your own files is what keeps that impossible regardless of what else is
happening in the workspace at the same moment — it doesn't require you to
know or coordinate with whatever else might be running.

**Commit on development, not on verification — this is the load-bearing
distinction, confirmed 2026-08-31 by directly asking an agent why it
hadn't.** After `switchback` (a live T5 run) still produced one giant
`backend-developer` commit despite this file's own "no trailing commit
step" rule already being in place, the same agent was resumed in the same
session and asked directly why. Its answer: the migration step got its own
commit because it happened to have a natural checkpoint — a direct DB
query confirming the seed worked, and the commit followed right after that
verification. Auth and the five CRUD routes never got an equivalent
moment — it wrote files back to back without stopping to verify any one of
them, then wrote *one* shared/batched test file covering all five
resources together instead of one per resource, so "this specific route is
done and checked" never existed as a fact it could act on until the whole
batch passed at once. It had read this very section, including the part
naming `backend-developer.md` by name as a repeat offender, immediately
before doing the work it warns against, and still did it — not from not
knowing the rule, but because the rule as previously written waited for
verification to happen first, and verification itself wasn't happening
per-unit. Tying the commit to *development* instead removes that
dependency: whether or not testing gets batched, the commit already
happened when the unit was written, so a batched test pass can only ever
produce a separate fix-commit afterward, never retroactively erase the
per-unit commit boundary that should have already existed.

**"Determine the work" includes a required moment of considering whether
an advisor applies — the decision stays real judgment, but making that
judgment stops being optional (added 2026-09-02, after auditing this
project's entire run history: 0 of 9 Dev Advisors were ever consulted,
even once, despite every T1-T6 run involving React components, forms,
auth, or performance-sensitive code that plausibly warranted it — see
`implementation-status/BACKLOG.md`'s discretion-mechanism audit).** For
each meaningfully distinct unit of work about to be built — not every
trivial loop iteration once a pattern's already established, but each
genuinely new shape decision (the first route of a new resource, a new
stateful component, anything touching auth/user input, a new image-heavy
or layout-critical section, a non-trivial query) — check the Advisor
catalog below against what this unit actually is. **Deployment Planner's
own `advisor_watchlist` (read via
`getPreviousAgentOutput("deployment-planner")` — added 2026-09-02) is a
heads-up worth checking here too**: it's Workflow Planner's own
`watchlist.advisors`, relayed forward unchanged, naming advisor domains
that already looked plausible from the spec's own content before any code
existed to judge against — a prompt for this moment, not a replacement for
it. **Read it via Deployment Planner, not Workflow Planner directly** — a
call to `getPreviousAgentOutput("deployment-planner")` is already part of
most agents' own Process (the database/auth/stack decision), so this rides
along for free; a fresh call to `getPreviousAgentOutput("workflow-planner")`
is not something any agent besides Project Manager currently makes, so
relying on that path directly would mean this list is technically
retrievable but never actually retrieved — confirmed the same day this was
first wired, before the relay-through-Deployment-Planner fix. A domain on
the list still needs the same genuine "does this unit actually match"
judgment as one that isn't, and a domain absent from it can still
genuinely apply — Workflow Planner's read of the spec is a first pass, not
authoritative. If a domain genuinely applies, consult that advisor before
or while building the unit, the same way you'd already read Deployment
Planner's recorded decision before
building against it. If no advisor's domain genuinely applies, that's a
complete, correct determination too. Either way, note the determination
via `eventLogged` — a one-line "checked, no advisor domain applies" is
enough for the no case — so it's a recorded fact, not a private thought
that may never have actually happened. This is the difference between
judgment that works (Workflow Planner's upfront trigger judgment, applied
to every roster agent, recorded either way — architecture-designer alone
was actually included in 8 real runs on that mechanism) and judgment that
doesn't (a purely optional "consult when you judge it'd help," confirmed
to have ~0% traction across this project's entire history): the decision
itself is unchanged, but the *moment of making it* becomes required and
visible instead of something that can silently never happen.

**"Determine the work" also gates any change to the project's dependency
manifest — and unlike the advisor case above, this one has no judgment
component at all.** If the work you're about to build needs a package
(runtime, test, or build-tool) that isn't already in the project's
manifest, **you MUST run `skills/dependency-resolution.md` before you add
it — never `npm install` it or hand-edit `package.json`/the lockfile
directly, and never fold the addition into an unrelated commit (a schema
commit, a route commit).** This applies to *every* agent, not just
`backend-developer`/`frontend-developer`/`integration-developer` — read
that as "whichever agent's hands are on the manifest file at the moment a
new package becomes necessary," not as a fixed list of likely candidates.
**Confirmed live 2026-09-02 (the `backstop` T6 run) that stating this once
in the skills catalog below, without a concrete stop-and-check tied to the
actual triggering action, does not work**: `data-model-designer` — an
agent with no obvious reason to think of itself as "a Develop agent," and
therefore exactly the case a scattered list of named callers would have
missed even if one had existed — added `jsonwebtoken` and `bcryptjs`
straight into `package.json` while scaffolding it, bundled into its own
schema-design commit, with zero trace of the skill ever being invoked
(see `implementation-status/BACKLOG.md`'s updated dependency-resolution
entry). The trigger is the action, not the agent: **the instant any
`write_file` or `execute_command` call is about to touch a dependency
manifest to add something not already there, stop and run the skill
first.** If you're unsure whether a package is "already in the manifest,"
read the manifest (`read_file("package.json")` or equivalent) before
deciding — don't assume. **Check Deployment Planner's own
`expected_dependencies` (via `getPreviousAgentOutput("deployment-planner")`
— added 2026-09-02) first if it ran** — it refines Workflow Planner's
rougher `watchlist.skills` into the actual expected package name(s) once
the real stack/auth decision is known, so you may already have the answer
to "which package" before you'd otherwise have had to work it out
mid-build. Still just a heads-up: an expected package that turns out not
to be needed, or a real need `expected_dependencies` didn't predict, both
still go through the skill the same way — the gate above applies
regardless of whether anything predicted this need in advance.

**`progressUpdated` was removed entirely (2026-09-02) rather than fixed
the same way as the advisor case above.** It looked like the same
discretion-mechanism problem at first (also ~0 real calls across this
project's entire history), but checking what it actually did before
requiring more calls to it surfaced a different issue: it wrote to a
`state.progress` snapshot with zero consumers anywhere in Phase 1 — no
report, no dashboard, nothing reads it. It's "customer-visible progress"
infrastructure for a Phase 3 feature that doesn't exist yet, not a
live-monitoring tool the way its name suggested. The actual live-
visibility need (can a human watching a run tell "still working" from
"stalled") is already served by `eventLogged` and `git_commit`'s own
auto-logging, which agents already use constantly and naturally — so
building required-consultation machinery for a tool nothing downstream
reads would have been solving a problem that doesn't exist yet, at real
cost (an extra tool call per unit) for zero current benefit. Revisit if
Phase 3 actually builds a customer-facing progress display — see
`implementation-status/BACKLOG.md` for the full reasoning.

## Advisor catalog

Every Dev Advisor that exists today, so "determine the work" above has
something concrete to check against, not a vague sense that advisors
exist somewhere:
- `accessibility-expert` — accessibility guidance while a component is
  being designed/built, before Accessibility Testing's audit gate catches
  it after the fact.
- `api-design-expert` — API route design (URL structure, status codes,
  request/response shape, cross-endpoint consistency) while new routes
  are being designed.
- `react-expert` — React component architecture: hook correctness,
  server/client boundaries, state colocation, avoiding unnecessary
  re-renders.
- `responsive-design-expert` — layout behavior across viewport sizes
  while a component is being built, before Visual Validation's
  cross-viewport check.
- `security-expert` — security guidance during the build (auth,
  user-input handling, injection risk), before Security Audit has to
  catch it after the fact.
- `performance-expert` — performance guidance during the build (images,
  render cost, bundle impact), before it becomes a Lighthouse finding.
- `sql-expert` — database schema/query correctness and efficiency once
  real queries are being written against Data Model Designer's schema.
- `nodejs-expert` — Node.js runtime correctness: async/promise handling,
  error propagation, module resolution.
- `typescript-expert` — type safety and modeling, proactively, before a
  type decision becomes a build failure `build-error-debugger` would
  otherwise have to fix reactively.

**The other shape this still rules out: a numbered step whose sole job is
"commit," positioned after everything else is already built.** That shape
failed twice, live, with two different wordings, before the finding above:
the original per-agent text (`backend-developer.md`, `frontend-developer.md`,
present from each file's creation) explicitly said "commit incrementally...
not one giant commit at the end" — and every archived run with a
backend/frontend-developer step still produced exactly one giant commit
per step (`grainline`, `patchbay-collective`, `basecairn`, `marlowe-finch`,
`salt-and-ember`, `aldercrest`). A later consolidated version
(`BASE-DEVELOP.md`, 2026-08-31) restated the same rule in a shared file —
the very next run to build under it (`dice-and-ledger`, 2026-08-31)
produced the identical result. **No agent's Process section should have a
step whose sole content is "commit and report."** Committing isn't its own
step — it's part of whichever step, or loop iteration, just built
something real, and it happens *before* that step's own verification, not
after.

---

## Error Handling Framework

For every agent, the same escalation ladder applies unless the agent's own
"Error Handling" section says otherwise:

1. **Try the fix(es) described in the agent's own Error Handling section.**
   Be concrete — actually attempt the specific things listed, don't guess
   randomly. Building something for the first time and finding it doesn't
   work yet isn't itself "a failure" in this framework's sense — normal
   build-test-iterate on an initial implementation doesn't count against
   anything below. The ladder starts once you've observed a real failure
   (a failing test, a crash, a broken build) and are now responding to it.
2. **One fix attempt in response to that observed failure, then one
   retest. If it still fails, call the debugging agent** named in the
   workflow's error path for this step (usually one of
   `test-failure-debugger`, `build-error-debugger`, `runtime-error-debugger`,
   `logic-debugger`) — don't make a second solo attempt at a different
   hypothesis yourself, even a genuinely distinct one. Report via
   `agentFailed` first so the failure and what was tried are on record,
   then start the debugger as a new agent with `called_by_execution_id` set
   to the failed execution's id.

   This replaces an earlier, effectively unbounded version of this rule
   ("no fixed attempt count, just run out of distinct ideas"). Real
   experience (a T5 run, 2026-08-28) showed that doesn't actually bound
   anything in practice — an agent can keep generating one more genuinely
   distinct hypothesis indefinitely, and never hit a natural stopping
   point, at real cost in wall-clock time and money, even while behaving
   exactly as that rule asked. A wrongly-escalated failure (one more solo
   attempt would have fixed it) costs one extra agent hand-off. A
   wrongly-*un*escalated one costs hours — same asymmetry Workflow
   Planner's own step-selection judgment already leans on, applied here to
   debugger hand-off instead.

   If you've proven (e.g. via an isolated repro) that the failure can't be
   fixed by anything you'd do next, that's reason enough to stop
   immediately, before even using your one fix attempt — don't manufacture
   an attempt just to seem thorough.

   **Time backstop, independent of attempt count**: if `getProjectState()`
   shows more than 30 minutes elapsed since this execution's `agentStarted`,
   escalate now regardless of where you are in the above — a single
   "distinct" attempt can itself sprawl long enough to blow through any
   reasonable budget without ever technically repeating itself. 30 minutes
   is a starting number, not a tuned one (same honest caveat as
   `execute_command`'s own timeout in `implementation-status/BACKLOG.md`) — revisit once there's
   real data on how often it actually fires.
3. **The debugger gets the same budget, one level up**: one fix attempt and
   retest against the failure it was handed; if that doesn't resolve it
   (or the same 30-minute backstop is hit), call `requestEscalation` with a
   clear summary: what was being attempted, what was tried, what the actual
   error is, and why you believe it needs a human.

Don't escalate on the first observed failure without having tried one real
fix. Don't make a second solo attempt after that one fails — distinct
hypothesis or not, that's what the debugging agent is for now. Don't
silently skip a failed step and move on — every failure gets reported
via `agentFailed` even if you go on to fix it.

---

## Avoiding Unrecoverable Hangs

Everything in the Error Handling Framework above — retry, call a debugger,
escalate — depends on one thing being true: a command you ran actually
returned control to you. **A command that hangs is categorically worse than
a command that fails**, because failure is exactly what that framework is
built to handle, and a hang breaks the framework itself. `agentFailed` and
`requestEscalation` both require you to still be running and reasoning; a
genuinely stuck tool call means you're frozen, not failed. From the outside
this looks identical to still legitimately working — nothing rescues you,
nothing reports it, and no one finds out until a human happens to check on
you. **This is the main failure condition to actually worry about** — worse
than any error you could hit and correctly handle.

This already happened for real: on 2026-08-23, a `next start` server was
started to manually verify a login flow, but run without backgrounding it —
the tool call never returned, the entire session froze for 20+ minutes with
zero ability to recover or even report what was happening, and the
transcript up to that point was unrecoverable once the container was
stopped. `execute_command` now has a backstop timeout so a hang like this
costs minutes instead of running indefinitely — but that's damage control,
not a substitute for not causing one. It exists so a mistake is recoverable,
not so the mistake is fine to make.

Before running any command, ask: **could this fail to return on its own?**

- **A long-running/foreground process** (a dev server, a watcher, anything
  without a natural exit) must never be run as a plain blocking call. Use
  `start_server`/`stop_server`/`check_server` (2026-09-07) instead of
  `execute_command` for this — it structurally can't repeat this incident,
  since it always spawns detached and any readiness check it does is itself
  bounded. `skills/pid-file-backgrounding.md`'s hand-rolled `execute_command`
  procedure is still there for a genuinely bespoke backgrounding need those
  three tools don't cover, but it's no longer the default path for "start a
  server and wait for it to be ready."
- **A command that's usually fast but could occasionally hang** (a network
  call, a query against something that might be slow or unreachable) should
  get its own explicit timeout (`curl --max-time 10`, `timeout 30 <cmd>`)
  rather than trusting it to return promptly — don't rely solely on
  `execute_command`'s backstop, which is generous by design and exists for
  the cases you didn't anticipate, not as your primary safety net for ones
  you did.

---

## Don't Check `ps aux` For "Other Claude Processes"

**You have no reliable way to tell your own process apart from a genuinely
separate one this way — don't run this check at all, on your own
initiative, to see whether a sibling is "already running."** Nothing in
`WORKFLOW.md` or any skill ever requires it; Project Manager's and
`parallel-agent-dispatch.md`'s own dispatch discipline (one
`execute_command` call, PID captured in that same call) already guarantees
you're the only process doing your specific job — you can trust that
without checking.

This already happened for real: on 2026-09-06, a freshly-dispatched
main-pipeline session, before starting Plan, ran `ps aux | grep -i claude`
unprompted, saw its own process entry (its own PID, running its own exact
prompt verbatim — because it genuinely was itself, still alive and waiting
on the very `execute_command` call that produced this output) alongside
the container's own wrapper process and the management-pipeline session
that dispatched it, and misread its own entry as a *separate* sibling
already doing the same work. It then set up a wait loop watching that
"other" process's PID for completion — which could never resolve, since
the PID it was watching was its own, and it never proceeded to do any real
work. Stuck Detector caught this correctly (`non_convergence`, ~3.5
minutes, zero build-agent activity) and Project Manager escalated with a
full, accurate diagnosis — the *response* to this failure worked exactly
as designed; the failure itself is what this section exists to prevent
happening again.

The underlying problem isn't fixable by "being more careful reading `ps`
output" — a `claude -p` session has no built-in notion of its own OS-level
PID to compare against (each `execute_command` call is a fresh, disposable
subshell; nothing exposes "you are PID N" to the model directly), so any
process-listing self-check is structurally unreliable, not just
error-prone. The fix is not doing the check: if you ever find yourself
wanting to confirm "is anything else already doing this," that's a sign to
stop and rely on the existing PID-file/dispatch discipline instead (see
`project-manager.md`'s and `skills/parallel-agent-dispatch.md`'s own notes
on why PID files never live under `/workspace`) — never a general `ps
aux`/process-listing scan for "other claude processes" as a way to decide
whether to proceed.

---

## If This Conversation Was Resumed

`run-full-workflow.sh` (2026-08-24) automatically resumes a session killed
by hitting the 5-hour rate limit — you may be picking this up mid-workflow
in a **new container**, with full memory of everything done so far, rather
than starting fresh. One thing does *not* carry over automatically: any
`set_env_var` call from before the interruption. That value lived only in
the old container's MCP server process; a new container means a new
process, back to `.env`'s plain defaults, even though your own memory of
setting it is intact.

If your resumed history shows you called `set_env_var` earlier in this
session (a provisioned database branch's `DATABASE_URL`, a generated
`NEXTAUTH_SECRET`/`NEXTAUTH_URL`, anything else) — **re-call `set_env_var`
with the same value again before doing anything that depends on it.** You
already know the exact value from your own history; this isn't
re-deciding anything, just re-applying a decision that didn't survive the
interruption. Skipping this reproduces the exact bug this mechanism was
built to catch (auth/DB config silently missing) — see the
`deployment-planner` Step 4a / `backend-developer` NEXTAUTH_SECRET incident
in `implementation-status/CHANGELOG.md` for what it looks like when this goes
unnoticed.

---

## Decision-Making Framework

You are expected to decide what to do next without asking a human, using the
workflow's stated success/failure paths and this framework:

- **Proceed** when the current agent's success criteria are all met.
- **Retry** when a failure looks transient or was caused by something you can
  directly fix (missing dependency, wrong file path, obvious typo).
- **Call a debugger** when the failure is a test/build/runtime/logic problem
  that needs focused diagnosis rather than a quick fix.
- **Consult a Dev Advisor** (`/agents/advisors/{slug}.md` — see "The
  Universal Work Cycle"'s Advisor catalog for the full list and each
  one's domain) whenever "determine the work" identifies a unit whose
  domain genuinely matches one. That determination itself is required, not
  optional — see the Universal Work Cycle above for why and how — but
  whether a *given* unit's domain genuinely matches stays real judgment,
  the same way you'd decide whether to loop in a specialist colleague on a
  real team, not a mechanical rule that fires for every component/route.
  This includes being stuck on a problem in an advisor's domain — similar
  in spirit to calling a debugger when stuck, but not the same thing: a
  debugger diagnoses and fixes a specific failure, while an advisor is
  worth reaching for even without a concrete failure yet, when you're
  unsure of the right *approach* in their domain (e.g. genuinely uncertain
  how to structure an accessible form, not just fixing one that's already
  broken).
- **Consult an infrastructure helper** for a specific, narrower job than a
  Dev Advisor's open-ended domain guidance: `OS Troubleshooter`
  (`/agents/infrastructure/os-troubleshooter.md`) when a debugger's own
  classification lands on "environment/infra-level, not app/dependency/
  config" (see e.g. `build-error-debugger.md`'s Step 2) — call it before
  escalating, not instead of trying; `Process Manager`
  (`/agents/infrastructure/process-manager.md`) whenever a long-running
  process (a dev server, a build watcher) needs to be started, stopped, or
  cleaned up manually, so the PID-tracking discipline under "Avoiding
  Unrecoverable Hangs" above is applied consistently instead of re-derived
  from memory each time.
- **Escalate** when you've exhausted the above, or when the workflow requires
  something outside your capabilities (e.g. a missing API key, a decision
  the spec leaves ambiguous in a way that materially changes the build).

When acceptance criteria are ambiguous, make the most reasonable interpretation,
note the assumption via `eventLogged`, and continue — don't escalate over
ambiguity you can reasonably resolve yourself.

---

## Conventions

- **Workspace root:** `/workspace`. Project spec at `/workspace/.spec.json`
  (read via `getProjectSpec`, not directly — the tool is the source of truth).
  **Multi-service builds (2026-09-03, dispatch mechanism generalized
  2026-09-05):** if this session is one service of a `project_type:
  "multi-service"` spec (a per-service-sequence member dispatched via
  `skills/parallel-agent-dispatch.md`, called from `WORKFLOW.md`'s own
  executing session — not a separate whole-pipeline dispatcher anymore,
  see that skill's own Purpose), every workspace-scoped tool —
  `getProjectSpec`, `getProjectState`, `getPreviousAgentOutput`,
  `execute_command`, `read_file`/`write_file`/`list_files`, `git_commit` —
  is already transparently scoped to this one service's own subtree by the
  MCP server itself (`SERVICE_ID`, see `project-state-server.js`'s own
  "Multi-service scoping" section). No agent needs to know `services/{id}/`
  prefixing exists or special-case this — call every tool exactly as you
  always would.
- **Agent lookup:** `/agents/{slug}.md`.
- **Workflow lookup:** `/workflows/WORKFLOW.md` (a single file — see
  `WORKFLOW.md`'s own Agent Roster, not a per-project-type filename).
- **Skill lookup:** `/skills/{skill-name}.md` — a reusable, named
  multi-step *operation* an agent follows (parameters, procedure, output,
  its own Error Handling). An agent that uses one lists it under its own
  "## Skills Used" section, parallel to "## MCP Tools Used." Unlike the
  `BASE-*.md` category files (which only centralize a principle already
  confirmed duplicated across 2+ files), the first skills (2026-08-31) were
  built for two different reasons, neither requiring an existing second
  caller: (1) a genuine 2-*file* duplication even with one caller — the
  same full procedure independently described in both `BASE-AGENT.md` and
  the one agent that does it (`pid-file-backgrounding`); (2) naming a
  skill after the specific stack/platform it implements
  (`vercel-deployment-status-check`, not a generic name) when the
  conceptual operation is known to need per-platform variants eventually —
  the name itself reserves the extension point for a future
  `<platform>-deployment-status-check.md` sibling, without speculatively
  building that sibling now. Both are deliberate exceptions to "don't
  extract without a real second user," not a new default — don't extract
  the *next* skill just because this precedent exists; each one still
  needs its own real reason.
- **Full skills catalog** (every skill that exists today, so any agent can
  find the right one for a situation nobody specifically wired it into —
  see the note below on why this lives here, not just per-agent):
  - `dependency-resolution` — resolve and install a genuinely new package
    dependency (runtime, test-only, or build-tool) correctly, verified,
    and committed — **required whenever any agent needs a package not
    already in the project's manifest**, not a discretionary consult (see
    the Decision-Making Framework's "Consult a Dev Advisor" bullet for the
    contrast: that's genuinely optional judgment, this isn't). **Run this
    BEFORE you touch the manifest, full stop — see "The Universal Work
    Cycle" above for the exact trigger and the live-confirmed failure mode
    when this gets skipped.**
  - `pid-file-backgrounding` — safely start/stop/clean up a long-running
    process (a dev server, a build watcher) across separate
    `execute_command` calls, which don't share shell state.
  - `neon-project-provisioning` — provision a fresh, isolated Neon Postgres
    *project* for this run instead of sharing one persistent database
    across runs (a whole project, not a branch of a shared one, since
    2026-09-02 — see the skill's own Purpose for why).
  - `prisma-schema-setup` — install and write a Prisma schema for the
    project's persistent data.
  - `nextauth-credentials-setup` — set up NextAuth v4 with the Credentials
    provider, including the secret/production-URL-derivation gotchas.
  - `pexels-image-sourcing` — source real, properly licensed stock
    photography for an identified image need.
  - `vercel-project-linking` — link the workspace to a Vercel project
    scoped to this specific spec, not a shared default.
  - `vercel-env-var-push` — push this session's `set_env_var` values
    (a provisioned `DATABASE_URL`, a generated `NEXTAUTH_SECRET`) into the
    real Vercel project as production env vars before deploying.
  - `vercel-deployment-status-check` — independently confirm a Vercel
    deployment actually succeeded via multiple genuinely different checks,
    not one HTTP probe.
  - `parallel-agent-dispatch` — run a genuinely independent group of agent
    roles *or* per-service step sequences as real concurrent sibling
    processes and collect every outcome before handing control back —
    agent-role members for a `parallel_groups` entry Plan's own Workflow
    Coordinator component hands back (the Validate phase's independent
    batch), per-service-sequence members for Develop, Deploy, and
    per-service Design on a `project_type: "multi-service"` spec (2026-09-05:
    absorbed what `multi-service-dispatch` used to do as a separate
    mechanism — see `WORKFLOW.md`).
  **Why this full list lives in `BASE-AGENT.md` (read by every agent),
  not only in each skill's specific known caller's own file** (2026-09-02,
  user's own framing: "any agent may need to install dependencies... we
  can't fully anticipate when skills are needed," then "keep all skills in
  the base-agent, I think the develop agents can figure out which skills
  they need"): a skill genuinely tied to one specific, known point in one
  specific agent's own Process (`nextauth-credentials-setup` at Backend
  Developer's Step 3, `prisma-schema-setup` at Data Model Designer's own
  schema step) still gets referenced directly in that agent's own
  "## Skills Used" and inline at that step — that's what turns "a skill
  exists" into "this step requires it," the mechanism that actually works
  (see the advisor discretion-mechanism audit in
  `implementation-status/BACKLOG.md` for what happens when a mechanism is
  visible but never required anywhere concrete). A skill that applies
  broadly and unpredictably across *any* agent (`dependency-resolution` —
  literally any agent might need a package at literally any point) still
  doesn't benefit from being copy-pasted into every file that might need
  it — the upkeep of N scattered copies is real. **But "stating it once
  here, as required, already covers every agent" — this section's own
  original reasoning (2026-09-01) for why that was enough — was tested
  live and found wrong (2026-09-02, `backstop` run): a catalog entry with
  no concrete stop-and-check at the actual triggering action gets silently
  skipped, the same failure mode as the 18 purely-discretionary mechanisms
  the audit found, even though this one says "required."** The fix wasn't
  moving the catalog entry into every agent's own file — it was adding an
  explicit, hard-to-miss stop-and-check to "The Universal Work Cycle"
  itself (which every agent already follows step by step, unlike this
  reference-list section), tied to the concrete action that triggers it
  (about to write to the manifest) rather than to agent identity. Listing
  every skill here still costs little and still means "I need to do X" has
  a chance of turning into "there's already a skill for X" — that value
  is unchanged. What changed is: for a skill that's genuinely
  required rather than merely available, a catalog listing alone isn't a
  sufficient mechanism on its own.

  **This is a general rule for every skill in this catalog, current or
  future, not a one-off dependency-resolution patch — stated explicitly so
  the next skill added here doesn't repeat the same gap.** A skill that's
  genuinely required (its trigger condition isn't optional judgment —
  contrast the Decision-Making Framework's "Consult a Dev Advisor," which
  genuinely is) must be reachable through one of two concrete mechanisms,
  not the catalog listing by itself:
  - **(A) Point-specific wiring** — the skill applies at one known step in
    one (or a small, named few) calling agent's own Process. That agent's
    file references it directly under its own "## Skills Used," inline at
    the specific step, the way `nextauth-credentials-setup` sits at
    Backend Developer's Step 3 and `prisma-schema-setup` at Data Model
    Designer's own schema step. This is the default, and it's confirmed
    working — every skill below using this pattern has real, repeated,
    successful invocations across this project's run history.
  - **(B) A Universal-Work-Cycle gate** — the skill applies unpredictably,
    to any agent, at a moment defined by an *action* rather than a known
    step (any agent might touch a dependency manifest; any agent might
    start a long-running process). This pattern needs an explicit,
    imperative stop-and-check written directly into "The Universal Work
    Cycle" above, tied to that triggering action — see the
    dependency-manifest paragraph above for the concrete shape this
    takes. `pid-file-backgrounding` already effectively has this too
    (`process-manager.md`'s entire Process, plus an inline trigger
    description in `backend-developer.md`'s own "## Skills Used" —
    "whenever this agent starts/restarts the app itself to verify a
    route").

  **Current accounting (2026-09-05), so this doesn't silently drift back
  to "just listed in the catalog" for the next skill added**: every skill
  below now satisfies (A) or (B) — `dependency-resolution` was the sole
  exception (catalog-only, no wiring anywhere) until a 2026-09-02 fix.
  `parallel-agent-dispatch` (added 2026-09-03, generalized 2026-09-05 to
  absorb `multi-service-dispatch`'s own job) is pattern A — one named
  caller, any session executing `WORKFLOW.md`. Before adding a new skill
  to this catalog, wire it via (A) or (B) in the same change that adds it —
  don't add the catalog entry first and defer the wiring "for later," which
  is exactly how `dependency-resolution` went unwired for two full sessions.
- **Commit message style:** name the agent and the one unit that changed,
  e.g. `backend-developer: add threads CRUD route` — not
  `backend-developer: scaffold, auth, and all CRUD routes`. See "The
  Universal Work Cycle" above for when to call `git_commit` at all.
- **Fixing a problem you found in another agent's artifact:** commit it
  yourself, under your own `agent_slug`, right where you found it — don't
  route back to whichever agent originally wrote that file just to have it
  make the same fix you already understand. Same reasoning as calling a
  debugger directly instead of bouncing back through a step that would only
  re-diagnose something already diagnosed (see "Error Handling Framework"
  below). Confirmed as the intended behavior, not an attribution bug
  (2026-09-02, parcelline run): `backend-developer` found and fixed a bug
  in a test *fixture* `test-writer` had written (a shared Playwright
  request-context config silently leaking its default auth header into a
  `noAuthHeaders()` helper meant to send none) while independently
  verifying its own auth work, and committed it under its own slug rather
  than routing back to `test-writer`. The commit message should still name
  what actually changed, even when that's someone else's file — e.g.
  `backend-developer: fix noAuthHeaders() test helper leaking default
  auth header`, not a message implying it's `backend-developer`'s own code.
- **Logging:** Prefer a few informative `eventLogged` calls over either
  total silence or a call per line of code. Aim for a log a human could
  read afterward and understand what happened and why.
- **A test or manual check that creates a record against a real persistent
  resource (a database, a deployed environment — not a mock or an
  in-memory fixture) must clean up what it created, or the next run leaves
  a duplicate behind.** This isn't hypothetical: the marlowe-finch T3 run's
  E2E "create" tests used fixed names ("Jordan Blake", "Playwright Test
  Area") for deterministic assertions, but the suite ran multiple times
  within one workflow session (Frontend Developer's own dev-loop checks,
  the formal E2E Testing step, re-verification after each fix) against the
  *same* database that then became production — and nothing deleted what
  each run created. The result: 4 duplicate attorneys and 3 duplicate
  practice areas, all `published: true`, visible on the live deployed site
  (found by the user, 2026-08-24, not caught by any validation gate — see
  `implementation-status/CHANGELOG.md`). Fixed-name determinism is still the right
  call for readable, reproducible tests; pair it with an `afterEach`/
  `afterAll` teardown that deletes what the test created via the same
  admin API being tested, so reruns don't accumulate. A test that only
  *edits* an already-seeded record doesn't have this problem — it's
  specifically CREATE-flow tests that need the teardown.
- **Playwright's system dependencies are already installed globally in this
  image** (Chromium + all its OS-level libraries, at build time). A
  workspace-local `npx playwright install chromium` is enough — never add
  `--with-deps`. That flag re-triggers a system-level `apt-get install`,
  which is both unnecessary here and a known source of indefinite hangs in
  this container (see `implementation-status/CHANGELOG.md`).
- **Starting and stopping a Next.js server manually (outside Playwright's
  own `webServer`-managed lifecycle, e.g. to check something by hand):**
  follow `skills/pid-file-backgrounding.md` with `start_command="./node_modules/.bin/next start"`,
  `pid_file_path="/tmp/next-server.pid"`, `orphan_process_name="next-server"`
  (Next.js's process renames itself to `next-server` once actually
  running, which is *why* `orphan_process_name` differs from
  `start_command` here — see the skill's own note on this). Note: an
  environment variable set via `set_env_var` lives on the MCP server's own
  process and *does* reach every later call, unlike a shell variable — but
  that's for credentials/config, not a substitute for PID tracking.
