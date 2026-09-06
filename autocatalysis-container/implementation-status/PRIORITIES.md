# Priorities — Autocatalysis

Short, ranked pointer list into `BACKLOG.md` — for when there's more open
work than time to do it, which item to reach for next. Not a duplicate of
`BACKLOG.md`'s own content: each entry here is a one-line pointer plus the
reasoning for its rank, not the item's full detail. Read `BACKLOG.md` for
what a thing actually is; read this for which one to do first.

**First pass (2026-09-03) — scoped to this session's new/updated items
only, not a full re-ranking of the whole backlog.** `BACKLOG.md` has been
accumulating since 2026-08-23 without an overall priority order across all
of it; re-ranking everything in it is a bigger job than one session, and
doing it hastily would produce worse information than not doing it at all.
What follows ranks only what changed tonight, relative to each other —
extend this the next time backlog priority actually needs deciding, rather
than letting it go stale the way `BACKLOG.md` itself warns against.

1. **Code Review agent** (`BACKLOG.md`, "Candidate agents beyond the 42")
   — **DONE, built 2026-09-03** (`container/agents/validation/code-review.md`,
   wired into `WORKFLOW.md`'s roster after `e2e-testing`). Was the highest
   priority of tonight's additions: directly closes a confirmed,
   twice-repeated gap (the advisor watchlist silently skipped on both
   `backstop` and `roundhouse`). Not yet exercised live — needs a spec with
   a non-empty `advisor_watchlist` to actually test the new mechanism.
2. **Spec canonicalization + customer-supplied files/images** and
   **Object/file storage planning** (`BACKLOG.md`, "Longer-term /
   strategic") — **DONE, built 2026-09-03**
   (`requirements.customer_assets`,
   `container/agents/design/image-curator.md`'s customer-first/Pexels-
   fallback sourcing). The blocking decision got made: Phase 1 scope,
   deliberately built as a genuine analog of Phase 2's eventual upload path
   rather than throwaway scaffolding. Scoped narrowly to the concrete,
   motivating case (photography) — broader reference-material use
   (Visual Designer/Architecture Designer) stayed a deliberate, deferred
   cut, not built. **Exercised live 2026-09-03** — real success, see
   `BACKLOG.md`'s entry.
3. **Customer-report agent** (`BACKLOG.md`, "Candidate agents beyond the
   42") — **DONE, built 2026-09-03**
   (`container/agents/management/customer-report.md`, wired into
   `WORKFLOW.md`'s roster before `reporting`). The Phase 3 deferral got
   overridden the same way item #2's was: real customer *delivery* stays
   Phase 3, but the plain-language report artifact itself is useful today.
   **Exercised live 2026-09-03** — real success against the actual
   archived roundhouse run's data, see `BACKLOG.md`'s entry.
4. **Management thread/session separation** (`BACKLOG.md`, "Longer-term /
   strategic") — **DONE (v1), built 2026-09-03**, same session as the rest
   of this list. The infrastructure prerequisites (cross-process locking,
   `git_commit` scoping) got tested and fixed first; the actual
   architectural split then got designed and built on top: new
   `container/workflows/MANAGE-PIPELINE.md`, `project-manager.md`
   rewritten (starts the main pipeline as a real sibling process, monitors
   periodically instead of running it inline), `stuck-detector.md`
   rewritten (always an outside view now, invoked on a cadence, not a
   discretionary in-session second opinion). Scoped deliberately small —
   two roles, escalate on trouble rather than auto-remediate — as step one
   toward the larger goal, not the whole vision at once. **Exercised live
   2026-09-03** — real dual-process concurrency, real periodic check-ins,
   a real Stuck Detector cycle, and (unplanned) a real rate-limit mid-run
   that exercised the escalation path itself: the main-pipeline process
   died without its own resume protection (the one known gap, now
   confirmed to actually occur, not just theorized), and Project Manager
   escalated cleanly with accurate context rather than failing silently.
   See `BACKLOG.md`'s entry for the full account. That resume-protection
   gap is now a real next candidate for this backlog, not just a
   documented risk.

5. **True multi-service/microservices support** (`BACKLOG.md`, "Surfaced by
   the T7/roundhouse work") — **design done, 2026-09-03, not yet built.**
   No longer blocked on a real multi-service spec to design against — that
   spec now exists (`specs/tier-7-multi-deployment-system/quickdesk.json`,
   3 real services: `backend` + `staff-frontend` + `customer-frontend`, a
   real concurrency requirement, real cross-service dependency on the
   backend's real deployed URL). The design itself directly reuses
   everything proven earlier in this same list — item 4's sibling-process
   dispatch, generalized from "one sibling" and "N agent-role siblings" to
   "N whole-service-build siblings" — plus a few narrow, well-reasoned
   additions (a `services[]` spec schema, `service_id`-tagged shared
   state, one shared git repo with isolation via `git_commit`'s existing
   `files` scoping, one real cross-service rejoin point at deploy time).
   Full design in `BACKLOG.md`'s own entry. This is the natural next thing
   to build — the top of this list, now that items 1-4 are all done and
   live-verified.

`BACKLOG.md`'s pre-existing items (everything dated before 2026-09-03)
aren't re-ranked here at all — this file starts from tonight and grows
forward, it isn't a retroactive audit of everything already there.
