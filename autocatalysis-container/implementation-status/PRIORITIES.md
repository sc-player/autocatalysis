# Priorities — Autocatalysis

Short, ranked pointer list into `BACKLOG.md` — for when there's more open
work than time to do it, which item to reach for next. Not a duplicate of
`BACKLOG.md`'s own content: each entry here is a one-line pointer plus the
reasoning for its rank, not the item's full detail. Read `BACKLOG.md` for
what a thing actually is; read this for which one to do first.

**Second pass (2026-09-12) — supersedes the first pass below, which had
gone stale.** The 2026-09-03 ranking put "management thread/session
separation" and "true multi-service support" at the top as newly-built,
recommended architecture. Both were real for a while, then reverted:
real cost measurement across three T7 execution-model variants
(2026-09-04 → 09-12) showed the management/main-pipeline split cost more
than the work it coordinated, twice, on two different designs for
supervising sibling processes. `master` now carries only the
singular-pipeline architecture. This pass re-ranks from that actual
current state — see `STATUS.md` for the full account.

1. **Frontloaded single-spec decomposition** (`BACKLOG.md`, "Surfaced by
   the T7/subagent-dispatch work") — small, well-scoped, and unblocks item
   2. Read a raw customer description, produce the one `spec.json` a
   single-service build already consumes today, replacing what's currently
   a manual authoring step. Deliberately scoped to the single-spec case
   only, not the harder N-way decomposition.
2. **Container-per-service architecture** (`BACKLOG.md`, same entry) —
   the actual payoff: N independent containers, one per service, instead
   of one container running a supervisor session that dispatches sibling
   processes. Removes the coordinator-overhead cost category the T7
   comparison found, and the interruption-compounding effect with it.
   Genuinely undesigned past the proposal stage (host-level sequencing,
   how a sequencer confirms a dependency actually deployed) — depends on
   item 1 existing first, since there's no spec to decompose per-container
   without it.
3. **Exercise Code Review live** (`BACKLOG.md`, "Candidate agents beyond
   the 42") — built 2026-09-03 specifically to force advisor consultation
   against finished code, closing a confirmed, twice-repeated gap
   (`backstop`, `roundhouse`: the advisor watchlist named the exact
   advisor and was never actually consulted). Still hasn't run against a
   spec whose `advisor_watchlist` comes back non-empty, so the fix itself
   is unverified.
4. **Stuck Detector dead-session gap** (`BACKLOG.md`, "Stuck Detector gap
   on the singular-pipeline branch") — decide whether to accept the gap
   (self-invocation can't catch a truly frozen/dead session, only
   in-progress patterns) or build the zero-LLM-cost shell watchdog
   alternative. Opportunistic, not urgent — nothing has hung yet on this
   branch; revisit if a real run does.
5. **Cost Guard agent** (`BACKLOG.md`, "Candidate agents beyond the 42") —
   mid-run spend/turn monitoring, distinct from Stuck Detector's
   correctness focus. More relevant now than when first floated, given how
   much of this project's recent direction came from real cost
   measurement rather than architecture-first reasoning.

Everything else in `BACKLOG.md` (the remaining unconfirmed discretionary
mechanisms, the Vercel-only deployment hedge, GitOps pipeline, candidate
advisor/agent ideas, Phase 2/3 cloud prep) has an explicit "revisit when X
actually happens" condition already attached and isn't ranked here — none
of it is blocking the 5 items above.

---

## First pass (2026-09-03) — superseded, kept for the record

Scoped to that session's new/updated items only, not a full re-ranking of
the whole backlog. Items 1-4 were genuinely done and stayed done; item 5's
"top of this list" recommendation is what the second pass above corrects.

1. **Code Review agent** — **DONE, built 2026-09-03**
   (`container/agents/validation/code-review.md`, wired into
   `WORKFLOW.md`'s roster after `e2e-testing`). Directly closes the
   advisor-watchlist gap. Still not exercised live as of the second pass
   above — see item 3 there.
2. **Spec canonicalization + customer-supplied files/images** and
   **Object/file storage planning** — **DONE, built 2026-09-03**
   (`requirements.customer_assets`,
   `container/agents/design/image-curator.md`'s customer-first/Pexels-
   fallback sourcing). **Exercised live 2026-09-03** — real success, see
   `BACKLOG.md`'s entry.
3. **Customer-report agent** — **DONE, built 2026-09-03**
   (`container/agents/management/customer-report.md`, wired into
   `WORKFLOW.md`'s roster before `reporting`). **Exercised live
   2026-09-03** — real success, see `BACKLOG.md`'s entry.
4. **Management thread/session separation** — **built 2026-09-03,
   reverted 2026-09-07→12.** Real, live-verified concurrency and a real
   Stuck Detector cycle at the time — but the coordinator overhead this
   design added turned out to cost more than the work it supervised, once
   measured against alternatives during the T7 exercise. See `STATUS.md`
   and `BACKLOG.md`'s "Management pipeline / main pipeline split" entry
   for the full account, including its own "superseded" note.
5. **True multi-service/microservices support** — design done 2026-09-03,
   then built and live-verified repeatedly through 2026-09-12 across three
   execution-model variants (singular-pipeline, dual-pipeline,
   subagent-dispatch — see `STATUS.md`). Singular-pipeline won; the
   originally-recommended "top of this list, now that items 1-4 are done"
   framing pointed at the dispatch-heavy variants, which is exactly what
   the second pass above corrects.
