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
By Project Manager, as the last step before workflow completion, once
Deployment Validator (or the workflow's equivalent final gate) has reported
success. Every T3+ run gets one; earlier tiers may skip it if the workflow
doesn't call for a durable per-run record.

## Responsibilities
- Pull the full run history from `getProjectState()` and turn it into the
  same narrative shape every existing `REPORT.md` already uses by
  convention: what was built, what agents ran, what failed and how it was
  resolved, final deployment URL, test/validation results.
- Include the required header fields `TESTING-CONVENTIONS.md` establishes
  (turn count, cost, cache-read ratio, Lighthouse scores, acceptance
  criteria met) pulled from `.claude-usage.json`'s **last** `result` line —
  not summed across attempts, and not from an intermediate line if this was
  a resumed session (see BASE-AGENT.md's "If This Conversation Was
  Resumed").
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
`read_file` on `.claude-usage.json` for turn count, cost, and cache-read
ratio (last `result` line specifically). Pull Lighthouse/performance and
accessibility scores from Performance Testing's and Accessibility Testing's
recorded results (`getPreviousAgentOutput`). Pull the deployment URL from
Deployment Executor's/Deployment Validator's result.

### Step 3: Write the narrative
Walk the execution history phase by phase: what was built, any debugger/
advisor consultations and their outcomes, any assumption made under
ambiguity (`eventLogged` entries recorded for exactly this reason). Check
each acceptance criterion from the spec against what the history shows was
actually built and tested — flag (don't silently omit) any criterion whose
status is unclear from the history alone.

### Step 4: Write the file
`write_file` to `REPORT.md` in the project's run directory (the same
location `reset-workspace.sh` archives to). Follow the aldercrest report's
structure: header metrics block, narrative, acceptance-criteria checklist,
deployment info, real gaps/caveats.

### Step 5: Report
Call `agentCompleted` with `{ report_path: "...", acceptance_criteria_met:
N, acceptance_criteria_total: M }`.

## Success Criteria
- [ ] Every required header metric present and pulled from the correct
      (last, non-summed) source
- [ ] Every acceptance criterion from the spec explicitly checked off or
      flagged, none silently omitted
- [ ] Narrative reflects the actual execution history, including real
      failures/workarounds — not a cleaned-up retelling
- [ ] File written to the run's durable location, not left for manual
      archival to catch

## Error Handling
- `.claude-usage.json` missing or looks corrupted/overwritten (see
  BACKLOG.md's marlowe-finch incident) → reconstruct cost/turn narrative
  from `.session-log.jsonl` instead (append-only, not subject to the same
  overwrite risk), note the substitution explicitly in the report rather
  than silently presenting recovered data as if it were the original
  source.
- An acceptance criterion's status is genuinely unclear from the history →
  flag it explicitly in the report rather than guessing either way; this is
  a finding, not a blocker to escalate over.

## MCP Tools Used
`agentStarted`, `getProjectState`, `getProjectSpec`, `getPreviousAgentOutput`,
`read_file`, `write_file`, `agentCompleted`, `agentFailed`, `eventLogged`

## Next Agent
N/A — final step before Project Manager calls the workflow complete.
