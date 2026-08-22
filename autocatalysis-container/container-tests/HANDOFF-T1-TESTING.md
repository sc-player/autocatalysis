# Handoff: Run T1 Test Specs

Written 2026-08-22, end of a long session, for a fresh Claude Code
conversation to pick up with clean context. User is going to sleep — this
run should proceed autonomously, unattended, through all 3 T1 specs.

## Where things stand

**T0 (Simple Static Page smoke test) is fully validated** — 2 runs, both
full passes, real deployed sites, independently verified (not just
self-reports). Full history in `TEST-LOG.md`. Real infra bugs found and
fixed along the way: `apt-get`/`needrestart` hangs, Chromium invisible to
the `dev` user, `/dev/shm` too small for Lighthouse tracing — all fixed at
the Dockerfile level, not worked around in agent code.

**T1 prep is done but UNCOMMITTED.** Run `git status` in the repo root to
see the current diff — as of writing it's 4 new files
(`deployment-planner.md`, `deployment-executor.md`, `build-error-debugger.md`,
`performance-testing.md`), `deployment-agent.md` deleted (split into the two
planner/executor agents), `website-workflow.md` rewritten to an 8-step
sequence, plus small edits to `frontend-developer.md` and `e2e-testing.md`
to wire the new agents in. **This is deliberate** — the user wants it
validated by actually running T1 before it gets committed, not committed on
faith. **Do not commit any of this without asking first** — this repo's
standing rule (saved memory) is to always confirm before `git commit`, and
that applies doubly here since this specific batch is intentionally staged
uncommitted pending validation.

Read `IMPLEMENTATION-STATUS.md` for the full agent roster / tier mapping if
you want more context on why these 4 agents specifically. Read
`container-tests/TESTING-CONVENTIONS.md` for the `/spec-input` page
convention (every spec should already have this — it's baked into the 3 T1
specs below) and the T0-vs-T1 spec split rationale.

## The task

Run all 3 T1 spec variants through the full autonomous workflow, one at a
time (single shared `workspace/`, so they must be sequential, not
parallel):

1. `../specs/tier-1-simple-static-page/artisan-bakery.json`
2. `../specs/tier-1-simple-static-page/fitness-studio.json`
3. `../specs/tier-1-simple-static-page/photography-studio.json`

For each: reset the workspace, seed the spec, run the workflow, archive the
result, write a report. Don't stop between specs to ask for confirmation —
keep going through all 3 unattended. If one gets genuinely stuck (see
"When something can't be overcome" below), write up what happened, archive
whatever exists, and move on to the next spec rather than blocking there.

### Per-spec procedure

**1. Reset the workspace** (from `autocatalysis-container/`):

```bash
TIMESTAMP=$(date +%Y-%m-%d_%H%M%S)
ARCHIVE_DIR="../../autocatalysis-runs/run-${TIMESTAMP}-tier1-<spec-name>"
mkdir -p "$ARCHIVE_DIR"
cp -r workspace/. "$ARCHIVE_DIR"/
rm -rf workspace
mkdir workspace
touch workspace/.gitkeep
```

Use `cp -r` + `rm -rf`, not `mv` — WSL2 bind-mount permissions have thrown
"Permission denied" before when moving directories the container's `dev`
user created (`app/`, `node_modules/`, `tests/`, `.next/`, etc.). If `rm -rf`
itself fails on those same directories for the same reason, delete them via
the container's own user instead:
`docker compose run --rm dev rm -rf /workspace/<dir>`.

No need to `git init` the fresh workspace — `environment-validator` does
that itself as step 1 of every run (see `TEST-LOG.md` Step 1 for precedent).

**2. Seed the spec:**

```bash
cp ../specs/tier-1-simple-static-page/<spec-name>.json workspace/.spec.json
```

**3. Run it:**

```bash
./container-tests/run-full-workflow.sh
```

Requires `.env` to have a valid `CLAUDE_AUTH_TOKEN` and `VERCEL_TOKEN` —
both are present as of this handoff (checked via `ls -la .env`, not
inspected for content). This uses `-p` (synchronous, blocks until done) by
design — `--bg` would kill the container mid-run, see the comment header in
`run-full-workflow.sh` for why. Expect roughly 1 hour based on the T0
autonomous run's timing (Frontend Developer is the long pole, ~40 min).

**4. Archive the completed workspace:**

Same pattern as the reset step — copy the finished `workspace/` into a
**new** timestamped folder under `../../autocatalysis-runs/` (don't reuse
the "before" archive folder from step 1; that one is the pre-run empty
state, this is the post-run result). Suggested naming:
`run-<timestamp>-tier1-<spec-name>-result`.

**5. Write the report, saved into that same archive folder as `REPORT.md`.**

Pull data from the archived workspace's `.project-state.json`
(`executions[]`, has `agent_slug`, `status`, `started_at`/`completed_at`
UTC timestamps, and each agent's `result` summary) and
`.session-log.jsonl` (narrative entries — `event_type` values `progress`,
`design_decision`, `note`, `test_fix`, etc. are the interesting ones beyond
the bare `agent_start`/`agent_complete` markers).

Two parts to the report, matching what was demonstrated live in the
handoff conversation this doc is based on:

**(a) Timeline table**, all times converted UTC → US Mountain Time.
August is daylight saving, so Mountain Time = MDT = UTC-6. Rough timing is
fine — start/end per agent, duration, nothing finer-grained needed:

```
| Time (MDT) | Agent | Duration | Notes |
|---|---|---|---|
| 9:43:26 PM | Environment Validator | ~10s | |
| ... | ... | ... | ... |
```

Note any debugger round-trips or retries as their own rows (agent name +
which execution called it), same as a `frontend-developer` →
`build-error-debugger`/`test-failure-debugger` → `frontend-developer`
sequence would show as three separate timestamped rows.

**(b) Per-agent narrative** — one paragraph per agent covering what it
actually did, not just pass/fail. Pull from the `result` field for the
final summary and cross-reference `.session-log.jsonl`'s narrative events
for anything noteworthy mid-run (a design decision made under spec
ambiguity, a bug found and fixed, a self-correction). See this handoff
conversation's own answer to "what did each agent do" for the target level
of detail/tone — factual, specific, includes root causes when something
was fixed, not just "agent X succeeded."

If you want a written example to match tone/format against, `TEST-LOG.md`
in this same directory is the established precedent for T0 — same idea,
just also independently verifies claims on disk/via HTTP where practical.
Doing that level of independent verification for T1 is a nice-to-have, not
required for this handoff's scope.

### When something can't be overcome

The workflow's own agents already have their own error-handling and
escalation ladders (see `BASE-AGENT.md`) — a normal retry-and-fix cycle
within an agent isn't "stuck," that's the system working as designed.
"Can't overcome" means the workflow's own `requestEscalation` path actually
triggers (genuinely out of meaningfully different ideas to try, per
`BASE-AGENT.md`'s escalation framing) — that's a human-only decision point,
not something to force past.

If that happens: stop that spec's run where it is, write the report anyway
(explain what was tried and where/why it's stuck — same honesty as
`TEST-LOG.md`'s "NEEDS DECISION" entries), archive the workspace as-is, and
move on to the next spec. Don't skip writing the report just because the
run didn't finish — a report on a real stuck point is exactly the kind of
finding this testing is for.

## After all 3 runs

- Do **not** commit anything (the outer repo's uncommitted T1 agent files,
  or anything else) without asking first.
- Give a summary: which specs passed clean, which needed debugging,
  which (if any) got stuck.
- Worth checking, but not blocking: cross-reference which T1 agents from
  `IMPLEMENTATION-STATUS.md`'s tier table actually got exercised across the
  3 runs vs. which never triggered — that was the whole point of designing
  3 *different* T1 specs instead of 3 identical reruns (see
  `TESTING-CONVENTIONS.md`, "Spec variety within a test tier").
- Leave the "commit this now?" decision, and "what's next after T1" (more
  T1 reruns for consistency vs. moving to T2), for the user when they're
  back.
