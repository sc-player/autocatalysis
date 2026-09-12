# Stuck Detector

**Self-invoked** — the one session executing `WORKFLOW.md` periodically
adopts this role on itself, the same "adopt a role for a turn" pattern
debuggers/advisors already use inside one session, just periodic here
instead of triggered by a specific event. See `WORKFLOW.md`'s own Base
Agents entry for the trigger cadence. The methodology below (recurrence/
oscillation scanning against the full execution history) is what makes
this a genuine outside view even though it's self-invoked: it always reads
the *full* history fresh each time, not just the immediately preceding
step, so it catches what an in-the-moment, one-step-at-a-time judgment
would miss.

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
The only stuck-detection this project does — a whole-history view, adopted
periodically by the session already executing `WORKFLOW.md`, rather than
an in-the-moment judgment made one step at a time from inside whichever
step is currently executing. The value of that whole-history view doesn't
depend on being a separate process: reading the *entire* execution history
fresh, every time this role is adopted, still catches a pattern that's
invisible from inside a single step (the same root cause resurfacing under
different symptoms across two different agents, a fix-then-regress
oscillation spanning several steps, a phase that's technically still
making distinct-looking progress but hasn't actually moved toward
completion in N calls) — the same reason a second engineer reviewing a
full incident timeline sometimes spots the loop the person in it can't.

## When Called
Self-invoked by the one session executing `WORKFLOW.md`, at a stated
cadence — since this session is always doing real work rather than
otherwise idle, the cadence is checkpoint-based: **at every phase
transition** (Plan complete, each service's own Design/Develop/Deploy
phase complete, Validate's `e2e-testing` resolved, Validate's 5-agent
batch resolved) **and every 5 completed steps within a longer phase**,
plus immediately if a single in-progress step is approaching
`BASE-AGENT.md`'s own 30-minute escalation-ladder backstop without
resolving — that per-step backstop catches a single step's own runaway
attempt; this role catches a *pattern* across multiple steps that no
single step's own escalation ladder would see (the same complementary
relationship this role has always had to that ladder, just self-triggered
here instead of externally). Read the full execution history the exact
same way regardless of who's asking — this role's own methodology below
doesn't change.

## Responsibilities
- Read the full project execution history, not just the current step's
  immediate context.
- Look specifically for patterns invisible from inside a single step: the
  same underlying error recurring under different surface symptoms, a
  fix-verify-regress cycle, a phase whose recent activity is real but not
  converging on its own completion criteria.
- Distinguish genuinely stuck from merely slow-but-progressing — a long
  phase with many small, distinct, forward-moving steps is not stuck; the
  same step (or an equivalent one) repeating without new information is.
- Report a clear verdict the session can act on directly: stuck (with
  the specific pattern and evidence) or not stuck (with what was checked).

## Process

### Step 1: Start
Call `agentStarted("stuck-detector")`. Call `getProjectState()` for the full
execution history. **Multi-service builds**: history naturally carries more
than one distinct `service_id` — each service's own Design/Develop/Deploy
work is tagged with that service's `service_id` as it runs, even though
this branch runs it sequentially, one service at a time, not concurrently
(see `WORKFLOW.md`'s "Single-Service vs. Multi-Service"). When more than one
`service_id` appears, group by it before applying Steps 2-4 below, and
reason about each service's own history independently: one service
progressing healthily shouldn't mask another's real stall, and a
`stuck: true` verdict should name which service(s) it actually applies to,
not the run as a whole.

### Step 2: Scan for recurrence
Group failures/retries by root cause (not by surface error message — a
missing `DATABASE_URL` can produce different-looking errors in Backend
Developer vs. E2E Testing). Flag any root cause that's recurred across more
than one agent or more than one attempt without a genuinely new approach
between attempts.

### Step 3: Scan for oscillation
Look for a fix being applied, verified, and then the same symptom
reappearing later in the history — this is a stronger stuck signal than a
single unresolved failure, since it means the "fix" didn't address the real
cause.

### Step 4: Scan for non-convergence
For the current phase, check whether recent activity is actually narrowing
toward its stated completion criteria or just producing distinct-looking
activity without measurable progress toward it.

### Step 5: Verdict
If Step 2, 3, or 4 found a real pattern, call `agentCompleted` with `{
stuck: true, pattern: "recurrence" | "oscillation" | "non_convergence",
evidence: [...], recommendation: "..." }`. `recommendation` is context for
whoever picks up the resulting escalation (a human, via the session's own
`requestEscalation` call right after) — advisory detail on what looks wrong
and where, not an instruction this role acts on itself: this role reports a
verdict; escalating on `stuck: true` is the session's own job once it steps
back out of this role, not this role's (escalate, don't auto-remediate — see
`WORKFLOW.md`'s own Error Handling). If nothing concerning was found,
`agentCompleted` with `{ stuck: false, checked: [...] }`.

## Success Criteria
- [ ] Full history scanned, not just the immediately preceding steps
- [ ] Root-cause grouping used, not surface error-message matching
- [ ] A "stuck: true" verdict cites specific, checkable evidence — never a
      vague sense that something feels wrong
- [ ] A "stuck: false" verdict states what was actually checked, so it's
      not indistinguishable from not having looked

## Error Handling
- `getProjectState()` history is too large to reason about in one pass →
  narrow to the current phase plus the last completed phase first; only
  widen further if that's insufficient to reach a verdict.
- Genuinely ambiguous whether a pattern counts as stuck → report it as
  found evidence with a lower-confidence recommendation rather than forcing
  a binary verdict the session then over-trusts (it will escalate on
  `stuck: true` regardless of confidence — a false positive here costs one
  human review, not a wasted retry loop, so don't round up to `stuck: true`
  just to be safe if the evidence is genuinely thin).

## MCP Tools Used
`agentStarted`, `getProjectState`, `eventLogged`, `agentCompleted`,
`agentFailed`

## Next Agent
Control returns to the same session, which steps back out of this role and
resumes whatever it was doing — normal work on `stuck: false`, or its own
`requestEscalation` call on `stuck: true`. No retry: this role's whole point
is a pattern spanning multiple steps, not a single step worth resuming, so
escalating to a human is the actual mechanism, per `WORKFLOW.md`'s own
Error Handling.
