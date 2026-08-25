# Handoff: T3 complete, kicking off T4/T5

**Read once, absorb, then delete this file** (see memory:
`feedback_handoff_docs.md`) — it's a snapshot for picking up the *next*
piece of work, not a permanent record. `IMPLEMENTATION-STATUS.md` (detailed
history) and `BACKLOG.md` (open items) are the durable docs; this file just
points at what matters in them and states what changed since
`IMPLEMENTATION-STATUS.md`'s last full update (2026-08-22).

---

## Where things stand

**T1, T2, T3 are all built and live-validated.** Every tier has real,
deployed proof: T1 (3/3 specs), T2 (2/2 specs), T3 (3/3 specs — aldercrest,
marlowe-finch, salt-and-ember, all deployed to Vercel with real Postgres
databases and working admin auth). Each T3 run has a `REPORT.md` under
`../autocatalysis-runs/`. 24 of 41 planned agents built (see
`IMPLEMENTATION-STATUS.md`'s roster table) — the 17 unbuilt ones are all
T4/T5-tagged, see below.

## What happened since IMPLEMENTATION-STATUS.md's last update (2026-08-22)

A full day of infrastructure work, all committed and pushed to `master`
(`git log --oneline` from `c1af84d` through `bb28c72` covers it). Not yet
folded into `IMPLEMENTATION-STATUS.md`'s narrative — that's a real
to-do, but everything below is real and already live-verified, not
speculative:

- **Per-project isolation** — deployment (own Vercel project per spec) and
  database (own Neon branch per spec, parented to a dedicated empty
  `template` branch after finding and fixing a real contamination bug).
  Agent-driven (`deployment-planner.md` Step 4a, `deployment-executor.md`
  Step 2-3), not launcher-script-driven — the `set_env_var` MCP tool exists
  specifically to make this possible.
- **Auto-resume across a rate-limit kill** — `run_full_workflow_resumable`
  in `container-tests/lib/common.sh`. The resume mechanism itself
  (transcript persistence via a new `docker-compose.yml` bind mount,
  `--resume`, env-var re-establishment) is proven and works correctly.
  **Real unresolved gap**: the wrapping `nohup`'d background process has
  failed to survive its own multi-hour wait at least once (confirmed on the
  salt-and-ember run) — recovered manually both times it's happened so far.
  See `BACKLOG.md`.
- **Log attribution + readable live viewing** — `agent_slug` is now a
  required parameter on `eventLogged`/`progressUpdated`/`set_env_var`/
  `requestEscalation` (deliberately *not* server-side-inferred — a debugger
  called mid-workflow or a resumed session both break that assumption).
  Container stdout (what Docker Desktop shows) now carries a live-formatted
  tail of `.session-log.jsonl` instead of the raw stream-json firehose, so
  several concurrent runs' logs are actually distinguishable at a glance —
  built specifically for verifying isolation across parallel runs.
- **Test-data hygiene against shared persistent state** — a real bug (found
  live by the user: 4 duplicate attorneys visible on marlowe-finch's
  deployed site) traced to CREATE-flow E2E tests never cleaning up what
  they create. Fixed in `BASE-AGENT.md`/`test-writer.md`; confirmed holding
  on salt-and-ember (zero leftover fixture rows).
- **Double-submit protection** — another gap found live (no
  disable-while-in-flight on mutating forms). Fixed as a build-time
  responsibility in `frontend-developer.md` plus an independent
  verification step in `e2e-testing.md` (Step 6). Confirmed working live on
  salt-and-ember.
- **`NEXTAUTH_URL` production-domain derivation** — a Vercel project's real
  domain isn't known until after its first deploy, so a static
  `NEXTAUTH_URL` either breaks or forces a wasteful double-deploy. Fixed by
  deriving it in code from Vercel's auto-injected
  `VERCEL_PROJECT_PRODUCTION_URL`. Found reactively on marlowe-finch
  (Security Audit caught it mid-run), confirmed automatic with no reactive
  fix needed on salt-and-ember.
- **Two documentation-only additions, not yet acted on**: a backlog item
  proposing a "best-practices reference per project-type/stack" instead of
  continuing to encode each newly-discovered engineering-hygiene gap
  reactively into a specific agent file (explicitly *not designed*, just
  captured — see `BACKLOG.md`'s Longer-term/strategic section), and a
  backlog item to standardize/simplify the MCP server's tool surface
  (grown ad hoc, real parameter-shape inconsistencies found while fixing
  the attribution gap above).

## What T4/T5 actually need

**Per the roster table's T1–T5 tagging**, T4 needs 3 unbuilt Management
agents (`Session Logger`, `Workflow Coordinator`, `Stuck Detector` — earn
their keep once a workflow is complex/long enough that ad-hoc `eventLogged`
calls aren't enough) and T5 needs the remaining 14 (all 9 Dev Advisors,
batched there since advisor consultation is judgment-based rather than
tier-gated and every domain has real material by T5; plus
`Dependency Resolver`, `OS Troubleshooter`, `Process Manager`, `Reporting`,
`Requirements Tracer` — infra/process-level agents that have never had a
real in-workflow trigger yet).

**Neither T4 nor T5 has a spec written yet.** `plans/step-1/testing-plan.md`
names them (T4 Simple SaaS App: signup/login, user dashboard, CRUD for user
data, API routes, multiple tables; T5 Community/Forum: auth, nested
posts/comments, user profiles, search, complex data relationships) but
`specs/` has no `tier-4-*`/`tier-5-*` directory yet — this is genuinely
step zero.

**Recommended approach, matching this project's own established
methodology** (memory: `feedback_agent_build_methodology.md` — "build
candidate agents proactively... once Project Manager can select/skip
steps, build the planned roster up front rather than waiting for
encountered need," the same choice already made for T3's 6 agents before
any T3 spec ran): build the 3 T4 agents and 14 T5 agents up front, extend
`website-workflow.md` with their trigger conditions, *then* write specs and
run them — not the other way around. Whether T4/T5 are new `tier-N`
directories under `specs/` the way T1–T3 are, or something structurally
different (a SaaS app / forum may not fit `website-workflow.md`'s
core/candidate step model as cleanly as a portfolio site did) is an open
design question worth settling before writing agent files, not after.

## Operational reminders for whoever picks this up

- **Archive `workspace/` via `container-tests/reset-workspace.sh` right
  after confirming a run's completion, not later** — got missed once this
  session (salt-and-ember sat live in `workspace/` well after completion,
  archived only when the user asked "I'm not seeing the run in
  autocatalysis-runs"). Do it as the very next action after confirming
  success.
- **Write `REPORT.md` for every T3+ run as part of closing it out**, not as
  an afterthought — also missed this session until the user asked ("what
  about the report?"). `../autocatalysis-runs/run-.../REPORT.md` is the
  expected artifact for a completed tier-validating run; the aldercrest one
  is the template to match.
- **`.claude-usage.json` can get silently clobbered** by a scratch
  `docker compose run` targeting the same live bind-mounted `/workspace` —
  happened once (marlowe-finch's cost/turn data was lost this way,
  narrative recovered from `.session-log.jsonl` instead, which wasn't
  affected). Don't run verification probes against the shared workspace
  while a real run's data still needs archiving; use an isolated scratch
  directory (established pattern this session, e.g. the resume-logic mock
  tests).
- **The Neon `template` branch must stay genuinely empty** — every
  isolated per-run branch copies from it. Nothing should ever migrate
  schema onto it directly.
- Cost/token accounting from a **resumed** session's raw stream is
  cumulative (confirmed on salt-and-ember: turn/cost figures grow
  monotonically across `--resume`, don't reset) — use the *last* `result`
  line in `.claude-usage.json` for a resumed run's true total, not a sum
  across attempts.
