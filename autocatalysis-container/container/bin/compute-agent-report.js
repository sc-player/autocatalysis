#!/usr/bin/env node
// Attributes real cost and wall-clock time to each agent execution in a
// workflow run, for the Reporting agent (see /agents/management/reporting.md).
//
// Why this exists as a script instead of Reporting deriving it in-context
// each run: the attribution requires (a) matching thousands of per-turn
// usage records against execution time windows, (b) handling nested
// executions (a debugger called mid-step) without double-counting, and
// (c) per-token-type pricing math -- with a real, non-obvious pitfall in
// step (a) (see "Why output tokens are estimated, not summed" below) that
// a script gets right once and an LLM re-deriving the same logic from a
// prose description each run could easily get wrong differently each time.
//
// Inputs:
//   - .project-state.json: has `executions[]`, each with
//     { id, agent_slug, started_at, completed_at, called_by_execution_id,
//       usage_log_path } -- see project-state-server.js's agentStarted.
//   - the DEFAULT usage file (the top-level session's own
//     .claude-usage.json), plus, per `usage_log_path`, every OTHER file a
//     dispatched sibling process wrote its own raw
//     --output-format stream-json output to (see
//     skills/parallel-agent-dispatch.md's Step 1 and
//     project-manager.md's Step 3) -- every `assistant`-type line in any
//     of these carries `timestamp` and `message.usage`.
//
// Multi-process attribution (2026-09-06, replaces the single-file version):
// a multi-service/dispatched run has SEVERAL genuinely separate `claude -p`
// processes running concurrently (the top-level session, a dispatched
// main-pipeline, N per-service Develop/Deploy siblings, M validation-batch
// agent-role siblings) -- each with its OWN separate token stream. The
// original version of this script only ever read ONE usage file and matched
// EVERY execution in .project-state.json against it, which is silently
// wrong the instant more than one process is actually running: turns from
// whichever process the file *actually* belongs to get misattributed to
// any OTHER execution (a different process entirely) whose time window
// happens to overlap. Confirmed live 2026-09-05 (quickdesk v2 run): every
// dispatched sibling's own real usage was unrecoverable (written to /tmp,
// lost on container teardown), and the top-level session's own substantive
// investigative turns (e.g. a multi-command process/log inspection during
// a check-in) got attributed to whichever sibling execution happened to be
// open at that moment, producing numbers that looked like real per-agent
// costs but were actually measuring the top-level session's own
// coordination overhead.
//
// The fix: `usage_log_path` on each execution says exactly which physical
// file that execution's real turns live in (set once, automatically, via
// the `USAGE_LOG_PATH` env var on that process's own MCP server -- see
// project-state-server.js's "Usage-log attribution" section). This script
// groups executions by `usage_log_path` (falling back to the DEFAULT usage
// file for any execution with none set -- every non-dispatched run, and
// any execution recorded before this feature existed), then runs the
// original, already-correct single-stream algorithm once per group,
// against ONLY that group's own file and ONLY that group's own executions,
// and merges the results. Within one group, the original method's
// correctness is unchanged -- this only fixes the boundary between groups.
//
// Method (per group, unchanged from the original single-file version):
//   1. The stream re-emits the same logical turn multiple times as content
//      blocks arrive (thinking/text/tool_use deltas each carry a full copy
//      of the message). Dedupe by `message.id`, keeping the last copy.
//   2. Even after dedup, per-line `usage.input_tokens` /
//      `cache_read_input_tokens` / `cache_creation_input_tokens` are
//      reliable -- confirmed on a real run where deduped per-line sums
//      matched the run's authoritative `result.usage` totals exactly, to
//      the token. These are fixed at request start and don't change as
//      generation streams, so they attribute cleanly per turn.
//   3. **`usage.output_tokens` per line is NOT reliable** -- confirmed on
//      a real run that every single `assistant` line has `stop_reason:
//      null` (none is a genuinely final snapshot) and the max
//      `output_tokens` seen on any individual line was 33, while the run's
//      real total was 161,692. Summing the per-line field undercounts
//      output by roughly two orders of magnitude. Instead: compute exact
//      prompt-side cost (input + cache read + cache write) per execution
//      from the reliable fields, take the true total output tokens/cost
//      from the group's own authoritative `result` line(s), and allocate
//      that *only* proportionally to each execution's share of turns
//      within that same group. This is the one estimated component in an
//      otherwise exact attribution -- flagged in the output so it's never
//      mistaken for measured.
//   4. For each turn, attribution goes to the *innermost* execution window
//      within the SAME group (latest started_at among that group's own
//      windows containing the turn's timestamp) -- a turn inside a
//      debugger's window attributes to the debugger, not the step that
//      called it, so nothing is double-counted between a parent and its
//      nested child. A turn matching no window in its own group is that
//      group's own coordination bucket.
//   5. **A group's own authoritative cost/output-tokens sums EVERY
//      `result`-type line found in its file, not just the last one**
//      (2026-09-06 fix) -- a resumed session appends each retry attempt's
//      own final `result` line to the same file (see
//      `run_full_workflow_resumable` in container-tests/lib/common.sh),
//      and taking only the last one silently drops every earlier attempt's
//      real, already-spent cost. Confirmed live 2026-09-05: a 3-attempt
//      run's own top-level file had 3 `result` lines; the pre-fix version
//      of this script reported only the final attempt's ~$4.26 as the
//      run's total, silently dropping the ~$4.60 spent across the first
//      two attempts before their own rate-limit kills.
//
// Usage: node compute-agent-report.js [project-state.json] [default-usage.json]
// Defaults: /workspace/.project-state.json, /workspace/.claude-usage.json
// Output: a single JSON object on stdout (see buildReport's return shape).
//
// KNOWN LIMITATION, narrower than before this fix but not eliminated --
// WITHIN one group (one real process, possibly resumed via `--resume`
// several times into the SAME file), a resumed session's own re-emitted
// pre-kill turns can still inflate that group's own computed total by a
// small amount (confirmed 2026-08-25 on a real single-resume run: ~9% over
// the authoritative figure for that one file). Root cause not established
// (would need visibility into Claude Code's own resume/replay internals
// this script doesn't have). Each group's own `reconciliation`-relevant
// discrepancy is folded into the overall `reconciliation` field rather than
// hidden -- trust `totals.cost_usd` (summed from every group's own
// authoritative result lines) over the computed total when they disagree.

const fs = require("fs");

const STATE_PATH = process.argv[2] || "/workspace/.project-state.json";
const DEFAULT_USAGE_PATH = process.argv[3] || "/workspace/.claude-usage.json";

// $ per million tokens, prompt-side only (output handled separately -- see
// module docstring point 3). Cache-write/cache-read multipliers (2x base
// input for a 1h cache write, 1.25x for 5m, 0.1x for a cache read) were
// verified against a real run's authoritative totals for claude-sonnet-5
// (see implementation-status/CHANGELOG.md, 2026-08-24/25) and match Anthropic's
// documented pricing structure -- applied here to other models as the same
// documented ratio, not independently re-verified per model. Keep the base
// input/output rates in sync with the claude-api skill's pricing table.
const MODEL_RATES = {
  "claude-sonnet-5": { input: 2.0, output: 10.0, cacheWrite1h: 4.0, cacheWrite5m: 2.5, cacheRead: 0.2 },
  "claude-opus-5": { input: 5.0, output: 25.0, cacheWrite1h: 10.0, cacheWrite5m: 6.25, cacheRead: 0.5 },
  "claude-haiku-4-5": { input: 1.0, output: 5.0, cacheWrite1h: 2.0, cacheWrite5m: 1.25, cacheRead: 0.1 },
  "claude-haiku-4-5-20251001": { input: 1.0, output: 5.0, cacheWrite1h: 2.0, cacheWrite5m: 1.25, cacheRead: 0.1 },
};
const DEFAULT_RATE = MODEL_RATES["claude-sonnet-5"];

function readJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter((l) => l.trim());
  const out = [];
  for (const line of lines) {
    try {
      out.push(JSON.parse(line));
    } catch {
      // Skip a malformed line rather than aborting the whole report over one
      // truncated write (e.g. a container killed mid-flush).
    }
  }
  return out;
}

// Prompt-side cost only -- see module docstring point 3 for why output is
// deliberately excluded here and handled as a separate, allocated total.
function promptCostUsd(usage, model) {
  const rate = MODEL_RATES[model] || DEFAULT_RATE;
  const cache = usage.cache_creation || {};
  const write1h = cache.ephemeral_1h_input_tokens || 0;
  const write5m = cache.ephemeral_5m_input_tokens || 0;
  // Fallback for a stream shape with only the flat field, no breakdown --
  // treat as 5m (the shorter, cheaper default TTL) so an unknown split
  // under-attributes rather than over-attributes cost.
  const writeFallback = write1h === 0 && write5m === 0 ? usage.cache_creation_input_tokens || 0 : 0;

  return (
    ((usage.input_tokens || 0) * rate.input +
      write1h * rate.cacheWrite1h +
      (write5m + writeFallback) * rate.cacheWrite5m +
      (usage.cache_read_input_tokens || 0) * rate.cacheRead) /
    1e6
  );
}

function outputRateFor(model) {
  return (MODEL_RATES[model] || DEFAULT_RATE).output;
}

// See module docstring point 1.
function dedupeAssistantTurns(lines) {
  const lastById = new Map();
  const order = [];
  for (const line of lines) {
    if (line.type !== "assistant" || !line.message || !line.message.usage) continue;
    const id = line.message.id;
    if (!lastById.has(id)) order.push(id);
    lastById.set(id, line);
  }
  return order.map((id) => lastById.get(id));
}

// Process ONE group: a single physical usage file plus exactly the
// executions known (via usage_log_path) to have actually run inside it.
// Identical method to the original single-file script -- see module
// docstring. Returns null if the file doesn't exist (caller decides
// whether that's worth flagging).
function processGroup(usagePath, groupExecutions) {
  if (!fs.existsSync(usagePath)) return null;

  const usageLines = readJsonl(usagePath);
  const assistantTurns = dedupeAssistantTurns(usageLines);

  const executions = groupExecutions.map((e) => ({
    ...e,
    started_ms: Date.parse(e.started_at),
    // An execution never marked complete/failed (a run killed mid-step)
    // has no completed_at -- treat "now" as its end so its turns still
    // attribute somewhere instead of being silently dropped.
    completed_ms: e.completed_at ? Date.parse(e.completed_at) : Date.now(),
  }));

  // Sum EVERY result line in this file, not just the last -- see module
  // docstring point 5.
  const resultLines = usageLines.filter((l) => l.type === "result");
  const authoritativeCost = resultLines.length
    ? resultLines.reduce((s, l) => s + (l.total_cost_usd || 0), 0)
    : null;
  const authoritativeOutputTokens = resultLines.reduce((s, l) => s + ((l.usage && l.usage.output_tokens) || 0), 0);
  const totalNumTurns = resultLines.reduce((s, l) => s + (l.num_turns || 0), 0);
  const primaryModel =
    (assistantTurns.length && assistantTurns[assistantTurns.length - 1].message.model) || "claude-sonnet-5";

  const buckets = new Map();
  const COORD_KEY = "__coordination__";
  function bucket(key) {
    if (!buckets.has(key)) {
      buckets.set(key, { input_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, prompt_cost_usd: 0, turns: 0 });
    }
    return buckets.get(key);
  }

  for (const line of assistantTurns) {
    const ts = Date.parse(line.timestamp);
    const usage = line.message.usage;
    const model = line.message.model;

    // Innermost matching window, within THIS group only -- see module
    // docstring point 4.
    let owner = null;
    for (const e of executions) {
      if (ts >= e.started_ms && ts <= e.completed_ms) {
        if (!owner || e.started_ms > owner.started_ms) owner = e;
      }
    }
    const key = owner ? owner.id : COORD_KEY;
    const b = bucket(key);
    b.input_tokens += usage.input_tokens || 0;
    b.cache_read_tokens += usage.cache_read_input_tokens || 0;
    const cache = usage.cache_creation || {};
    b.cache_write_tokens +=
      (cache.ephemeral_1h_input_tokens || 0) + (cache.ephemeral_5m_input_tokens || 0) ||
      usage.cache_creation_input_tokens ||
      0;
    b.prompt_cost_usd += promptCostUsd(usage, model);
    b.turns += 1;
  }

  const totalTurns = Array.from(buckets.values()).reduce((s, b) => s + b.turns, 0) || 1;
  const outputRate = outputRateFor(primaryModel);

  // Exclusive duration per execution: its own span minus every direct
  // child's span -- so summed durations equal total elapsed time, not an
  // inflated double-counted figure (see module docstring point 4).
  const childSpanMs = new Map();
  for (const e of executions) {
    if (e.called_by_execution_id != null) {
      const span = Math.max(0, e.completed_ms - e.started_ms);
      childSpanMs.set(e.called_by_execution_id, (childSpanMs.get(e.called_by_execution_id) || 0) + span);
    }
  }

  function execMetrics(e, b) {
    const turnShare = b.turns / totalTurns;
    const outputTokensEst = authoritativeOutputTokens * turnShare;
    const outputCostEst = (outputTokensEst * outputRate) / 1e6;
    const ownSpanMs = e
      ? Math.max(0, Math.max(0, e.completed_ms - e.started_ms) - (childSpanMs.get(e.id) || 0))
      : 0;
    return {
      turns: b.turns,
      duration_ms: ownSpanMs,
      input_tokens: b.input_tokens,
      output_tokens_est: outputTokensEst,
      cache_read_tokens: b.cache_read_tokens,
      cache_write_tokens: b.cache_write_tokens,
      prompt_cost_usd: b.prompt_cost_usd,
      output_cost_usd_est: outputCostEst,
      cost_usd: b.prompt_cost_usd + outputCostEst,
    };
  }

  const rows = new Map();
  function addRow(agentSlug, e, b) {
    if (!rows.has(agentSlug)) {
      rows.set(agentSlug, {
        agent_slug: agentSlug,
        executions: 0,
        turns: 0,
        duration_ms: 0,
        input_tokens: 0,
        output_tokens_est: 0,
        cache_read_tokens: 0,
        cache_write_tokens: 0,
        prompt_cost_usd: 0,
        output_cost_usd_est: 0,
        cost_usd: 0,
        statuses: [],
      });
    }
    const r = rows.get(agentSlug);
    const m = execMetrics(e, b);

    r.executions += e ? 1 : 0;
    r.turns += m.turns;
    if (e) {
      r.duration_ms += m.duration_ms;
      r.statuses.push(e.status);
    }
    r.input_tokens += m.input_tokens;
    r.output_tokens_est += m.output_tokens_est;
    r.cache_read_tokens += m.cache_read_tokens;
    r.cache_write_tokens += m.cache_write_tokens;
    r.prompt_cost_usd += m.prompt_cost_usd;
    r.output_cost_usd_est += m.output_cost_usd_est;
    r.cost_usd += m.cost_usd;
  }

  const timeline = [];
  for (const e of executions) {
    const b = buckets.get(e.id) || { input_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, prompt_cost_usd: 0, turns: 0 };
    const m = execMetrics(e, b);
    addRow(e.agent_slug, e, b);
    timeline.push({
      execution_id: e.id,
      agent_slug: e.agent_slug,
      called_by_execution_id: e.called_by_execution_id ?? null,
      status: e.status,
      started_at: e.started_at,
      completed_at: e.completed_at ?? null,
      turns: m.turns,
      duration_ms: m.duration_ms,
      cost_usd: m.cost_usd,
      usage_log_path: usagePath,
    });
  }

  const coord = buckets.get(COORD_KEY);
  if (coord && coord.turns > 0) {
    // Labeled by file, not a hardcoded agent name -- a coordination bucket
    // can belong to Project Manager's own session, a dispatched
    // main-pipeline, or any other coordinator-shaped process, and the
    // filename already says which (see project-state-server.js's own
    // agent_slug convention note in BASE-AGENT.md).
    addRow(`(coordination: ${usagePath})`, null, coord);
  }

  const rowList = Array.from(rows.values());
  const computedTotalCost = rowList.reduce((s, r) => s + r.cost_usd, 0);

  return {
    rows: rowList,
    timeline,
    authoritativeCost,
    computedTotalCost,
    authoritativeOutputTokens,
    totalNumTurns,
    resultLineCount: resultLines.length,
  };
}

function buildReport() {
  const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  const allExecutions = state.executions || [];

  // Group by usage_log_path -- falls back to DEFAULT_USAGE_PATH for any
  // execution with none set (every non-dispatched run, and any execution
  // recorded before this feature existed). See module docstring for why
  // this grouping is the actual fix.
  const groups = new Map();
  for (const e of allExecutions) {
    const key = e.usage_log_path || DEFAULT_USAGE_PATH;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  // Always process the default path even if no execution explicitly named
  // it -- a non-dispatched single-session run's own coordination turns
  // (no matching execution at all) still need a group to bucket into.
  if (!groups.has(DEFAULT_USAGE_PATH)) groups.set(DEFAULT_USAGE_PATH, []);

  const mergedRows = new Map();
  function mergeRow(row) {
    if (!mergedRows.has(row.agent_slug)) {
      mergedRows.set(row.agent_slug, { ...row, statuses: [...row.statuses] });
      return;
    }
    const m = mergedRows.get(row.agent_slug);
    m.executions += row.executions;
    m.turns += row.turns;
    m.duration_ms += row.duration_ms;
    m.input_tokens += row.input_tokens;
    m.output_tokens_est += row.output_tokens_est;
    m.cache_read_tokens += row.cache_read_tokens;
    m.cache_write_tokens += row.cache_write_tokens;
    m.prompt_cost_usd += row.prompt_cost_usd;
    m.output_cost_usd_est += row.output_cost_usd_est;
    m.cost_usd += row.cost_usd;
    m.statuses.push(...row.statuses);
  }

  const mergedTimeline = [];
  let totalAuthoritativeCost = 0;
  let totalComputedCost = 0;
  let totalAuthoritativeOutputTokens = 0;
  let totalNumTurns = 0;
  const missingUsageFiles = [];
  const groupsProcessed = [];

  for (const [usagePath, execs] of groups) {
    const g = processGroup(usagePath, execs);
    if (!g) {
      if (execs.length > 0) {
        missingUsageFiles.push({
          usage_log_path: usagePath,
          affected_executions: execs.length,
          agent_slugs: [...new Set(execs.map((e) => e.agent_slug))],
        });
      }
      continue;
    }
    for (const row of g.rows) mergeRow(row);
    mergedTimeline.push(...g.timeline);
    totalAuthoritativeCost += g.authoritativeCost ?? g.computedTotalCost;
    totalComputedCost += g.computedTotalCost;
    totalAuthoritativeOutputTokens += g.authoritativeOutputTokens;
    totalNumTurns += g.totalNumTurns;
    groupsProcessed.push({ usage_log_path: usagePath, executions: execs.length, result_lines: g.resultLineCount });
  }

  mergedTimeline.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const rowList = Array.from(mergedRows.values()).sort((a, b) => b.cost_usd - a.cost_usd);

  const totals = {
    cost_usd: totalAuthoritativeCost || totalComputedCost,
    duration_ms: rowList.reduce((s, r) => s + r.duration_ms, 0),
    input_tokens: rowList.reduce((s, r) => s + r.input_tokens, 0),
    output_tokens: totalAuthoritativeOutputTokens,
    cache_read_tokens: rowList.reduce((s, r) => s + r.cache_read_tokens, 0),
    cache_write_tokens: rowList.reduce((s, r) => s + r.cache_write_tokens, 0),
    num_turns: totalNumTurns || null,
  };

  return {
    rows: rowList,
    timeline: mergedTimeline,
    totals,
    groups_processed: groupsProcessed,
    missing_usage_files: missingUsageFiles.length
      ? missingUsageFiles
      : undefined,
    reconciliation: (() => {
      const diff = totalAuthoritativeCost ? totalComputedCost - totalAuthoritativeCost : null;
      const pctOff = diff != null && totalAuthoritativeCost ? Math.abs(diff) / totalAuthoritativeCost : null;
      const base =
        "cost_usd per row = exact prompt-side cost (input + cache read + cache write) + an ESTIMATED output-side cost (each group's own authoritative output tokens allocated proportionally by turn share within that group, since per-turn output_tokens in the stream is not reliably final -- see script header). totals.cost_usd sums every processed group's own authoritative result line(s). Only the output component is an estimate.";
      const flag =
        pctOff != null && pctOff > 0.02
          ? ` FLAGGED: computed total is off by ${(pctOff * 100).toFixed(1)}% -- if any group's own file reflects a resumed session (--resume after a rate-limit kill), this matches a known, narrower-than-before limitation (see script header's "KNOWN LIMITATION"); trust totals.cost_usd over any individual row when this happens, and say so in the report.`
          : "";
      const missingNote = missingUsageFiles.length
        ? ` ${missingUsageFiles.reduce((s, m) => s + m.affected_executions, 0)} execution(s) across ${missingUsageFiles.length} file(s) have no recoverable usage data at all (their usage_log_path's own file doesn't exist) -- their real cost is NOT included in totals.cost_usd. See missing_usage_files for exactly which agents/files.`
        : "";
      return {
        authoritative_total_cost_usd: totalAuthoritativeCost || null,
        computed_total_cost_usd: totalComputedCost,
        difference_usd: diff,
        pct_off: pctOff,
        note: base + flag + missingNote,
      };
    })(),
  };
}

const report = buildReport();
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
