# BASE-DEBUG

Shared instructions for every agent in `/agents/debug/`. Every debugger says
"See BASE-AGENT.md and BASE-DEBUG.md for common instructions" instead of
repeating this content. Parallel to `BASE-VALIDATION.md`/`BASE-DEVELOP.md`/
`BASE-ADVISOR.md` — what's specifically shared within the Debug category.

Swept 2026-08-31 (see `implementation-status/BACKLOG.md`), same discipline
as the other three: confirmed by direct text comparison across
`build-error-debugger.md`, `logic-debugger.md`, `runtime-error-debugger.md`,
`test-failure-debugger.md`, not assumed. `build-error-debugger.md` shares
markedly less than the other three (a build either compiles or it doesn't —
there's no separate "Testing agent" checking builds the way E2E/Functional
Testing check runtime/logic/test outcomes, and a build is directly rerun
rather than "reproduced"), the same honest partial-fit `test-writer.md` has
in `BASE-DEVELOP.md`.

---

## How a debugger gets invoked — two paths, both shared across the category

1. **Reactively, from the escalation ladder**: by whichever agent was
   building the thing, per `BASE-AGENT.md`'s own escalation ladder (its
   specifics — one fix attempt then mandatory hand-off, the 30-minute time
   backstop — live there, not restated here or in any per-agent file, so
   they can't drift out of sync with it again the way this exact line once
   did). This is the normal path.
2. **Directly, skipping re-diagnosis**: a Testing agent (E2E Testing,
   Functional Testing) can call the matching debugger directly when a
   failure matches a diagnosis the building agent already logged — don't
   route back through the building agent just to have it re-diagnose
   something already diagnosed. Confirmed near-verbatim in `logic-debugger.md`,
   `runtime-error-debugger.md`, and `test-failure-debugger.md`;
   `build-error-debugger.md` has no equivalent (no separate agent checks
   builds the way Testing agents check runtime/logic/tests).

## Root cause proven via reproduction, never assumed

Every debugger's first Success Criteria bullet states some version of the
same rule: the root cause is proven by actually reproducing it — a specific
input, a rerun, an isolated repro — never assumed from a description, a
stack trace, or a failure message alone. And every one of the four states
the same fix-quality principle, independently worded each time but the same
idea: **fix the real cause, never a shortcut that hides the symptom**
(`build-error-debugger.md` explicitly names this as "the same discipline
`test-failure-debugger` uses for test assertions" — the four agents already
recognize this as one shared standard, not four independent rules, even
before this file existed to say so once).

## A fix that doesn't resolve on rerun is new information, not proof

Stated near-identically in all four files' Error Handling: if a fix doesn't
actually resolve the failure on rerun, that's new information about the
problem, not evidence the fix was close — reclassify with what you now
know, don't retry a variation of the same guess. This is the debug-category
sibling of `BASE-AGENT.md`'s own "one fix attempt, then hand off" rule, but
one level more specific: it governs what to do *within* a debugger's own
attempt when the fix itself turns out wrong, not when to escalate to a
debugger in the first place.

## Can't reproduce it at all

Confirmed in `logic-debugger.md`, `runtime-error-debugger.md`, and
`test-failure-debugger.md`: if the reported problem can't be reproduced at
all, try once more with a genuinely different approach (different input,
check for timing/flakiness/async issues) before `requestEscalation` — a fix
for something you can't reproduce isn't a real fix. `build-error-debugger.md`'s
own version is shaped differently, correctly: a build error is directly
rerun rather than "reproduced" via isolated repro, so its equivalent is
"error is intermittent or genuinely ambiguous → rerun once to check for
consistency, then escalate if still unclear" — same principle, adapted to
a build's actual mechanics.

## Next Agent: returns control to the caller

`logic-debugger.md`, `runtime-error-debugger.md`, and `test-failure-debugger.md`
all end with "Returns control to whichever agent called it" (the latter two
add a short parenthetical on what that agent does next).
`build-error-debugger.md` names `frontend-developer` directly instead,
since it's the only debugger with just one realistic caller. Kept in each
file rather than centralized here, same reasoning as `BASE-ADVISOR.md`'s
Next Agent section — one line, cheap, useful to see without a lookup.
