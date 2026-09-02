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
//     { id, agent_slug, started_at, completed_at, called_by_execution_id }
//     -- see project-state-server.js's agentStarted/agentCompleted/agentFailed.
//   - .claude-usage.json: the full raw --output-format stream-json output
//     (NOT just the final `result` line) -- every `assistant`-type line
//     carries `timestamp` and `message.usage`.
//
// Method:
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
//      the same real run that every single `assistant` line has
//      `stop_reason: null` (none is a genuinely final snapshot) and the
//      max `output_tokens` seen on any individual line was 33, while the
//      run's real total was 161,692. Summing the per-line field
//      undercounts output by roughly two orders of magnitude. Instead:
//      compute exact prompt-side cost (input + cache read + cache write)
//      per execution from the reliable fields, take the true total output
//      tokens/cost from the authoritative `result` line, and allocate that
//      *only* proportionally to each execution's share of turns. This is
//      the one estimated component in an otherwise exact attribution --
//      flagged in the output so it's never mistaken for measured.
//   4. For each turn, attribution goes to the *innermost* execution window
//      (latest started_at among windows containing the turn's timestamp)
//      -- a turn inside a debugger's window attributes to the debugger,
//      not the step that called it, so nothing is double-counted between
//      a parent and its nested child.
//   5. A turn outside every execution's window (Project Manager's own
//      narration between steps) is bucketed as "project-manager
//      (coordination)".
//
// Usage: node compute-agent-report.js [project-state.json] [claude-usage.json]
// Defaults: /workspace/.project-state.json, /workspace/.claude-usage.json
// Output: a single JSON object on stdout (see buildReport's return shape).
// By construction, sum(rows[].cost_usd) === totals.cost_usd exactly (no
// rescale hack needed) -- the exact and estimated components are additive.
//
// KNOWN LIMITATION -- a resumed session (`run_full_workflow_resumable` in
// container-tests/lib/common.sh, after a rate-limit kill) can make
// `reconciliation.difference_usd` real and non-trivial (confirmed 2026-08-25
// on a real resumed run: computed exceeded authoritative by ~9%), while a
// non-resumed run's difference is negligible (~$0.001, an unattributed
// Haiku sliver -- confirmed on two other real runs). Deduping by
// `message.id` (see point 1) isn't enough to prevent over-counting across
// a resume boundary -- `request_id` was checked too and maps 1:1 with
// `message.id`, so it doesn't help distinguish a genuinely new turn from
// whatever the resumed process re-emits for the pre-kill portion of the
// conversation. Root cause not established (would need visibility into
// Claude Code's own resume/replay internals this script doesn't have) --
// documented here rather than guessed at. The `reconciliation` field exists
// specifically to surface this rather than hide it; Reporting's own
// instructions are to include the table with the discrepancy noted plainly
// when this happens, not to suppress or silently trust it.

const fs = require("fs");

const STATE_PATH = process.argv[2] || "/workspace/.project-state.json";
const USAGE_PATH = process.argv[3] || "/workspace/.claude-usage.json";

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

function buildReport() {
  const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  const usageLines = readJsonl(USAGE_PATH);
  const assistantTurns = dedupeAssistantTurns(usageLines);

  const executions = (state.executions || []).map((e) => ({
    ...e,
    started_ms: Date.parse(e.started_at),
    // An execution never marked complete/failed (a run killed mid-step)
    // has no completed_at -- treat "now" as its end so its turns still
    // attribute somewhere instead of being silently dropped.
    completed_ms: e.completed_at ? Date.parse(e.completed_at) : Date.now(),
  }));

  const resultLine = usageLines.filter((l) => l.type === "result").pop();
  const authoritativeCost = resultLine ? resultLine.total_cost_usd : null;
  const authoritativeOutputTokens = resultLine ? resultLine.usage.output_tokens || 0 : 0;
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

    // Innermost matching window: among executions whose span contains ts,
    // the one with the latest started_at -- see module docstring point 4.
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

  // Per-execution cost/time metrics, shared by both the aggregated `rows`
  // below and the chronological `timeline` -- computed once per execution so
  // the two outputs can't drift against each other.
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

  // Group by agent_slug (an agent retried/consulted more than once in this
  // run collapses into one row).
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

  // One entry per *execution* (not collapsed by agent_slug the way `rows`
  // is above -- an agent retried/consulted more than once in this run gets
  // one timeline row each time), sorted chronologically. Reuses the same
  // per-execution metrics computed for `rows`, adds no new attribution
  // logic of its own.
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
    });
  }
  timeline.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));

  const coord = buckets.get(COORD_KEY);
  if (coord && coord.turns > 0) {
    addRow("project-manager (coordination)", null, coord);
  }

  const rowList = Array.from(rows.values()).sort((a, b) => b.cost_usd - a.cost_usd);
  const computedTotalCost = rowList.reduce((s, r) => s + r.cost_usd, 0);

  const totals = {
    cost_usd: authoritativeCost ?? computedTotalCost,
    duration_ms: rowList.reduce((s, r) => s + r.duration_ms, 0),
    input_tokens: rowList.reduce((s, r) => s + r.input_tokens, 0),
    output_tokens: authoritativeOutputTokens,
    cache_read_tokens: rowList.reduce((s, r) => s + r.cache_read_tokens, 0),
    cache_write_tokens: rowList.reduce((s, r) => s + r.cache_write_tokens, 0),
    num_turns: resultLine ? resultLine.num_turns : null,
  };

  return {
    rows: rowList,
    timeline,
    totals,
    reconciliation: (() => {
      const diff = authoritativeCost != null ? computedTotalCost - authoritativeCost : null;
      const pctOff = diff != null && authoritativeCost ? Math.abs(diff) / authoritativeCost : null;
      const base =
        "cost_usd per row = exact prompt-side cost (input + cache read + cache write, reconciles to the token against result.usage on a non-resumed run) + an ESTIMATED output-side cost (authoritative total output tokens allocated proportionally by each row's share of turns, since per-turn output_tokens in the stream is not reliably final -- see script header). Only the output component is an estimate.";
      const flag =
        pctOff != null && pctOff > 0.02
          ? ` FLAGGED: computed total is off by ${(pctOff * 100).toFixed(1)}% -- if this run was resumed (--resume after a rate-limit kill), this matches a known, undiagnosed limitation (see script header's "KNOWN LIMITATION"); trust totals.cost_usd (the authoritative figure) over any individual row on this run, and say so in the report.`
          : "";
      return {
        authoritative_total_cost_usd: authoritativeCost,
        computed_total_cost_usd: computedTotalCost,
        difference_usd: diff,
        pct_off: pctOff,
        note: base + flag,
      };
    })(),
  };
}

const report = buildReport();
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
