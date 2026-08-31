#!/usr/bin/env node
/**
 * Autocatalysis — local MCP server (stdio transport, local-file state).
 *
 * Implements a 15-tool event-driven surface (5 event tools, 3 context tools,
 * 6 file/process-op tools, plus `requestEscalation`) against local JSON
 * files. A
 * future cloud deployment can keep the same tool contract and swap only what
 * each event-tool handler does internally (e.g. also call a remote API),
 * without agents needing to change. See ../README.md ("Design notes").
 *
 * State files (both under WORKSPACE_DIR, default /workspace):
 *   .spec.json            - project specification (written before container start)
 *   .project-state.json   - status, progress, and execution history
 *   .session-log.jsonl     - append-only event log, one JSON object per line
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

async function writeJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

function emptyState() {
  const now = new Date().toISOString();
  return {
    projectId: process.env.PROJECT_ID || "local-project",
    status: "running",
    createdAt: now,
    startedAt: now,
    completedAt: null,
    currentPhase: null,
    progress: {
      activity_description: null,
      current_phase: null,
      percent_complete: null,
      updated_at: null,
    },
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
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...entry });
  await fs.appendFile(LOG_PATH, line + "\n", "utf8");
}

function resolveWorkspacePath(inputPath) {
  if (!inputPath) return WORKSPACE_DIR;
  return path.isAbsolute(inputPath) ? inputPath : path.join(WORKSPACE_DIR, inputPath);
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
    return textResult(spec);
  }
);

server.tool(
  "getProjectState",
  "Returns current workflow state: status, progress, and execution history.",
  {},
  async () => textResult(await loadState())
);

server.tool(
  "getPreviousAgentOutput",
  "Get the most recent completed result for a given agent slug.",
  // Named agent_slug, not agentName, to match every other tool that
  // identifies an agent (agentStarted, progressUpdated, eventLogged,
  // set_env_var, requestEscalation, git_commit) -- this was the one
  // outlier, fixed 2026-08-31 as part of a tool-surface consistency pass.
  { agent_slug: z.string().describe("Agent slug, e.g. 'visual-designer'") },
  async ({ agent_slug }) => {
    const state = await loadState();
    const matches = state.executions
      .filter((e) => e.agent_slug === agent_slug && e.status === "complete")
      .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1));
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
  async ({ agent_slug, workflow_step_id, called_by_execution_id }) => {
    const state = await loadState();
    const id = state.nextExecutionId++;
    state.executions.push({
      id,
      agent_slug,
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
  }
);

server.tool(
  "agentCompleted",
  "Signal that an agent finished successfully. Provide the result/outputs for downstream agents.",
  { execution_id: z.number().int(), result: z.any().optional() },
  async ({ execution_id, result }) => {
    const state = await loadState();
    const execution = findExecution(state, execution_id);
    if (!execution) return errorResult(`Unknown execution_id ${execution_id}`);
    execution.status = "complete";
    execution.completed_at = new Date().toISOString();
    execution.result = result ?? null;
    await saveState(state);
    await appendLog({
      execution_id,
      agent_slug: execution.agent_slug,
      event_type: "agent_complete",
      message: `${execution.agent_slug} completed`,
    });
    return textResult({ ok: true });
  }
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
  async ({ execution_id, error_message, stack_trace, metadata }) => {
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
  }
);

server.tool(
  "progressUpdated",
  "Update customer-visible progress. Call frequently with a short activity description; include milestone on major progress.",
  {
    agent_slug: z.string().describe(
      "Which agent role is speaking -- always your own, even for a resumed or nested (debugger) call. There is no reliable way to infer this server-side: an execution_id-based 'current agent' would misattribute the moment a debugger is called mid-workflow (agentFailed already marks the caller's execution terminal before the debugger even starts) or a session is resumed after an interruption. You always know your own identity unambiguously; just say so."
    ),
    execution_id: z.number().int().optional(),
    activity_description: z.string(),
    milestone: z
      .object({
        current_phase: z.string().optional(),
        percent_complete: z.number().min(0).max(100).optional(),
      })
      .optional(),
  },
  async ({ agent_slug, execution_id, activity_description, milestone }) => {
    const state = await loadState();
    state.progress = {
      activity_description,
      current_phase: milestone?.current_phase ?? state.progress.current_phase,
      percent_complete: milestone?.percent_complete ?? state.progress.percent_complete,
      updated_at: new Date().toISOString(),
    };
    if (milestone?.current_phase) state.currentPhase = milestone.current_phase;
    await saveState(state);
    await appendLog({
      execution_id: execution_id ?? null,
      agent_slug,
      event_type: "progress",
      message: activity_description,
    });
    return textResult({ ok: true });
  }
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
  async ({ agent_slug, execution_id, event_type, message, metadata }) => {
    await appendLog({ execution_id: execution_id ?? null, agent_slug, event_type, message, metadata });
    return textResult({ ok: true });
  }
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
  async ({ agent_slug, reason, context, execution_id }) => {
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
  }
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
        cwd: WORKSPACE_DIR,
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
  async ({ agent_slug, name, value, execution_id }) => {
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
  }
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
  "Stage all changes and commit them in the workspace git repo.",
  { agent_slug: z.string(), message: z.string(), execution_id: z.number().int().optional() },
  async ({ agent_slug, message, execution_id }) => {
    try {
      await execAsync("git add -A", { cwd: WORKSPACE_DIR });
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
        metadata: { hash: hash.trim() },
      });
      return textResult({ ok: true, output: stdout, hash: hash.trim() });
    } catch (err) {
      return errorResult(`git commit failed: ${err.stderr ?? err.message}`);
    }
  }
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
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("project-state-server failed to start:", err);
  process.exit(1);
});
