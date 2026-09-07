#!/usr/bin/env node
/**
 * Autocatalysis — local MCP server (stdio transport, local-file state).
 *
 * Implements a 14-tool event-driven surface (4 event tools, 3 context tools,
 * 6 file/process-op tools, plus `requestEscalation`) against local JSON
 * files. A
 * future cloud deployment can keep the same tool contract and swap only what
 * each event-tool handler does internally (e.g. also call a remote API),
 * without agents needing to change. See ../README.md ("Design notes").
 *
 * `progressUpdated` (a "customer-visible progress" snapshot tool) was
 * removed 2026-09-02 -- it wrote to a `state.progress` field nothing in
 * Phase 1 ever read (no consumer exists until Phase 3's customer-facing
 * UI), while agents were already using `eventLogged`/`git_commit` for the
 * live-monitoring need it was mistaken for. See
 * `implementation-status/BACKLOG.md` for the full reasoning.
 *
 * State files (both under WORKSPACE_DIR, default /workspace):
 *   .spec.json            - project specification (written before container start)
 *   .project-state.json   - status and execution history
 *   .session-log.jsonl     - append-only event log, one JSON object per line
 *
 * Multi-service builds (2026-09-03, see implementation-status/BACKLOG.md's
 * "True concurrent multi-deployment/microservices support"): a per-service
 * sibling `claude` session gets its own copy of this server launched with
 * a SERVICE_ID env var (see the "Multi-service scoping" section below).
 * State files above stay at the true WORKSPACE_DIR root, shared across
 * every service's own server process; file/command operations and
 * git_commit staging scope to that one service's own subtree instead. A
 * session with no SERVICE_ID (every existing single-service run, plus the
 * top-level management-pipeline session) sees byte-identical behavior to
 * before this existed.
 *
 * Runtime-verified against @modelcontextprotocol/sdk 1.30.0 — see
 * ../container-tests/mcp/smoke-test.mjs and ../implementation-status/CHANGELOG.md.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { promises as fs } from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";

const execAsync = promisify(exec);

const WORKSPACE_DIR = process.env.WORKSPACE_DIR || "/workspace";
const SPEC_PATH = path.join(WORKSPACE_DIR, ".spec.json");
const STATE_PATH = path.join(WORKSPACE_DIR, ".project-state.json");
const LOG_PATH = path.join(WORKSPACE_DIR, ".session-log.jsonl");

// ---------------------------------------------------------------------------
// Multi-service scoping
// ---------------------------------------------------------------------------
//
// SERVICE_ID is set (via a per-service temp mcp-config, see
// skills/parallel-agent-dispatch.md's per-service-sequence member shape)
// only for a sibling session that's building ONE service of a
// multi-service spec.
// WORKSPACE_DIR keeps meaning "the repo root" everywhere -- state files
// above stay there, shared across every service's own server process (they
// need to be: one unified .session-log.jsonl/.project-state.json for the
// whole run, not N disconnected histories). BUILD_DIR is what actually
// changes per service: the base directory file/command operations resolve
// against, so an existing agent file's own `write_file("app/...")` or
// `execute_command("npm install")` call lands inside that service's own
// `services/<id>/` subtree of the one shared git repo, without that agent
// file ever needing to know `services/` prefixing exists. Unset SERVICE_ID
// (every single-service run, and the top-level management-pipeline
// session, which is never itself service-scoped) makes BUILD_DIR ===
// WORKSPACE_DIR -- identical to this file's behavior before SERVICE_ID
// existed.
const SERVICE_ID = process.env.SERVICE_ID || null;
const BUILD_DIR = SERVICE_ID ? path.join(WORKSPACE_DIR, "services", SERVICE_ID) : WORKSPACE_DIR;

// ---------------------------------------------------------------------------
// Usage-log attribution (2026-09-06)
// ---------------------------------------------------------------------------
//
// Every dispatched sibling process (main-pipeline, each parallel-agent-
// dispatch.md instance) writes its own raw --output-format stream-json
// output to its own file, per skills/parallel-agent-dispatch.md's Step 1 --
// but nothing previously recorded WHICH file a given execution's real usage
// data actually lives in, so compute-agent-report.js could only ever see
// whichever ONE file it was pointed at (in practice, the top-level session's
// own /workspace/.claude-usage.json) and had no way to know that most
// executions' real turns lived in a completely different, separate
// process's own stream. Confirmed live 2026-09-05 (quickdesk v2 run): every
// dispatched sibling's own tokens were unrecoverable, and the top-level
// session's own unrelated coordination turns got misattributed to whichever
// sibling execution happened to be open at the time -- see
// implementation-status/BACKLOG.md.
//
// USAGE_LOG_PATH, set via the same per-dispatch temp mcp-config mechanism as
// SERVICE_ID, is stamped onto every execution this server process ever
// records -- so compute-agent-report.js can group executions by which
// physical file their real turns are actually in, and run its existing
// per-stream attribution algorithm once per group instead of once globally
// across processes that never shared a stream. Unset (every non-dispatched
// session, and any session predating this) means "no separate file was
// created for this process" -- compute-agent-report.js falls back to its
// prior single-file behavior in that case, unchanged.
const USAGE_LOG_PATH = process.env.USAGE_LOG_PATH || null;

// ---------------------------------------------------------------------------
// Cross-process lock
// ---------------------------------------------------------------------------
//
// Each `claude` session spawns its OWN copy of this server (stdio transport,
// one child process per session) -- so there is no shared JS memory to
// queue inside; an in-process mutex would do nothing to stop two separate
// server processes from racing on the same .project-state.json /
// .session-log.jsonl files. This has to be a cross-process lock, using the
// one thing every server process actually shares: the filesystem.
//
// Confirmed as a real, severe bug before this fix (not a theoretical one) --
// see container-tests/mcp/concurrency-stress-test.mjs: two server processes
// firing 25 concurrent agentStarted/agentCompleted/eventLogged calls each
// against the same workspace lost 49 of 50 executions almost every run
// (every reader saw the same stale state before any writer's save landed,
// so the last writer to save simply clobbered the other 49's work) and
// occasionally dropped .session-log.jsonl lines too, per this project's own
// "wait for the real case, then fix it with evidence" discipline
// (implementation-status/BACKLOG.md, "Management thread/session
// separation").
//
// Every handler below that does a read-modify-write on .project-state.json,
// or appends to .session-log.jsonl, acquires this same single lock for its
// whole critical section -- one lock covering both files, not two, since
// call volume here is low (a handful of calls a minute per agent) and one
// lock removes any chance of the two locks getting out of lock-step with
// each other. This does NOT make it safe for two agents to concurrently
// edit the same project source files or both `git commit` the same working
// tree expecting clean attribution -- that's a separate, harder workspace-
// isolation problem this doesn't touch.
const LOCK_PATH = path.join(WORKSPACE_DIR, ".mcp-server.lock");
const LOCK_RETRY_MS = 25;
// Generous relative to the real critical-section cost (serializing/parsing
// a small JSON object and writing it -- low milliseconds), but short enough
// that a crashed holder (a killed container, an OOM) can't deadlock every
// future call indefinitely -- same "a hang is worse than a failure"
// reasoning as BASE-AGENT.md's "Avoiding Unrecoverable Hangs".
const LOCK_STALE_MS = 10_000;

// Windows (this project's actual dev host, and /workspace is a Windows
// bind mount even from inside the Linux container via Docker Desktop) can
// transiently fail a rename/unlink onto a just-written/just-closed file
// with EPERM/EBUSY, purely from OS-level handle-release timing -- not a
// logic bug, a well-known Node-on-Windows gotcha (the same reason tools
// like webpack ship `graceful-fs`). Confirmed live here too: even with the
// lock above correctly serializing every caller, concurrency-stress-test.mjs
// still hit an occasional EPERM on rename and a dropped log line under
// load, on every unpatched attempt, until every rename/unlink got this
// retry. Retrying a handful of times with a short backoff is the standard
// mitigation -- it does nothing on a real POSIX filesystem where this
// mostly doesn't happen (the retry loop just succeeds on its first attempt
// every time), so this is safe to apply unconditionally rather than trying
// to detect the platform.
async function retryTransientFsOp(fn, { attempts = 5, delayMs = 20 } = {}) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      const transient = err.code === "EPERM" || err.code === "EBUSY";
      if (!transient || i === attempts - 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function acquireLock() {
  while (true) {
    try {
      const handle = await fs.open(LOCK_PATH, "wx"); // atomic exclusive create; EEXIST if already locked
      await handle.close();
      return;
    } catch (err) {
      // Windows can throw EPERM here instead of EEXIST when the lock file
      // already exists (a known Node-on-Windows quirk with exclusive
      // create -- CreateFileW/CREATE_NEW returning ACCESS_DENIED rather
      // than FILE_EXISTS in this situation). Confirmed live: this was the
      // actual root cause of the stress test's remaining flakiness, not a
      // logic race -- every "EPERM: operation not permitted, open
      // '.mcp-server.lock'" was this exact path throwing on a lock another
      // process legitimately already held, then propagating as a fatal
      // error instead of the retry this branch was supposed to trigger.
      // Treat both the same: someone else holds the lock, go around again.
      if (err.code !== "EEXIST" && err.code !== "EPERM") throw err;
      try {
        const stat = await fs.stat(LOCK_PATH);
        if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
          // Stale lock -- its holder almost certainly crashed rather than
          // still legitimately working (see LOCK_STALE_MS above). Reclaim
          // it and retry immediately rather than waiting out the backoff.
          await retryTransientFsOp(() => fs.unlink(LOCK_PATH)).catch(() => {});
          continue;
        }
      } catch {
        // Lock disappeared between the failed open and this stat -- the
        // holder just finished; loop around and try to acquire again.
      }
      await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
    }
  }
}

async function releaseLock() {
  await retryTransientFsOp(() => fs.unlink(LOCK_PATH)).catch(() => {});
}

async function withLock(fn) {
  await acquireLock();
  try {
    return await fn();
  } finally {
    await releaseLock();
  }
}

// ---------------------------------------------------------------------------
// State helpers
// ---------------------------------------------------------------------------

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === "ENOENT" && fallback !== undefined) return fallback;
    throw err;
  }
}

// Write-then-rename rather than a direct write -- `fs.rename` within the
// same directory is atomic, so a reader (getProjectState,
// getPreviousAgentOutput) can never observe a half-written file, even
// without itself holding the lock above. This protects readers on its own;
// it's the *mutators* racing each other on the read-modify-write sequence
// that still need withLock (a lost update isn't a torn write -- an atomic
// rename alone doesn't stop two writers from both reading the same stale
// state and one clobbering the other's saved result).
async function writeJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await retryTransientFsOp(() => fs.rename(tmpPath, filePath));
}

function emptyState() {
  const now = new Date().toISOString();
  return {
    projectId: process.env.PROJECT_ID || "local-project",
    status: "running",
    createdAt: now,
    startedAt: now,
    completedAt: null,
    executions: [],
    nextExecutionId: 1,
  };
}

async function loadState() {
  return readJson(STATE_PATH, emptyState());
}

async function saveState(state) {
  await writeJson(STATE_PATH, state);
}

async function appendLog(entry) {
  await fs.mkdir(path.dirname(LOG_PATH), { recursive: true });
  // service_id stamped centrally here (not at each call site) so every
  // log-producing tool -- eventLogged, agentStarted/agentCompleted/
  // agentFailed's own log lines, requestEscalation, set_env_var, git_commit
  // -- gets it for free. Useful for a human tailing .session-log.jsonl on a
  // multi-service run: the same agent_slug (e.g. "backend-developer") now
  // runs concurrently under different services, and this is what tells
  // those lines apart. null on every line for a single-service run, same
  // as before this field existed.
  const line = JSON.stringify({ timestamp: new Date().toISOString(), service_id: SERVICE_ID, ...entry });
  await retryTransientFsOp(() => fs.appendFile(LOG_PATH, line + "\n", "utf8"));
}

function resolveWorkspacePath(inputPath) {
  if (!inputPath) return BUILD_DIR;
  return path.isAbsolute(inputPath) ? inputPath : path.join(BUILD_DIR, inputPath);
}

function textResult(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: "text", text }] };
}

function errorResult(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

function findExecution(state, executionId) {
  return state.executions.find((e) => e.id === executionId);
}

// ---------------------------------------------------------------------------
// Server + tools
// ---------------------------------------------------------------------------

const server = new McpServer({ name: "project-state-server", version: "0.1.0" });

// Naming convention, audited and kept deliberately 2026-08-31 (see
// implementation-status/BACKLOG.md's MCP-server-standardization item):
// Context/Reporting tools below (getProjectSpec, agentStarted, eventLogged,
// requestEscalation, etc.) use camelCase, matching MCP's own verb-phrase
// tool-naming style. File operation tools (execute_command, read_file,
// git_commit, etc.) use snake_case, matching the shell/filesystem
// primitives they mirror. Kept as two conventions on purpose, not
// unified into one -- each half reads naturally in its own domain, and
// BASE-AGENT.md's own "Context" / "Reporting" / "File operations" section
// split already mirrors this exact boundary.

// --- Context tools -----------------------------------------------------------

server.tool(
  "getProjectSpec",
  "Returns the full project specification (requirements, acceptance criteria, design preferences).",
  {},
  async () => {
    const spec = await readJson(SPEC_PATH, null);
    if (!spec) return errorResult(`No project spec found at ${SPEC_PATH}`);
    // Multi-service scoping: a service-scoped session (SERVICE_ID set)
    // against a multi-service spec sees its own service's slice reshaped
    // into the same top-level shape every single-service spec already has
    // (requirements/acceptance_criteria at the top level) -- so no agent
    // file needs to learn a new schema, it just reads a scoped view of the
    // familiar one. project_id is suffixed per service so every existing
    // skill keyed only off getProjectSpec().project_id (vercel-project-
    // linking, neon-project-provisioning) gets per-service isolation for
    // free. Any other session (SERVICE_ID unset, or a non-multi-service
    // spec) sees the raw spec unchanged.
    if (SERVICE_ID && spec.project_type === "multi-service") {
      const service = (spec.services || []).find((s) => s.id === SERVICE_ID);
      if (!service) {
        return errorResult(`Service '${SERVICE_ID}' not found in this project's spec`);
      }
      return textResult({
        project_id: `${spec.project_id}-${SERVICE_ID}`,
        project_type: service.service_type,
        service_id: SERVICE_ID,
        depends_on: service.depends_on ?? [],
        requirements: service.requirements,
        acceptance_criteria: service.acceptance_criteria,
        customer_info: spec.customer_info ?? null,
      });
    }
    return textResult(spec);
  }
);

server.tool(
  "getProjectState",
  "Returns current workflow state: status and execution history.",
  {},
  async () => {
    const state = await loadState();
    // Scope executions to this session's own service, same reasoning as
    // getPreviousAgentOutput below -- two services running the same
    // agent_slug (e.g. both frontends' own "frontend-developer") shouldn't
    // shadow each other in a shared read. No-op filter when SERVICE_ID is
    // unset (every execution's own service_id is also null in that case).
    const executions = SERVICE_ID ? state.executions.filter((e) => e.service_id === SERVICE_ID) : state.executions;
    return textResult({ ...state, executions });
  }
);

server.tool(
  "getPreviousAgentOutput",
  "Get the most recent completed result for a given agent slug. In a multi-service build, defaults to this session's own service; pass service_id explicitly to read a DIFFERENT service's output (the one real cross-service rejoin point -- see deployment-executor.md). Falls back to a unified (whole-project) execution when nothing matches the requested service -- Plan and part of Design run unified even on a multi-service spec, so a per-service caller asking for e.g. deployment-planner's output should still get it.",
  // Named agent_slug, not agentName, to match every other tool that
  // identifies an agent (agentStarted, progressUpdated, eventLogged,
  // set_env_var, requestEscalation, git_commit) -- this was the one
  // outlier, fixed 2026-08-31 as part of a tool-surface consistency pass.
  {
    agent_slug: z.string().describe("Agent slug, e.g. 'visual-designer'"),
    service_id: z
      .string()
      .optional()
      .describe(
        "Read a specific service's own output instead of this session's own service. Omit to default to this session's own SERVICE_ID (or unscoped, for a single-service run)."
      ),
  },
  async ({ agent_slug, service_id }) => {
    const state = await loadState();
    const scopeTo = service_id !== undefined ? service_id : SERVICE_ID;
    const findMatches = (forService) =>
      state.executions
        .filter((e) => e.agent_slug === agent_slug && e.status === "complete" && e.service_id === forService)
        .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1));
    let matches = findMatches(scopeTo);
    // Fall back to a unified (service_id: null) execution when a
    // service-scoped lookup finds nothing. Added 2026-09-06 after the
    // T7/quickdesk-v2 redesign made Plan (workflow-planner/deployment-
    // planner) and part of Design (architecture-designer/data-model-
    // designer) run unified even on a multi-service spec -- before that,
    // "unified" and "per-service" were never mixed on the same project, so
    // this gap never mattered. Confirmed live 2026-09-05: every per-service
    // Develop sibling asking for deployment-planner's own output got
    // nothing back and had to fall back to context/read_file workarounds
    // instead of this tool.
    if (matches.length === 0 && scopeTo !== null) {
      matches = findMatches(null);
    }
    if (matches.length === 0) {
      return errorResult(`No completed execution found for agent '${agent_slug}'`);
    }
    return textResult(matches[0].result ?? null);
  }
);

// --- Event tools ---------------------------------------------------------------

server.tool(
  "agentStarted",
  "Signal that an agent is beginning execution. Returns an execution_id to use in subsequent calls.",
  {
    agent_slug: z.string(),
    workflow_step_id: z.string().optional(),
    called_by_execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, workflow_step_id, called_by_execution_id }) =>
    withLock(async () => {
      const state = await loadState();
      const id = state.nextExecutionId++;
      state.executions.push({
        id,
        agent_slug,
        service_id: SERVICE_ID,
        usage_log_path: USAGE_LOG_PATH,
        workflow_step_id: workflow_step_id ?? null,
        called_by_execution_id: called_by_execution_id ?? null,
        status: "in_progress",
        started_at: new Date().toISOString(),
        completed_at: null,
        result: null,
        error_message: null,
        stack_trace: null,
        metadata: null,
        retry_count: 0,
      });
      await saveState(state);
      await appendLog({ execution_id: id, agent_slug, event_type: "agent_start", message: `${agent_slug} started` });
      return textResult({ execution_id: id });
    })
);

server.tool(
  "agentCompleted",
  "Signal that an agent finished successfully. Provide the result/outputs for downstream agents.",
  { execution_id: z.number().int(), result: z.any().optional() },
  async ({ execution_id, result }) =>
    withLock(async () => {
      const state = await loadState();
      const execution = findExecution(state, execution_id);
      if (!execution) return errorResult(`Unknown execution_id ${execution_id}`);
      execution.status = "complete";
      execution.completed_at = new Date().toISOString();
      execution.result = result ?? null;
      // `state.status` otherwise only ever moves to "escalated" (via
      // requestEscalation below) -- nothing previously ever set it to
      // anything indicating success, so it stayed "running" forever even
      // after a genuinely, fully successful run. Confirmed live 2026-09-07:
      // a run that completed Plan/Design/Develop/Validate/Deploy/Report in
      // full, with a verified real production deployment and a written
      // REPORT.md, still showed status: "running", completedAt: null --
      // directly contradicting project-manager.md's own Step 5, which reads
      // "status shows the run completed" as its own signal to trust a clean
      // resolution. `reporting` is WORKFLOW.md's own documented last step
      // ("project is complete once this succeeds"), so its own
      // agentCompleted is the correct, single place to flip this.
      if (execution.agent_slug === "reporting" && state.status === "running") {
        state.status = "completed";
        state.completedAt = execution.completed_at;
      }
      await saveState(state);
      await appendLog({
        execution_id,
        agent_slug: execution.agent_slug,
        event_type: "agent_complete",
        message: `${execution.agent_slug} completed`,
      });
      return textResult({ ok: true });
    })
);

server.tool(
  "agentFailed",
  "Signal that an agent failed. Include what was attempted so the next step (retry/debug/escalate) has context.",
  {
    execution_id: z.number().int(),
    error_message: z.string(),
    stack_trace: z.string().optional(),
    metadata: z.any().optional(),
  },
  async ({ execution_id, error_message, stack_trace, metadata }) =>
    withLock(async () => {
      const state = await loadState();
      const execution = findExecution(state, execution_id);
      if (!execution) return errorResult(`Unknown execution_id ${execution_id}`);
      execution.status = "failed";
      execution.completed_at = new Date().toISOString();
      execution.error_message = error_message;
      execution.stack_trace = stack_trace ?? null;
      execution.metadata = metadata ?? null;
      execution.retry_count += 1;
      await saveState(state);
      await appendLog({
        execution_id,
        agent_slug: execution.agent_slug,
        event_type: "agent_failed",
        message: error_message,
        metadata,
      });
      return textResult({ ok: true, retry_count: execution.retry_count });
    })
);

server.tool(
  "eventLogged",
  "Record a notable event (command executed, file created, decision made, etc.) to the session log.",
  {
    agent_slug: z.string().describe(
      "Which agent role is speaking -- see progressUpdated's agent_slug for why this is required rather than inferred. Use 'project-manager' for coordinator-level narration (step selection, phase transitions) that isn't really inside any single agent's own execution."
    ),
    execution_id: z.number().int().optional(),
    event_type: z.string(),
    message: z.string(),
    metadata: z.any().optional(),
  },
  async ({ agent_slug, execution_id, event_type, message, metadata }) =>
    withLock(async () => {
      await appendLog({ execution_id: execution_id ?? null, agent_slug, event_type, message, metadata });
      return textResult({ ok: true });
    })
);

// --- Escalation (Step 1 addition, not in the Step 2 event list — see README) --

server.tool(
  "requestEscalation",
  "Signal that autonomous execution is stuck and needs human help. Stops the workflow. Pass the execution_id you're currently acting under, if you have one, so it's recorded which specific run escalated -- not required, since an escalation can also come from coordinator-level judgment (e.g. project-manager's own stuck detection) with no single execution to point at.",
  {
    agent_slug: z.string(),
    reason: z.string(),
    context: z.any().optional(),
    execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, reason, context, execution_id }) =>
    withLock(async () => {
      const state = await loadState();
      state.status = "escalated";
      // Best-effort: if the execution_id is stale or unknown, still escalate
      // rather than erroring -- a human is already needed, this shouldn't be
      // the thing that blocks that.
      if (execution_id !== undefined) {
        const execution = findExecution(state, execution_id);
        if (execution) {
          execution.status = "escalated";
          execution.completed_at = new Date().toISOString();
        }
      }
      await saveState(state);
      await appendLog({
        execution_id: execution_id ?? null,
        agent_slug,
        event_type: "escalation",
        message: reason,
        metadata: context,
      });
      return textResult({ ok: true, status: "escalated" });
    })
);

// --- File operation tools (operate on the container filesystem directly) -----
//
// Deliberately not one uniform group behaviorally, audited 2026-08-31: half
// of these (execute_command, read_file, write_file, list_files) never call
// appendLog, while the other half (set_env_var, git_commit) always do. Not
// an oversight -- execute_command alone is called dozens of times per agent
// in a normal run (every test run, every build, every probe); logging each
// call would flood .session-log.jsonl's narrated stream with routine noise
// that's already visible in that call's own return value to the calling
// agent. set_env_var and git_commit log because each is a rare,
// narratively-significant, durable-state-changing event a human watching
// the live tail actually wants to see -- the same bar eventLogged's own
// docstring sets ("log what would help someone reconstruct what happened,
// not everything"). If a future file-op tool is added, apply this same
// test rather than defaulting either way.

// Long-running autonomous sessions call execute_command many times across
// many agents in one continuous conversation (npm installs, test runs,
// builds...) — returning full, unbounded output every time burns context
// fast for little benefit, since what actually matters is usually "did it
// work, and if not, why" rather than every line. Keep head (what the
// command was doing) + tail (where results/errors usually land) and note
// what was cut, rather than truncating blindly from one end.
const MAX_COMMAND_OUTPUT_CHARS = Number(process.env.MAX_COMMAND_OUTPUT_CHARS) || 8000;

function capOutput(text, maxChars = MAX_COMMAND_OUTPUT_CHARS) {
  if (!text || text.length <= maxChars) return text;
  const headChars = Math.floor(maxChars * 0.25);
  const tailChars = maxChars - headChars;
  const omitted = text.length - maxChars;
  return `${text.slice(0, headChars)}\n\n... [${omitted} more characters omitted] ...\n\n${text.slice(-tailChars)}`;
}

// A hung command is categorically worse than any other failure this tool
// surface can produce: every other failure mode returns control to the
// agent (a non-zero exitCode, a thrown error) so its own Error Handling
// Framework can actually run -- retry, call a debugger, escalate. A hung
// command never returns at all, so none of that machinery ever gets a
// chance to fire; the whole session just goes silent until a human notices
// and manually intervenes (see implementation-status/CHANGELOG.md's 2026-08-23
// Backend Developer incident -- a manually-started `next start` server,
// run without backgrounding it, froze the entire session for 20+ minutes
// with zero recovery possible, and the transcript up to that point was
// unrecoverable once the container was stopped). This was deliberately left
// unfixed the first time this class of problem came up (the apt-get/
// needrestart hang) -- "revisit if this recurs with a different underlying
// cause" was the explicit call at the time. It has now recurred, so: cap
// every command at a generous but bounded ceiling, so a hang costs minutes
// of a wasted run instead of an indefinitely stuck session. This is a
// backstop, not a substitute for backgrounding a genuinely long-running
// process correctly (see BASE-AGENT.md's "Avoiding Unrecoverable Hangs") --
// it exists so a mistake is recoverable, not so mistakes are fine.
const COMMAND_TIMEOUT_MS = Number(process.env.COMMAND_TIMEOUT_MS) || 10 * 60 * 1000;

server.tool(
  "execute_command",
  `Run a bash command in the project workspace. Returns stdout, stderr, and exit code. Output over ~8000 characters is truncated (head + tail kept) to avoid burning context on long-running sessions. Killed after ${COMMAND_TIMEOUT_MS / 1000}s if it hasn't returned -- never run a long-running/foreground process (a dev server, anything without a natural exit) here without backgrounding it yourself; see BASE-AGENT.md.`,
  { command: z.string() },
  async ({ command }) => {
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: BUILD_DIR,
        maxBuffer: 10 * 1024 * 1024,
        timeout: COMMAND_TIMEOUT_MS,
      });
      return textResult({ exitCode: 0, stdout: capOutput(stdout), stderr: capOutput(stderr) });
    } catch (err) {
      if (err.killed && err.signal) {
        return textResult({
          exitCode: err.code ?? 1,
          stdout: capOutput(err.stdout ?? ""),
          stderr: capOutput(
            `[killed after exceeding ${COMMAND_TIMEOUT_MS / 1000}s timeout, signal ${err.signal}] ` +
              `This command did not return on its own -- if it was meant to keep running (a server, a` +
              ` watcher), it needed to be backgrounded (see BASE-AGENT.md's "Avoiding Unrecoverable` +
              ` Hangs"), not run as a plain foreground call. If it was meant to finish and genuinely` +
              ` needs longer than this, that's a real finding worth escalating, not retrying as-is.\n\n` +
              (err.stderr ?? "")
          ),
        });
      }
      return textResult({
        exitCode: err.code ?? 1,
        stdout: capOutput(err.stdout ?? ""),
        stderr: capOutput(err.stderr ?? String(err.message ?? err)),
      });
    }
  }
);

// Every execute_command call spawns a fresh child process via execAsync,
// with no `env` option passed -- Node's child_process.exec inherits
// process.env from the CALLING process (this MCP server, a single Node
// process that stays alive for the whole session) fresh at call time, not
// from a file or a shell variable. Mutating process.env here therefore
// really does reach every later execute_command call in this same session
// (including whatever Prisma CLI or the app itself does), unlike writing to
// a workspace .env file (which nothing in this container automatically
// sources) or exporting a shell variable (which dies with that call's
// subshell -- see BASE-AGENT.md's "no state, including shell variables,
// survives between calls"). Added 2026-08-23 so an agent (deployment-planner
// provisioning a per-run Neon branch) can override a credential like
// DATABASE_URL for the rest of its own session, without a host-level
// launcher-script pre-flight step doing it instead -- see IMPLEMENTATION-
// STATUS.md.
server.tool(
  "set_env_var",
  "Set an environment variable for the rest of this session -- every later execute_command call (and anything it spawns, e.g. Prisma CLI, a dev server) will see the new value. Session-scoped only: not written to any file, doesn't survive a container restart. Use for a per-run credential/connection-string override (e.g. a freshly provisioned database branch's DATABASE_URL) that must reach real tooling, not just this MCP server's own bookkeeping.",
  { agent_slug: z.string(), name: z.string(), value: z.string(), execution_id: z.number().int().optional() },
  async ({ agent_slug, name, value, execution_id }) =>
    withLock(async () => {
      process.env[name] = value;
      // Never log the value itself -- this exists specifically for
      // connection strings/credentials.
      await appendLog({
        execution_id: execution_id ?? null,
        agent_slug,
        event_type: "env_var_set",
        message: `${name} set for the remainder of this session`,
      });
      return textResult({ ok: true, name });
    })
);

server.tool(
  "read_file",
  "Read a file from the workspace. Relative paths resolve under /workspace.",
  { path: z.string() },
  async ({ path: p }) => {
    try {
      const content = await fs.readFile(resolveWorkspacePath(p), "utf8");
      return textResult(content);
    } catch (err) {
      return errorResult(`Failed to read ${p}: ${err.message}`);
    }
  }
);

server.tool(
  "write_file",
  "Write a file in the workspace, creating parent directories as needed. Relative paths resolve under /workspace.",
  { path: z.string(), content: z.string() },
  async ({ path: p, content }) => {
    const target = resolveWorkspacePath(p);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
    return textResult({ ok: true, path: target });
  }
);

server.tool(
  "git_commit",
  "Stage exactly `files` (workspace-relative paths -- a file or a directory, git handles both, including a deletion when a listed path was removed) and commit them. `files` is required and non-empty -- there is deliberately no way to stage everything in the tree with this tool. Added 2026-09-03: `git add -A` used to be the whole implementation, which silently swept up whatever else happened to be sitting in the workspace at commit time -- fine with one agent active, a real misattribution risk (another agent's in-progress, not-yet-ready edits landing in your commit) the moment more than one agent is genuinely running concurrently against the same workspace. Name only the files this unit of work actually touched -- you already know them, you just wrote them.",
  {
    agent_slug: z.string(),
    message: z.string(),
    files: z
      .array(z.string())
      .min(1)
      .describe(
        "Workspace-relative paths this unit of work touched -- required, non-empty. Never pass a blanket '.' or the whole tree; name the specific files/directories you actually wrote or modified."
      ),
    execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, message, files, execution_id }) =>
    // Also serialized under the same lock as the state/log mutators above --
    // git's own `.git/index.lock` would already stop two concurrent
    // `git commit` calls from corrupting the repo, but it does so by making
    // the second call fail outright (a raw git error an agent then has to
    // puzzle over), not by making it wait its turn cleanly. Note this still
    // only serializes the *commit* operation itself against other MCP tool
    // calls -- it does not make it safe for two agents to be concurrently
    // editing the same working tree in the first place (see the lock's own
    // header comment above). `files` (above) is the fix for the OTHER half
    // of that problem -- that a commit's own `git add` would sweep up
    // whatever else was in the tree, regardless of how well the commit
    // operation itself is serialized.
    withLock(async () => {
      try {
        // Resolve each name against BUILD_DIR (this session's own service
        // subtree in a multi-service build, else WORKSPACE_DIR unchanged)
        // into an absolute path before `git add` -- git accepts absolute
        // paths regardless of cwd, so a caller's existing
        // git_commit(files: ["app/api/tickets/route.ts"])-style call lands
        // in services/<id>/app/api/tickets/route.ts inside the one shared
        // repo without ever needing to know that prefix exists.
        const addTargets = files
          .map((f) => JSON.stringify(path.isAbsolute(f) ? f : path.join(BUILD_DIR, f)))
          .join(" ");
        await execAsync(`git add -- ${addTargets}`, { cwd: WORKSPACE_DIR });
        const { stdout } = await execAsync(`git commit -m ${JSON.stringify(message)}`, {
          cwd: WORKSPACE_DIR,
        });
        const { stdout: hash } = await execAsync("git rev-parse --short HEAD", {
          cwd: WORKSPACE_DIR,
        });
        await appendLog({
          execution_id: execution_id ?? null,
          agent_slug,
          event_type: "git_commit",
          message,
          metadata: { hash: hash.trim(), files },
        });
        return textResult({ ok: true, output: stdout, hash: hash.trim() });
      } catch (err) {
        return errorResult(`git commit failed: ${err.stderr ?? err.message}`);
      }
    })
);

server.tool(
  "list_files",
  "List files in a workspace directory. Relative paths resolve under /workspace; defaults to the workspace root.",
  { directory: z.string().optional() },
  async ({ directory }) => {
    try {
      const target = resolveWorkspacePath(directory ?? ".");
      const entries = await fs.readdir(target, { withFileTypes: true });
      return textResult(
        entries.map((e) => ({ name: e.name, type: e.isDirectory() ? "dir" : "file" }))
      );
    } catch (err) {
      return errorResult(`Failed to list ${directory ?? "."}: ${err.message}`);
    }
  }
);

// ---------------------------------------------------------------------------

async function main() {
  await fs.mkdir(WORKSPACE_DIR, { recursive: true });
  await fs.mkdir(BUILD_DIR, { recursive: true });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("project-state-server failed to start:", err);
  process.exit(1);
});
