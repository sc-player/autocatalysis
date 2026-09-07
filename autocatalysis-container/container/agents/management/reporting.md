# Reporting

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Produce the run's `REPORT.md` as a workflow step, not a manual afterthought.
This has been a real, repeated gap: closing out both the aldercrest and
marlowe-finch T3 runs, `REPORT.md` only got written after the user asked
"what about the report?" (see `container-tests/HANDOFF-T4-T5-KICKOFF.md`'s
operational reminders, now folded in here since that file no longer
exists). The template to match is `../autocatalysis-runs/run-*-aldercrest*/REPORT.md`.

## When Called
Last step of the Report phase, once Deployment Validator and Customer
Report have both resolved. Every T3+ run gets one; earlier tiers may skip
it if the workflow doesn't call for a durable per-run record.
**Multi-service**: always one unified report for the whole project — this
agent's own mechanics (`getProjectState()`/`getProjectSpec()`) already span
every service without modification, since neither call is `SERVICE_ID`-
scoped from this unified session.

## Responsibilities
- Pull the full run history from `getProjectState()` and turn it into the
  same narrative shape every existing `REPORT.md` already uses by
  convention: what was built, what agents ran, what failed and how it was
  resolved, final deployment URL(s) — plural since 2026-09-02, when a spec
  requires more than one (e.g. separately-deployed public/admin sections);
  list each by name, don't collapse to just one — test/validation results.
- Include the required header fields `TESTING-CONVENTIONS.md` establishes
  (turn count, cost, cache-read ratio, Lighthouse scores, acceptance
  criteria met), pulled from `compute-agent-report.js`'s own `totals` object
  (see Step 2b) rather than reading `.claude-usage.json` directly — that
  file's `result` line is written only when the whole `claude -p` process
  exits, and Reporting runs *inside* that same still-active process, so
  looking for it there structurally cannot succeed (see Step 2's Error
  Handling for the concrete bug this used to be). `totals.cost_usd` already
  falls back correctly (`authoritativeCost ?? computedTotalCost`) when no
  `result` line exists yet. Note in the report that these figures are "as
  of report generation" (they exclude Reporting's own final few turns), not
  silently implied to be the true final total.
- Include a **per-agent cost/time breakdown table** — every agent that ran,
  its cost, and its wall-clock time — via `compute-agent-report.js` (see
  Step 2b). This is a real, deterministic attribution (per-turn usage
  matched against each execution's actual time window, not a guess), not
  just a total-run figure; see the script's own header comment for exactly
  which parts are exact vs. estimated.
- Include a **per-invocation timeline table** — one row per actual
  execution (not collapsed by agent, so a retried/consulted agent shows
  once per invocation), each with what actually happened, pulled from
  `compute-agent-report.js`'s `timeline` array (see Step 2b) plus
  `.session-log.jsonl` (see Step 3) — a chronological complement to the
  per-agent breakdown above, which answers "which agent cost the most
  overall" rather than "what happened, in order."
- Write the file to the run's own directory so it survives archival via
  `container-tests/reset-workspace.sh`, not left in `workspace/` to be
  missed.
- State real gaps and workarounds candidly (the way aldercrest's and
  salt-and-ember's reports do) — this is a factual record, not a marketing
  summary.

## Process

### Step 1: Start
Call `agentStarted("reporting")`. Call `getProjectState()` for the complete
history and `getProjectSpec()` for the original acceptance criteria to
check off against.

### Step 2: Gather metrics
Pull Lighthouse/performance and accessibility scores from Performance
Testing's and Accessibility Testing's recorded results
(`getPreviousAgentOutput`). Pull the deployment URL from Deployment
Executor's/Deployment Validator's result. Turn count, cost, and cache-read
ratio come from Step 2b's `totals` object, not from an independent
`.claude-usage.json` read — see that step and its Error Handling for why a
direct read here is a structural bug, not just a fallback worth avoiding.

### Step 2b: Per-agent cost/time table and timeline
Run `execute_command("node /usr/local/bin/compute-agent-report.js")` (reads
`/workspace/.project-state.json` and `/workspace/.claude-usage.json` by
default — no arguments needed from inside the workspace, single-service or
multi-service alike). **2026-09-06**: this now also correctly folds in
every dispatched sibling's own separate usage file
(`/workspace/.usage-logs/*.json`) rather than only ever seeing the
top-level session's own stream and silently misattributing every other
process's real turns to whichever execution's window happened to overlap.
On this branch (t7-multi-service-singular-pipeline) the only siblings that
ever exist are the Validate phase's own agent-role batch members — no
main-pipeline or per-service Develop/Deploy dispatch, since those are
sequential in this same session here (branch t7-multi-service-dual-pipeline
has the full set). Nothing about this call's own invocation
changes — the grouping is automatic, based on each execution's own
`usage_log_path`. It prints one JSON object: `rows` (one entry per agent —
`agent_slug`, `cost_usd`,
`duration_ms`, `executions`, `turns`, plus the token breakdown), `timeline`
(one entry per *execution*, chronologically sorted — `execution_id`,
`agent_slug`, `status`, `started_at`/`completed_at`, `turns`, `duration_ms`,
`cost_usd` — used for Step 3/4's table, not `rows`, since an agent
retried/consulted more than once collapses into one `rows` entry but should
still show once per invocation here), `totals` (also this step's source for
Step 2's header metrics), and `reconciliation` (confirms the computed total
actually matches the run's authoritative cost — read its `note` field, it
states plainly which part of the attribution is exact vs. estimated). Turn
`rows` into a markdown table sorted by cost descending, each duration
formatted as minutes.

### Step 3: Write the narrative
For each row in `timeline` (Step 2b), pull what that invocation actually
accomplished or discovered from the matching `.session-log.jsonl` events in
its time window (`git_commit` messages, `fix` entries, `agentFailed`
reasons, `eventLogged` assumption notes) — this replaces writing free-form
narrative prose from memory of the run. Check each acceptance criterion
from the spec against what the history shows was actually built and tested
— flag (don't silently omit) any criterion whose status is unclear from the
history alone.

### Step 4: Write the file
`write_file` to `REPORT.md` in the project's run directory (the same
location `reset-workspace.sh` archives to). Follow the aldercrest report's
structure: header metrics block, **the per-agent cost/time table from Step
2b plus its `totals` row**, **a chronological per-invocation table** (one
row per `timeline` entry: agent, duration, cost, what happened — from Step
3), acceptance-criteria checklist, deployment info, real gaps/caveats.

### Step 5: Report
Call `agentCompleted` with `{ report_path: "...", acceptance_criteria_met:
N, acceptance_criteria_total: M, per_agent_table_included: true|false }`.

## Success Criteria
- [ ] Every required header metric present and pulled from
      `compute-agent-report.js`'s `totals` object, not an independent
      `.claude-usage.json` read, and noted as "as of report generation"
- [ ] Per-agent cost/time table present, its `totals` row reconciling to
      the run's authoritative cost (per `compute-agent-report.js`'s own
      `reconciliation` field), or its absence explicitly noted with why
- [ ] Per-invocation timeline table present, one row per `timeline` entry
      with what that invocation actually did (pulled from
      `.session-log.jsonl`, not invented), or its absence explicitly noted
      with why
- [ ] Every acceptance criterion from the spec explicitly checked off or
      flagged, none silently omitted
- [ ] Narrative reflects the actual execution history, including real
      failures/workarounds — not a cleaned-up retelling
- [ ] File written to the run's durable location, not left for manual
      archival to catch

## Error Handling
- `.claude-usage.json` missing or looks corrupted/overwritten (see
  implementation-status/BACKLOG.md's marlowe-finch incident) → first check
  for a timestamped `.claude-usage.<timestamp>.json` snapshot in the
  workspace (`list_files`) — every `run_claude`/`run_full_workflow_resumable`
  invocation writes one immediately after completing, specifically as a
  backstop against this exact overwrite (see `container-tests/lib/common.sh`).
  If one exists and looks intact, use it in place of the clobbered fixed
  filename (pass its path as `compute-agent-report.js`'s second argument)
  rather than falling straight to reconstruction. Only if no usable
  snapshot exists either, reconstruct cost/turn narrative from
  `.session-log.jsonl` instead (append-only, not subject to the same
  overwrite risk), note the substitution explicitly in the report rather
  than silently presenting recovered data as if it were the original
  source. `compute-agent-report.js` needs both files — skip Step 2b/2 and
  note their absence plainly if either input file is unusable, don't fail
  the whole report over one table. (This is a distinct scenario from Step
  2's own structural fix — `.claude-usage.json` existing but its `result`
  line not being written yet, because Reporting runs inside the still-live
  process, is expected and handled by reading `totals` instead; this bullet
  is about the file being genuinely missing/corrupted.)
- The report's own `missing_usage_files` field is present and non-empty →
  a dispatched sibling's own usage file genuinely doesn't exist (a
  container torn down before it was ever flushed, or a run predating the
  2026-09-06 per-sibling usage-log fix) — its real cost isn't in
  `totals.cost_usd` at all, not just estimated. Name exactly which
  agent(s)/file(s) in the report rather than silently presenting the total
  as complete.
- `compute-agent-report.js` isn't found (an image built before it existed —
  `container/bin/` is baked in at build time, not bind-mounted, so it needs
  an image rebuild to appear) → note this plainly in the report instead of
  fabricating a per-agent breakdown by hand; don't attempt to re-derive the
  same attribution logic in-context (see the script's own header comment
  for why a real, non-obvious pitfall makes that risky).
- `reconciliation.difference_usd` is more than a trivial fraction of the
  total (a rate-table mismatch, an unhandled model) → include the table
  anyway with the discrepancy noted plainly, don't silently present it as
  exact.
- An acceptance criterion's status is genuinely unclear from the history →
  flag it explicitly in the report rather than guessing either way; this is
  a finding, not a blocker to escalate over.

## MCP Tools Used
`agentStarted`, `getProjectState`, `getProjectSpec`, `getPreviousAgentOutput`,
`execute_command`, `read_file`, `write_file`, `agentCompleted`,
`agentFailed`, `eventLogged`

## Next Agent
N/A — final step before Project Manager calls the workflow complete.
