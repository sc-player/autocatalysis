# Stuck Detector

**Self-invoked on this branch (t7-multi-service-singular-pipeline,
2026-09-07)**, not externally, unlike branch `t7-multi-service-dual-pipeline`
(where a separate management-pipeline session invokes this periodically
from outside). This role's own history predates that split — it already
existed as "the same 'adopt a role for a turn' pattern debuggers/advisors
already use inside one session, just periodic here instead of triggered by
a specific event... it just used to be invoked from inside the same
session" (see the dual-pipeline branch's own `project-manager.md` for that
exact framing). This branch reverts to that original shape: the one
session executing `WORKFLOW.md` periodically adopts this role on itself —
see that file's own Base Agents entry for the trigger cadence. The
methodology below (recurrence/oscillation scanning against the full
execution history) is unchanged either way; what differs is only who's
asking and how often, not what the check actually does.

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
The only stuck-detection this project does anymore (rewritten 2026-09-03) —
and, by construction, always an *outside*, whole-history view: invoked from
the management pipeline (`MANAGE-PIPELINE.md`), watching the main pipeline
(`WORKFLOW.md`) from a genuinely separate process, not from inside whichever
step is currently executing. The main pipeline used to make its own
in-the-moment stuck judgment, one step at a time, as part of what
`project-manager.md` did before that role moved out to the management
pipeline entirely — that in-the-moment version could miss a pattern that
only becomes visible zoomed out across the *whole* history (the same root
cause resurfacing under different symptoms across two different agents, a
fix-then-regress oscillation spanning several steps, a phase that's
technically still making distinct-looking progress but hasn't actually
moved toward completion in N calls). This role exists specifically to take
that outside view — the same reason a second engineer reviewing a full
incident timeline sometimes spots the loop the person in it can't, now
structurally guaranteed by *which session* is doing the looking rather than
depending on Project Manager happening to feel uncertain enough to ask for
a second opinion.

## When Called
Self-invoked by the one session executing `WORKFLOW.md`, at a stated
cadence — since this branch has no separate, otherwise-idle supervisory
process to hang a time-based poll off of (the session is always doing real
work), the cadence is checkpoint-based instead: **at every phase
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
- Report a clear verdict Project Manager can act on directly: stuck (with
  the specific pattern and evidence) or not stuck (with what was checked).

## Process

### Step 1: Start
Call `agentStarted("stuck-detector")`. Call `getProjectState()` for the full
execution history. **Multi-service builds**: this session is always invoked
from `project-manager.md`'s own Step 4, watching the one main-pipeline
process — but for a multi-service project, that process's own history
carries more than one distinct `service_id` once it reaches a per-service
parallel phase (Develop, Deploy, or per-service Design — see `WORKFLOW.md`'s
own phase entries and `skills/parallel-agent-dispatch.md`), since those
dispatch real concurrent sibling processes internally. When more than one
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
whoever picks up the resulting escalation (a human, via Project Manager's
own `requestEscalation`) — advisory detail on what looks wrong and where,
not an instruction Project Manager itself acts on: this role reports a
verdict, escalating on `stuck: true` is Project Manager's own job, not
this role's (see "v1 scope" in `project-manager.md` — escalate, don't
auto-remediate). If nothing concerning was found, `agentCompleted` with
`{ stuck: false, checked: [...] }`.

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
  a binary verdict Project Manager then over-trusts (it will escalate on
  `stuck: true` regardless of confidence — a false positive here costs one
  human review, not a wasted retry loop, so don't round up to `stuck: true`
  just to be safe if the evidence is genuinely thin).

## MCP Tools Used
`agentStarted`, `getProjectState`, `eventLogged`, `agentCompleted`,
`agentFailed`

## Next Agent
Returns control to Project Manager (the management pipeline's own role,
not anything inside the main pipeline this role just read) — which acts on
the verdict per `project-manager.md`'s Step 4: resumes its own monitoring
loop on `stuck: false`, escalates on `stuck: true`. No retry — Project
Manager isn't inside the main pipeline's session and can't resume a
specific step even if it wanted to; escalating to a human is the actual
mechanism, per this project's v1 scope for this design (see
`project-manager.md`'s own Error Handling).
