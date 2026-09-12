#!/usr/bin/env node
/**
 * Autocatalysis — local MCP server (stdio transport, local-file state).
 *
 * Implements a 20-tool event-driven surface (4 event tools, 3 context tools,
 * 6 file/process-op tools, 6 process-orchestration tools, plus
 * `requestEscalation`) against local JSON files. A future cloud deployment
 * can keep the same tool contract and swap only what each event-tool handler
 * does internally (e.g. also call a remote API), without agents needing to
 * change. See ../README.md ("Design notes").
 *
 * Process-orchestration tools (dispatch_group, start_server/stop_server/
 * check_server, run_tests, run_build -- added on the subagent-dispatch
 * branch, 2026-09-07) exist because `execute_command` alone made every one
 * of these operations semantically opaque: a bash string gives no tool the
 * calling agent used any structure to log automatically, no operation-
 * specific timeout, and no shared safety property across every call site
 * that does the same kind of thing (every dispatch site had to
 * hand-construct its own polling loop; every server-start site had to
 * remember to background correctly by hand). Each new tool below owns one
 * recurring operation's safety property once, in code, instead of relying on
 * every agent file's own prose getting it right independently. See each
 * tool's own docstring for the specific incident or measured cost that
 * motivated it.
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
import os from "node:os";
import { exec, spawn } from "node:child_process";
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

// --- Process orchestration tools (subagent-dispatch branch, 2026-09-07) ------
//
// PID/tracking files for everything below go under /tmp, never under
// WORKSPACE_DIR -- same reasoning skills/parallel-agent-dispatch.md already
// documents for the pre-existing hand-rolled version of this pattern: /tmp
// isn't part of any --add-dir grant a dispatched sibling receives, so it's
// structurally outside what any of them could ever legitimately stumble on
// while exploring its own workspace. Confirmed live 2026-09-03 that this
// exact mistake (a PID file placed under /workspace) made a dispatched
// sibling find another instance's tracking file, conclude a sibling must
// already be running its own work, and exit having done nothing.

// os.tmpdir() rather than a literal "/tmp" -- resolves to the real /tmp on
// the actual Linux container (its own TMPDIR is unset there, same result
// either way), but also resolves correctly on a non-Linux dev host running
// this server directly for local testing (Node's own path resolution
// otherwise treats a literal "/tmp" as drive-relative on Windows, not the
// same directory a container path expects). Same directory in production,
// portable everywhere else.
const TMP_DIR = os.tmpdir();
const USAGE_LOG_DIR = path.join(WORKSPACE_DIR, ".usage-logs");

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function readPidFile(pidPath) {
  try {
    const raw = await fs.readFile(pidPath, "utf8");
    const pid = parseInt(raw.trim(), 10);
    return Number.isFinite(pid) ? pid : null;
  } catch {
    return null;
  }
}

async function readLogTail(filePath, maxChars = MAX_COMMAND_OUTPUT_CHARS) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return content.length > maxChars ? content.slice(-maxChars) : content;
  } catch {
    return "";
  }
}

// --- dispatch_group ----------------------------------------------------------
//
// Replaces skills/parallel-agent-dispatch.md's manual pattern: an agent
// hand-constructing prompts/mcp-configs via write_file, backgrounding via a
// raw execute_command, then polling with a NEW execute_command call (a full
// LLM turn, resending this session's whole accumulated context) every
// interval until every member resolves. Measured live, 2026-09-07 (T7
// dual-pipeline run): dispatch+poll calls alone were ~20% of all
// execute_command volume during a Develop-phase dispatch, and the
// coordinator session's own polling overhead across a full run cost more
// than every actual unit of dispatched work combined ($23.53 of $44.96
// total). The wait below still happens -- there is still no way for a
// headless `claude -p` process to be notified later, see that skill file's
// own extensive reasoning on why a fire-and-forget monitor tool doesn't
// work here -- it just happens inside this one tool call, in plain Node
// `setTimeout`, instead of as N separate billed LLM turns.
//
// No new durable state file: idempotency comes entirely from the existing
// per-member /tmp PID file (dispatched-and-still-running) plus
// .project-state.json (already resolved) -- both already had to exist for
// other reasons, so this needed no new "what belongs to this group" file
// that a sibling could misread the same way a PID file already can. A
// side effect of this: after a container restart wipes /tmp and kills every
// sibling process, calling this again with the same `members` re-dispatches
// whatever never reached a resolved state -- an improvement on the
// documented gap where a killed main-pipeline sibling had no resume
// mechanism of its own (implementation-status/BACKLOG.md, "Management
// pipeline / main pipeline split") and just died. This does not resume that
// sibling's own mid-work state -- it starts that member over -- but starting
// over beats never finishing at all, and any work it already committed to
// git stays committed regardless.

function memberId(member) {
  if (member.workflow_path) return "pipeline";
  return member.service_id ?? member.slug;
}

function pidFilePath(member) {
  if (member.workflow_path) return path.join(TMP_DIR, ".parallel-pipeline.pid");
  return member.service_id
    ? path.join(TMP_DIR, `.parallel-service-${member.service_id}.pid`)
    : path.join(TMP_DIR, `.parallel-${member.slug}.pid`);
}

function buildMemberPrompt(member) {
  // Whole-pipeline member (2026-09-08): the same top-level dispatch
  // MANAGE-PIPELINE.md's Project Manager used to hand-roll as its own
  // Step 2/3 -- one sibling running an entire workflow file end to end, not
  // one agent or one service's step sequence. Prompt mirrors
  // run-full-workflow.sh's own AGENT_PROMPT construction exactly.
  if (member.workflow_path) {
    return (
      `Read ${member.workflow_path} and execute it end to end for the ` +
      `project at /workspace/.spec.json. Follow BASE-AGENT.md's shared ` +
      `framework and that file's own Prerequisites and Error Handling. ` +
      `Proceed autonomously without stopping for confirmation, until the ` +
      `project is complete or requestEscalation is genuinely needed.`
    );
  }
  if (member.steps) {
    const stepList = member.steps
      .map((s, i) => `${i + 1}. ${s.slug} (/agents/${s.path}.md)`)
      .join("; ");
    return (
      `You are building the \`${member.service_id}\` service (depends_on: ` +
      `${JSON.stringify(member.depends_on ?? [])}). Read /agents/BASE-AGENT.md, ` +
      `then execute the following agents in order, for this service only, ` +
      `adopting each one the way WORKFLOW.md's own executing session would: ` +
      `${stepList}. Confirm each step's own prerequisites before starting it, ` +
      `track progress via eventLogged, and stop once the last step in this ` +
      `list resolves -- or call requestEscalation if a genuine problem needs ` +
      `one before that.`
    );
  }
  return (
    `Act as the \`${member.slug}\` agent ONLY. Read /agents/BASE-AGENT.md and ` +
    `/agents/${member.path}.md and follow their instructions exactly, ` +
    `including calling the MCP tools they specify. Do not proceed to any ` +
    `other agent, and do not read the workflow file. Stop after this agent's ` +
    `final report step and summarize what you found.`
  );
}

async function writeMemberMcpConfig(member, usageLogFile) {
  const env = { WORKSPACE_DIR, USAGE_LOG_PATH: usageLogFile };
  if (member.service_id) env.SERVICE_ID = member.service_id;
  let configPath;
  if (member.workflow_path) configPath = path.join(TMP_DIR, ".mcp-config-pipeline.json");
  else if (member.service_id) configPath = path.join(TMP_DIR, `.mcp-config-${member.service_id}.json`);
  else configPath = path.join(TMP_DIR, `.mcp-config-agent-${member.slug}.json`);
  await writeJson(configPath, {
    mcpServers: { "project-state": { command: "node", args: ["/mcp/project-state-server.js"], env } },
  });
  return configPath;
}

function memberUsageLogPath(member) {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  if (member.workflow_path) return path.join(USAGE_LOG_DIR, `main-pipeline-${ts}.json`);
  return member.service_id
    ? path.join(USAGE_LOG_DIR, `service-${member.service_id}-${ts}.json`)
    : path.join(USAGE_LOG_DIR, `agent-${member.slug}-${ts}.json`);
}

// Same "check the LAST step's own resolution" rule as
// skills/parallel-agent-dispatch.md's Step 3 for a per-service-sequence
// member -- that agent's own file is the one that actually cross-checks
// prior steps within its own run, so only the tail resolution needs
// checking from out here. A whole-pipeline member resolves differently --
// there's no single execution to point at, only the run's own overall
// `status` (set by WORKFLOW.md's `reporting` step on success, or
// `requestEscalation` on failure) -- same signal Project Manager's own
// Step 4 already reads to judge the dispatched pipeline's outcome.
function resolveMember(member, state) {
  if (member.workflow_path) {
    if (state.status === "completed") return { status: "complete", result_or_error: null };
    if (state.status === "escalated") {
      return { status: "failed", result_or_error: "pipeline escalated -- see .session-log.jsonl for the reason" };
    }
    return null;
  }
  const wantSlug = member.steps ? member.steps[member.steps.length - 1].slug : member.slug;
  const wantServiceId = member.service_id ?? null;
  const matches = state.executions
    .filter(
      (e) =>
        e.agent_slug === wantSlug &&
        e.service_id === wantServiceId &&
        (e.status === "complete" || e.status === "failed")
    )
    .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1));
  if (matches.length === 0) return null;
  const e = matches[0];
  return { status: e.status, result_or_error: e.status === "complete" ? e.result : e.error_message };
}

const memberShape = z.union([
  z.object({ workflow_path: z.string() }),
  z.object({ slug: z.string(), path: z.string() }),
  z.object({
    service_id: z.string(),
    depends_on: z.array(z.string()).optional(),
    steps: z.array(z.object({ slug: z.string(), path: z.string() })).min(1),
  }),
]);

server.tool(
  "dispatch_group",
  "Spawn a group of genuinely independent sibling `claude` processes and wait for them to resolve -- replaces skills/parallel-agent-dispatch.md's manual dispatch+poll pattern built from execute_command/write_file calls, AND MANAGE-PIPELINE.md's own hand-rolled single-sibling dispatch of the whole build pipeline. A group is always one shape (see parallel-agent-dispatch.md for the agent-role/per-service-sequence reasoning): whole-pipeline ({workflow_path}, unscoped -- Project Manager dispatching WORKFLOW.md itself; resolves via the run's own overall status, not a single execution), agent-role ({slug, path}, unscoped -- the Validate batch), or per-service-sequence ({service_id, depends_on, steps: [{slug,path},...]}, SERVICE_ID-scoped -- Design/Develop/Deploy). Blocks internally in this tool call (plain Node timers, not LLM turns) for up to max_wait_seconds, then returns whatever has resolved so far. Safe to call again with the SAME `members` array to keep waiting on anything still pending -- already-running members are just polled again, already-resolved ones are read straight from project state, nothing gets re-dispatched except a member that never reached a resolved state and no longer has a live process (including after a container restart).",
  {
    caller_agent_slug: z.string(),
    members: z.array(memberShape).min(1),
    max_wait_seconds: z
      .number()
      .int()
      .positive()
      .max(1800)
      .default(240)
      .describe("Bounded at 30 minutes per call so one call can't itself hang indefinitely -- call again to keep waiting on a longer-running group (e.g. a whole per-service Develop phase) instead of raising this without limit."),
    poll_interval_seconds: z.number().int().positive().max(60).default(5),
  },
  async ({ caller_agent_slug, members, max_wait_seconds, poll_interval_seconds }) => {
    await fs.mkdir(USAGE_LOG_DIR, { recursive: true });

    // Pass 1: dispatch exactly the members that are neither resolved nor
    // already running -- see this section's own header for why this needs
    // no separate "have I started this group before" state.
    const justStarted = [];
    for (const member of members) {
      const state = await loadState();
      if (resolveMember(member, state)) continue;
      const pidPath = pidFilePath(member);
      const existingPid = await readPidFile(pidPath);
      if (existingPid && isAlive(existingPid)) continue;

      const usageLog = memberUsageLogPath(member);
      const mcpConfigPath = await writeMemberMcpConfig(member, usageLog);
      const prompt = buildMemberPrompt(member);
      const addDirArgs = ["--add-dir", "/workspace", "--add-dir", "/agents", "--add-dir", "/skills"];
      if (member.steps || member.workflow_path) addDirArgs.push("--add-dir", "/workflows");

      // Args passed as an array, not a shell string -- avoids the quoting
      // fragility of building one giant bash command line to hold an
      // arbitrary agent prompt (which can itself contain quotes/newlines).
      const logHandle = await fs.open(usageLog, "a");
      const child = spawn(
        "claude-run",
        [
          "-p",
          prompt,
          "--mcp-config",
          mcpConfigPath,
          ...addDirArgs,
          "--allowedTools",
          process.env.ALLOWED_TOOLS ?? "",
          "--output-format",
          "stream-json",
          "--verbose",
        ],
        // windowsHide: true -- a no-op on the real Linux container, but on a
        // Windows dev host a detached spawn otherwise pops a real, visible
        // console window for the child (cmd.exe's own default), stealing
        // focus from whatever the user is doing every time this fires.
        { cwd: WORKSPACE_DIR, detached: true, windowsHide: true, stdio: ["ignore", logHandle.fd, logHandle.fd] }
      );
      child.unref();
      await logHandle.close();
      await fs.writeFile(pidPath, String(child.pid), "utf8");
      justStarted.push(memberId(member));
    }
    if (justStarted.length > 0) {
      await appendLog({
        agent_slug: caller_agent_slug,
        event_type: "parallel_dispatch_started",
        message: `Dispatched ${justStarted.length} instance(s): ${justStarted.join(", ")}`,
      });
    }

    // Pass 2: wait, bounded, for everything to resolve.
    const deadline = Date.now() + max_wait_seconds * 1000;
    let results;
    for (;;) {
      const state = await loadState();
      results = members.map((member) => {
        const resolved = resolveMember(member, state);
        return resolved
          ? { id: memberId(member), status: resolved.status, result_or_error: resolved.result_or_error }
          : { id: memberId(member), status: "pending" };
      });
      for (const r of results) {
        if (r.status !== "pending") continue;
        const member = members.find((m) => memberId(m) === r.id);
        const pid = await readPidFile(pidFilePath(member));
        // Died without ever reaching a resolved state -- per that skill's own
        // Error Handling, treat as died and stop; don't retry it silently
        // within this same wait.
        if (pid !== null && !isAlive(pid)) {
          r.status = "died";
          r.result_or_error = "process exited without reaching a resolved state";
        }
      }
      const allDone = results.every((r) => r.status !== "pending");
      if (allDone || Date.now() >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, poll_interval_seconds * 1000));
    }

    const allDone = results.every((r) => r.status !== "pending");
    if (allDone) {
      await appendLog({
        agent_slug: caller_agent_slug,
        event_type: "parallel_dispatch_resolved",
        message: `Group resolved -- ${results.map((r) => `${r.id}: ${r.status}`).join(", ")}`,
        metadata: { results },
      });
    }
    return textResult({ complete: allDone, members: results });
  }
);

// --- start_server / stop_server / check_server --------------------------------
//
// A manually-started `next start`, run in the foreground with no
// backgrounding, froze an entire session for 20+ minutes with zero recovery
// possible (2026-08-23 Backend Developer incident -- see
// implementation-status/CHANGELOG.md). BASE-AGENT.md's "Avoiding
// Unrecoverable Hangs" documents the correct hand-rolled pattern
// (`cmd & echo $! > pid; sleep N && curl ...`), but that's still a
// convention an agent has to get right every time, not something structural
// preventing the mistake. start_server can't be called wrong this way: it
// always spawns detached, and the optional readiness probe is itself bounded
// by ready_timeout_seconds -- there is no code path here that blocks forever.

function serverPidPath(name) {
  return path.join(TMP_DIR, `.server-${name}.pid`);
}
function serverLogPath(name) {
  return path.join(TMP_DIR, `.server-${name}.log`);
}

server.tool(
  "start_server",
  "Start a long-running process (a dev/prod server for a test or E2E check), always correctly backgrounded, with an optional readiness check -- see this section's own header for the hang incident this replaces. Track it by `name` for later stop_server/check_server calls; starting a name that's already running is an error, not a silent restart.",
  {
    agent_slug: z.string(),
    name: z.string().describe("Short identifier, e.g. 'backend' or 'e2e-staff-frontend'."),
    command: z.string().describe("The command to run, e.g. './node_modules/.bin/next start -p 3001'."),
    cwd: z.string().optional().describe("Relative to this session's own BUILD_DIR. Defaults to BUILD_DIR."),
    port: z.number().int().optional().describe("If given, wait (up to ready_timeout_seconds) for a real HTTP response at health_path on this port before returning, instead of returning the instant the process is spawned."),
    health_path: z.string().optional().describe("Path to probe once `port` is given. Defaults to '/'."),
    ready_timeout_seconds: z.number().int().positive().max(120).default(30),
    execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, name, command, cwd, port, health_path, ready_timeout_seconds, execution_id }) => {
    const existingPid = await readPidFile(serverPidPath(name));
    if (existingPid && isAlive(existingPid)) {
      return errorResult(
        `A server named '${name}' is already running (pid ${existingPid}) -- stop_server it first, or check_server to see its current status.`
      );
    }

    const logPath = serverLogPath(name);
    const logHandle = await fs.open(logPath, "w");
    const child = spawn(command, {
      shell: true,
      cwd: resolveWorkspacePath(cwd),
      detached: true,
      windowsHide: true, // see dispatch_group's own spawn call for why
      stdio: ["ignore", logHandle.fd, logHandle.fd],
    });
    child.unref();
    await logHandle.close();
    await fs.writeFile(serverPidPath(name), String(child.pid), "utf8");

    let ready = null;
    let httpStatus = null;
    if (port) {
      const url = `http://127.0.0.1:${port}${health_path ?? "/"}`;
      const deadline = Date.now() + ready_timeout_seconds * 1000;
      while (Date.now() < deadline) {
        if (!isAlive(child.pid)) break; // died before ever becoming ready
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
          httpStatus = res.status;
          ready = true;
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
      if (ready === null) ready = false;
    }

    await appendLog({
      execution_id: execution_id ?? null,
      agent_slug,
      event_type: "server_started",
      message: `${name} started (pid ${child.pid})${port ? `, ready=${ready}${httpStatus ? ` (http ${httpStatus})` : ""}` : ""}`,
    });

    return textResult({ pid: child.pid, ready, http_status: httpStatus, log_tail: await readLogTail(logPath) });
  }
);

server.tool(
  "stop_server",
  "Stop a server previously started with start_server. Kills the whole process group (a dev server often has its own child workers), not just the tracked pid, since start_server's detached spawn makes that pid a process group leader.",
  { agent_slug: z.string(), name: z.string(), execution_id: z.number().int().optional() },
  async ({ agent_slug, name, execution_id }) => {
    const pid = await readPidFile(serverPidPath(name));
    if (pid === null) return errorResult(`No tracked server named '${name}'.`);
    let wasRunning = false;
    if (isAlive(pid)) {
      wasRunning = true;
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
          // already gone between the isAlive check and here -- fine.
        }
      }
    }
    await retryTransientFsOp(() => fs.unlink(serverPidPath(name))).catch(() => {});
    await appendLog({
      execution_id: execution_id ?? null,
      agent_slug,
      event_type: "server_stopped",
      message: `${name} stopped${wasRunning ? "" : " (was already dead)"}`,
    });
    return textResult({ ok: true, was_running: wasRunning });
  }
);

server.tool(
  "check_server",
  "Check a server previously started with start_server: is its process still alive, and (if port is given) does it currently respond. Does not log every call -- routine/frequent, same reasoning as execute_command (see this file's file-operation-tools note on which tools log by default).",
  { name: z.string(), port: z.number().int().optional(), health_path: z.string().optional() },
  async ({ name, port, health_path }) => {
    const pid = await readPidFile(serverPidPath(name));
    if (pid === null) return textResult({ tracked: false });
    const alive = isAlive(pid);
    let httpStatus = null;
    if (alive && port) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}${health_path ?? "/"}`, {
          signal: AbortSignal.timeout(2000),
        });
        httpStatus = res.status;
      } catch {
        httpStatus = null;
      }
    }
    return textResult({ tracked: true, pid, alive, http_status: httpStatus, log_tail: await readLogTail(serverLogPath(name)) });
  }
);

// --- run_tests / run_build -----------------------------------------------------
//
// The highest-volume execute_command categories after dev-server management
// (measured across real runs, 2026-09-07: tests ~9-15%, build ~6-11% of all
// execute_command calls) were also the ones returning raw stdout for the
// calling agent to re-read and interpret every single time. Structured
// output here means a caller can branch on `passed`/`failed`/`success`
// directly, and `tests_run`/`build_run` log automatically -- unlike
// execute_command, these are meaningful, non-noisy events by construction
// (one per real test/build run, not one per arbitrary shell command).

server.tool(
  "run_tests",
  "Run this service's test suite and return a structured pass/fail summary. Auto-detects Playwright (parsed via its own JSON reporter, not regex) vs falls back to running `command` (or `npm test`) with a best-effort text-based summary, clearly marked `parsed: false` when a confident count can't be extracted -- never fabricates a count it doesn't actually have. Always logs a `tests_run` event.",
  {
    agent_slug: z.string(),
    cwd: z.string().optional().describe("Relative to BUILD_DIR. Defaults to BUILD_DIR."),
    command: z.string().optional().describe("Override the auto-detected test command entirely."),
    timeout_seconds: z.number().int().positive().max(1800).default(300),
    execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, cwd, command, timeout_seconds, execution_id }) => {
    const dir = resolveWorkspacePath(cwd);
    let usedPlaywright = false;
    let runCommand = command;
    if (!runCommand) {
      const hasConfig = await fs
        .access(path.join(dir, "playwright.config.ts"))
        .then(() => true)
        .catch(() =>
          fs
            .access(path.join(dir, "playwright.config.js"))
            .then(() => true)
            .catch(() => false)
        );
      usedPlaywright = hasConfig;
      runCommand = hasConfig ? "npx playwright test --reporter=json" : "npm test";
    }

    let stdout = "";
    let stderr = "";
    let exitCode = 0;
    try {
      const res = await execAsync(runCommand, { cwd: dir, maxBuffer: 10 * 1024 * 1024, timeout: timeout_seconds * 1000 });
      stdout = res.stdout;
      stderr = res.stderr;
    } catch (err) {
      exitCode = err.code ?? 1;
      stdout = err.stdout ?? "";
      stderr = err.stderr ?? String(err.message ?? err);
    }

    let summary = { parsed: false, passed: null, failed: null, failures: [] };
    if (usedPlaywright) {
      try {
        const report = JSON.parse(stdout);
        const stats = report.stats ?? {};
        const failures = [];
        const walk = (suites) => {
          for (const suite of suites ?? []) {
            for (const spec of suite.specs ?? []) {
              for (const test of spec.tests ?? []) {
                for (const result of test.results ?? []) {
                  if (result.status === "failed" || result.status === "timedOut") {
                    failures.push({ title: spec.title, error: result.error?.message ?? result.status });
                  }
                }
              }
            }
            walk(suite.suites);
          }
        };
        walk(report.suites);
        summary = {
          parsed: true,
          passed: stats.expected ?? null,
          failed: (stats.unexpected ?? 0) + (stats.flaky ?? 0),
          failures,
        };
      } catch {
        // Malformed/unexpected reporter output -- fall through with
        // parsed: false rather than guessing at a count.
      }
    } else {
      const combined = `${stdout}\n${stderr}`;
      const passedMatch = combined.match(/(\d+)\s+passed/i);
      const failedMatch = combined.match(/(\d+)\s+failed/i);
      if (passedMatch || failedMatch) {
        summary = {
          parsed: true,
          passed: passedMatch ? Number(passedMatch[1]) : 0,
          failed: failedMatch ? Number(failedMatch[1]) : 0,
          failures: [],
        };
      }
    }

    await appendLog({
      execution_id: execution_id ?? null,
      agent_slug,
      event_type: "tests_run",
      message: summary.parsed
        ? `${summary.passed} passed, ${summary.failed} failed`
        : `tests ran (exit ${exitCode}) -- could not confidently parse a pass/fail count, see raw output`,
      metadata: summary,
    });

    return textResult({ exitCode, ...summary, raw: capOutput(`${stdout}\n${stderr}`) });
  }
);

server.tool(
  "run_build",
  "Run this service's build and return a structured result -- `{success, errors}` instead of raw stdout to re-scan by hand. Defaults to `npm run build`. Always logs a `build_run` event.",
  {
    agent_slug: z.string(),
    cwd: z.string().optional(),
    command: z.string().optional(),
    timeout_seconds: z.number().int().positive().max(900).default(300),
    execution_id: z.number().int().optional(),
  },
  async ({ agent_slug, cwd, command, timeout_seconds, execution_id }) => {
    const dir = resolveWorkspacePath(cwd);
    const runCommand = command ?? "npm run build";
    let stdout = "";
    let stderr = "";
    let exitCode = 0;
    try {
      const res = await execAsync(runCommand, { cwd: dir, maxBuffer: 10 * 1024 * 1024, timeout: timeout_seconds * 1000 });
      stdout = res.stdout;
      stderr = res.stderr;
    } catch (err) {
      exitCode = err.code ?? 1;
      stdout = err.stdout ?? "";
      stderr = err.stderr ?? String(err.message ?? err);
    }
    const combined = `${stdout}\n${stderr}`;
    // Best-effort, not a real compiler-error parser -- deliberately excludes
    // a summary line like "0 errors" via the negative lookahead, so a
    // successful build's own report of zero errors doesn't get flagged as
    // an error line itself.
    const errorLines = combined.split("\n").filter((l) => /error(?!s?:?\s*0\b)/i.test(l)).slice(0, 20);
    const success = exitCode === 0;

    await appendLog({
      execution_id: execution_id ?? null,
      agent_slug,
      event_type: "build_run",
      message: success ? "build succeeded" : `build failed (${errorLines.length} error line(s) detected)`,
      metadata: { success, error_count: errorLines.length },
    });

    return textResult({ success, exitCode, errors: errorLines, raw: capOutput(combined) });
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
