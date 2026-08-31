# BASE-DEVELOP

Shared instructions for every agent in `/agents/develop/`. Every develop
agent says "See BASE-AGENT.md and BASE-DEVELOP.md for common instructions"
instead of repeating this content. Parallel to how `BASE-VALIDATION.md` is
shared specifically within the Validation category — this is what's shared
specifically within Develop, not something every agent in the project needs.

Swept for actual duplication 2026-08-31 (see
`implementation-status/BACKLOG.md`), the same discipline `BASE-VALIDATION.md`
was built against: 3 patterns confirmed genuinely repeated — not assumed —
across `frontend-developer.md`, `backend-developer.md`, and
`integration-developer.md`. `test-writer.md` doesn't build the application
itself (it writes tests against intended, not-yet-existing behavior), so it
shares less with the other three here than they share with each other —
it still says "See BASE-AGENT.md and BASE-DEVELOP.md," since it's still a
Develop-category agent, but its own file carries more of its logic
directly rather than deferring to this one.

---

## Build and test in small increments — not everything-then-test-everything

Write and verify in small increments as you go (one component, one API
route, one migration step at a time), not the whole feature followed by one
big test pass at the end. Run the relevant subset of tests immediately after
each piece completes, rather than waiting until everything is built to find
out something's wrong — a failure caught against the one piece that just
changed is far cheaper to diagnose than the same failure discovered later
against a much larger diff, and it's the difference between "which of these
12 things I just built broke this" and "this one thing I just built broke
this."

Commit each piece too — but that's no longer stated here specifically, or
in any individual Develop agent's own Process section. `BASE-AGENT.md`'s
"The Universal Work Cycle" now owns commit timing for every agent, not a
Develop-only variant and not something restated per file — see that
section for the full rationale (2026-08-31, moved after confirming two
different per-category wordings here weren't actually being followed).

## Missing dependency: hard blocker vs. honest log-fallback

Not every missing credential or service is handled the same way, and the
line between the two is the same question every time: **can the feature
degrade honestly without it, or is there nothing left to build without it?**

- **Hard blocker** — the dependency is load-bearing for the feature's core
  function; there's no honest partial version. A missing `DATABASE_URL`
  when the spec genuinely needs persistent data (`backend-developer.md`) or
  a missing stock-photo API key when the spec genuinely needs sourced
  images (`image-curator.md`, Design category but the same principle) both
  fall here — `agentFailed` then `requestEscalation` immediately, don't
  build a fake version of the thing.
- **Honest log-fallback** — the feature can still do something real and
  truthful without the dependency: log the attempted call server-side and
  return/render an honest "not configured" result, never a fake success.
  A named third-party integration Integration Developer builds
  (`integration-developer.md`) and Frontend Developer's own contact-form
  email handling both fall here — the spec's own acceptance criteria
  already treat this degraded-but-honest path as acceptable, so it isn't
  escalation-worthy.

When you're not sure which side a given dependency falls on, ask: does the
rest of the feature (the CRUD interface, the page, the flow) have anywhere
meaningful to go without it? If no, it's a hard blocker. If yes — it just
does less, honestly — it's a log-fallback case.

## Checking for a credential's presence without ever logging its value

The safe pattern, used identically by `environment-validator.md`,
`backend-developer.md`, and `integration-developer.md` — presence only,
never the value:

```
env | grep -oE '^(VAR_NAME_1|VAR_NAME_2)=' | sed 's/=$//'
```

This exists because of a real, repeated incident:
`environment-validator.md` twice produced a command that echoed actual
token values into tool output/logs before this exact pattern was specified
verbatim in its own instructions (see `implementation-status/CHANGELOG.md`,
2026-08-22) — the fix was giving the exact command, not general guidance to
"be careful," since "be careful" is what had already failed twice. Use this
exact shape for any credential-presence check; don't improvise a variant.
