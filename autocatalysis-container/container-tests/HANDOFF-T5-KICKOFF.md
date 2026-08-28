# Handoff: T4 complete and live, T5 specs ready to run

**Read once, absorb, then delete this file** (see memory:
`feedback_handoff_docs.md`) — it's a snapshot for picking up the *next*
piece of work, not a permanent record. `IMPLEMENTATION-STATUS.md` (detailed
history) and `BACKLOG.md` (open items) are the durable docs and are both
already current through 2026-08-25 — this file just orients a fresh
session and states what's immediately actionable, not a full recap.

---

## Where things stand

**All 5 tiers now have at least one real, live-validated run.** T1/T2/T3
were already done; **T4 is new since the last handoff** —
`specs/tier-4-simple-saas-app/basecairn.json` ran the full 21-step
`website-workflow.md` end to end, deployed to Vercel with an isolated Neon
branch, and was independently verified live in production (a real signup
through the deployed app reaching `/dashboard` with real session data).
Full account: `../autocatalysis-runs/run-2026-08-25_111227-tier4-basecairn-SUCCESS/REPORT.md`.
All 41 planned agents are built *and* now live-validated — Requirements
Tracer, Reporting, and `compute-agent-report.js` (the per-agent cost/time
table) all got their first real exercise on this run and worked correctly,
including Reporting correctly disclosing `compute-agent-report.js`'s own
known limitation on resumed sessions rather than presenting an estimate as
exact.

**T5 (Community/Forum) has 5 specs written, zero run.**
`specs/tier-5-community-forum/` — `grainline.json` (nested multi-level
comment threading), `patchbay-collective.json` (a second per-user resource
plus cross-type search), `switchback.json` (an added Board→Thread→Comment
containment layer), `dice-and-ledger.json` (a many-to-many save/bookmark
join table), `terracotta-circle.json` (an ownership-gated state mutation —
only a question's author can accept an answer). Each deliberately
emphasizes a different complex-relationship shape rather than repeating
the same one. **This is the next real step** — no further agent/workflow
work is needed first, per `BACKLOG.md`.

## Two things to know before running T5

1. **Neon branch quota — check this first.** The free-tier project cap is
   10 branches per project. As of 2026-08-25: `production` (default) +
   `template` + 3 leftover test branches (marlowe-finch, salt-and-ember,
   basecairn) = **5 of 10 used, 5 free**. Running all 5 T5 specs with zero
   retries exactly uses the remaining slots — any retry/rerun will hit the
   cap. **Deliberate decision, not an open gap**: the user manages branch
   cleanup manually (Neon console or `GET /projects/{id}/branches` +
   `DELETE`) rather than automation, since Neon itself is Phase-1-only —
   Phase 2 replaces it with AWS. Don't build cleanup tooling; if the cap
   blocks a run, that's the signal to ask the user to delete old branches
   (marlowe-finch/salt-and-ember are safe — already archived, reports
   captured, nothing depends on those branches staying live).
2. **`.env` propagation is manual and has already bitten one run.**
   `NEON_API_KEY`/`NEON_PROJECT_ID` (needed for the isolated-branch path
   above) live in the main checkout's `.env`, which is gitignored and
   per-checkout — a fresh worktree needs it copied in explicitly
   (`cp` from the main checkout), it will NOT just be there. This exact
   gap caused T4's mid-run escalation. Copy `.env` into any new worktree
   *before* launching a run, not after hitting the failure.

## Operational reminders that changed since the last handoff

- **Writing `REPORT.md` is no longer a manual step** — `Reporting`
  (workflow step 21) does this automatically now. The old reminder about
  not forgetting to write one by hand is resolved, not just noted.
- **Still manual**: archive `workspace/` via
  `container-tests/reset-workspace.sh <label>` right after confirming a
  run's completion, not later.
- **Resumed-session cost figures**: `.claude-usage.json`'s last `result`
  line is cumulative across a `--resume`, and a session stopped by a
  deliberate `requestEscalation` (not a 429) is NOT auto-resumed by
  `run_full_workflow_resumable` — that only loops on a rate-limit kill.
  Resuming after a real escalation needs a manual
  `claude-run --resume <session_id> -p '...'` invocation; see
  `container-tests/lib/common.sh`'s `run_full_workflow_resumable` comment
  block for the exact shape to copy.
- **`container/bin/` is image-baked, not bind-mounted** — a fresh worktree
  needs `docker compose build` before a run if anything under `container/bin/`
  changed (it did, for `compute-agent-report.js`; already built as of
  2026-08-25, but a *new* worktree checkout needs its own rebuild — same
  root cause as the CRLF issue below).
- **Windows line-ending trap, now fixed durably**: `.gitattributes` pins
  `eol=lf` for everything under `autocatalysis-container/` and `*.sh`
  project-wide (2026-08-25) — a fresh checkout should no longer produce
  CRLF-broken shell scripts inside the Linux container. If a
  `bash\r: No such file or directory`-shaped error ever reappears, check
  `.gitattributes` didn't regress before re-deriving the whole fix.
