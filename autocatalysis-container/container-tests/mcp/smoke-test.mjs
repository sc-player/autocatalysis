#!/usr/bin/env node
// Smoke test for ../../container/mcp/project-state-server.js — connects a
// real MCP client over stdio, exercises the tool surface against a scratch
// workspace, and prints pass/fail per tool. Run with `node smoke-test.mjs`
// (requires its own `npm install` in this directory — separate deps from
// container/mcp/, since this is a client, not the server).

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promises as fs } from "node:fs";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "acat-smoke-"));

// git_commit (below) needs a real git repo -- same "environment-validator
// already ran git init" precondition every real workflow has by the time
// any agent calls git_commit.
await execFileAsync("git", ["init", "-q"], { cwd: workspace });
await execFileAsync("git", ["config", "user.email", "smoke-test@example.com"], { cwd: workspace });
await execFileAsync("git", ["config", "user.name", "smoke-test"], { cwd: workspace });

await fs.writeFile(
  path.join(workspace, ".spec.json"),
  JSON.stringify({ projectId: "smoke-test", requirements: ["a homepage"] }, null, 2)
);

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(__dirname, "..", "..", "container", "mcp", "project-state-server.js")],
  env: { ...process.env, WORKSPACE_DIR: workspace },
});

const client = new Client({ name: "smoke-test-client", version: "0.0.1" });
await client.connect(transport);

let failures = 0;
async function step(name, fn) {
  try {
    const result = await fn();
    const text = result?.content?.[0]?.text ?? JSON.stringify(result);
    if (result?.isError) throw new Error(text);
    console.log(`PASS  ${name}: ${text.slice(0, 120).replace(/\n/g, " ")}`);
    return result;
  } catch (err) {
    failures++;
    console.log(`FAIL  ${name}: ${err.message}`);
    return null;
  }
}

const tools = await client.listTools();
console.log(`Server exposes ${tools.tools.length} tools: ${tools.tools.map((t) => t.name).join(", ")}\n`);

await step("getProjectSpec", () => client.callTool({ name: "getProjectSpec", arguments: {} }));
await step("getProjectState (initial)", () => client.callTool({ name: "getProjectState", arguments: {} }));

const started = await step("agentStarted", () =>
  client.callTool({ name: "agentStarted", arguments: { agent_slug: "environment-validator" } })
);
const executionId = started ? JSON.parse(started.content[0].text).execution_id : null;
console.log(`  -> execution_id = ${executionId}\n`);

await step("eventLogged", () =>
  client.callTool({
    name: "eventLogged",
    arguments: {
      agent_slug: "environment-validator",
      execution_id: executionId,
      event_type: "command_executed",
      message: "node --version",
    },
  })
);

await step("agentCompleted", () =>
  client.callTool({
    name: "agentCompleted",
    arguments: { execution_id: executionId, result: { tools_ok: true } },
  })
);

await step("getPreviousAgentOutput", () =>
  client.callTool({ name: "getPreviousAgentOutput", arguments: { agent_slug: "environment-validator" } })
);

const failStarted = await step("agentStarted (2nd, for failure path)", () =>
  client.callTool({ name: "agentStarted", arguments: { agent_slug: "frontend-developer" } })
);
const failId = failStarted ? JSON.parse(failStarted.content[0].text).execution_id : null;

await step("agentFailed", () =>
  client.callTool({
    name: "agentFailed",
    arguments: { execution_id: failId, error_message: "tests failed: 2 of 5" },
  })
);

await step("requestEscalation", () =>
  // agent_slug is required (was already, pre-existing test bug fixed here);
  // execution_id passed to exercise the 2026-08-31 addition that marks the
  // specific escalating execution in .project-state.json, not just the
  // top-level status.
  client.callTool({
    name: "requestEscalation",
    arguments: { agent_slug: "frontend-developer", execution_id: failId, reason: "stuck after 3 retries" },
  })
);

await step("write_file", () =>
  client.callTool({ name: "write_file", arguments: { path: "app/index.html", content: "<h1>hi</h1>" } })
);
await step("read_file", () =>
  client.callTool({ name: "read_file", arguments: { path: "app/index.html" } })
);
await step("list_files", () => client.callTool({ name: "list_files", arguments: { directory: "app" } }));
await step("execute_command", () =>
  client.callTool({ name: "execute_command", arguments: { command: "echo hello-from-container" } })
);

// git_commit's `files` param is required (2026-09-03) so a commit only
// ever stages what it's explicitly told to -- write a SECOND file first,
// standing in for "another agent's in-progress, not-yet-ready edit"
// sitting in the same tree, then commit only the first file and confirm
// the second one is untouched (still untracked). This is the actual
// behavior change under test, not just that the call succeeds.
await fs.writeFile(path.join(workspace, "app", "other.html"), "<h1>not part of this commit</h1>");
await step("git_commit (scoped to one file)", () =>
  client.callTool({
    name: "git_commit",
    arguments: { agent_slug: "frontend-developer", message: "frontend-developer: add homepage", files: ["app/index.html"] },
  })
);
const { stdout: statusAfterCommit } = await execFileAsync("git", ["status", "--porcelain"], { cwd: workspace });
const statusLines = statusAfterCommit.trim().split("\n").filter(Boolean);
const otherStillUntracked = statusLines.some((l) => l.startsWith("??") && l.includes("other.html"));
const indexNotPending = !statusLines.some((l) => l.includes("index.html"));
if (otherStillUntracked && indexNotPending) {
  console.log(`PASS  git_commit scoping: other.html left untracked, index.html cleanly committed (status: ${JSON.stringify(statusLines)})`);
} else {
  failures++;
  console.log(`FAIL  git_commit scoping: expected only other.html untracked, got: ${JSON.stringify(statusLines)}`);
}

// Inverted from step()'s usual pass/fail polarity -- here, an isError
// result is the pass condition (schema validation correctly rejecting a
// missing required 'files' param, surfaced as a structured MCP error
// result rather than a thrown exception), so this can't reuse step() as-is.
{
  const result = await client.callTool({
    name: "git_commit",
    arguments: { agent_slug: "frontend-developer", message: "should be rejected" },
  });
  if (result.isError) {
    console.log(`PASS  git_commit (missing files -- should reject): correctly rejected (${result.content[0].text.slice(0, 90)})`);
  } else {
    failures++;
    console.log(`FAIL  git_commit (missing files -- should reject): expected isError, got: ${JSON.stringify(result)}`);
  }
}

// --- Process orchestration tools (subagent-dispatch branch, 2026-09-07) -----

// run_tests / run_build against a scratch package.json in the workspace --
// no playwright.config.* present, so run_tests falls back to `npm test`.
await fs.writeFile(
  path.join(workspace, "package.json"),
  JSON.stringify(
    {
      name: "smoke",
      scripts: {
        test: "node -e \"console.log('2 passed, 0 failed')\"",
        build: "node -e \"console.log('built ok')\"",
      },
    },
    null,
    2
  )
);
const testsResult = await step("run_tests (npm test fallback, regex-parsed)", () =>
  client.callTool({ name: "run_tests", arguments: { agent_slug: "test-writer" } })
);
if (testsResult) {
  const parsed = JSON.parse(testsResult.content[0].text);
  if (parsed.parsed !== true || parsed.passed !== 2 || parsed.failed !== 0) {
    failures++;
    console.log(`FAIL  run_tests parsing: expected {parsed:true,passed:2,failed:0}, got ${JSON.stringify(parsed)}`);
  } else {
    console.log(`PASS  run_tests parsing: correctly parsed passed=2 failed=0`);
  }
}
await step("run_build", () => client.callTool({ name: "run_build", arguments: { agent_slug: "backend-developer" } }));

// start_server / check_server / stop_server against a tiny real HTTP server
// -- exercises the readiness probe (port given) actually working, not just
// that the process spawns.
const serverScript = path.join(workspace, "tiny-server.js");
await fs.writeFile(
  serverScript,
  // Bound to 127.0.0.1 explicitly, not left to default to all interfaces --
  // a loopback-only bind doesn't trigger a Windows Firewall consent prompt
  // (which steals focus every time this test runs), unlike an all-interfaces
  // bind. Doesn't affect the real container at all -- Linux, no such prompt.
  "require('http').createServer((req,res)=>res.end('ok')).listen(process.env.PORT||34567, '127.0.0.1');"
);
const startResult = await step("start_server (with readiness probe)", () =>
  client.callTool({
    name: "start_server",
    arguments: {
      agent_slug: "backend-developer",
      name: "smoke-server",
      command: `node ${JSON.stringify(serverScript)}`,
      port: 34567,
      ready_timeout_seconds: 10,
    },
  })
);
if (startResult) {
  const parsed = JSON.parse(startResult.content[0].text);
  if (parsed.ready !== true || parsed.http_status !== 200) {
    failures++;
    console.log(`FAIL  start_server readiness: expected ready=true http_status=200, got ${JSON.stringify(parsed)}`);
  } else {
    console.log(`PASS  start_server readiness: server came up and responded 200`);
  }
}
// Inverted polarity, same reason as the git_commit rejection check above --
// isError is the PASS condition here, so this can't go through step()
// (which always treats isError as failure).
{
  const result = await client.callTool({
    name: "start_server",
    arguments: { agent_slug: "backend-developer", name: "smoke-server", command: "true" },
  });
  if (result.isError) {
    console.log(`PASS  start_server (duplicate name -- should reject): correctly rejected (${result.content[0].text.slice(0, 90)})`);
  } else {
    failures++;
    console.log(`FAIL  start_server (duplicate name -- should reject): expected isError, got: ${JSON.stringify(result)}`);
  }
}
await step("check_server (alive)", () =>
  client.callTool({ name: "check_server", arguments: { name: "smoke-server", port: 34567 } })
);
await step("stop_server", () => client.callTool({ name: "stop_server", arguments: { agent_slug: "backend-developer", name: "smoke-server" } }));
const checkAfterStop = await step("check_server (after stop)", () =>
  client.callTool({ name: "check_server", arguments: { name: "smoke-server" } })
);
if (checkAfterStop) {
  const parsed = JSON.parse(checkAfterStop.content[0].text);
  if (parsed.tracked !== false) {
    failures++;
    console.log(`FAIL  check_server after stop: expected tracked=false, got ${JSON.stringify(parsed)}`);
  } else {
    console.log(`PASS  check_server after stop: correctly untracked`);
  }
}

// dispatch_group: full spawn-a-real-sibling-claude-process path needs the
// actual container image (claude-run, /agents, /skills) -- not available
// here. What IS testable outside the container: the idempotency contract
// that makes this tool safe to call repeatedly -- an agent-role member
// that's already resolved in .project-state.json should be reported as
// such WITHOUT any dispatch attempt, exit code 127 (claude-run not found)
// included, since a resolved member is never dispatched in the first place.
await step("agentStarted (fake code-review, for dispatch_group idempotency check)", () =>
  client.callTool({ name: "agentStarted", arguments: { agent_slug: "code-review" } })
).then(async (started) => {
  if (!started) return;
  const executionId = JSON.parse(started.content[0].text).execution_id;
  await client.callTool({
    name: "agentCompleted",
    arguments: { execution_id: executionId, result: { clean: true } },
  });
});
const dispatchResult = await step("dispatch_group (member already resolved -- no dispatch attempted)", () =>
  client.callTool({
    name: "dispatch_group",
    arguments: {
      caller_agent_slug: "project-manager",
      members: [{ slug: "code-review", path: "validation/code-review" }],
      max_wait_seconds: 2,
    },
  })
);
if (dispatchResult) {
  const parsed = JSON.parse(dispatchResult.content[0].text);
  const member = parsed.members?.[0];
  if (!parsed.complete || member?.status !== "complete") {
    failures++;
    console.log(`FAIL  dispatch_group idempotency: expected an already-complete member reported without dispatch, got ${JSON.stringify(parsed)}`);
  } else {
    console.log(`PASS  dispatch_group idempotency: already-resolved member reported directly, no spawn attempted`);
  }
}

// Whole-pipeline member shape (2026-09-08, closes the gap where
// MANAGE-PIPELINE.md's own top-level dispatch was left hand-rolled): this
// shape resolves via the run's own overall `status`, not `.executions`.
// This script's own earlier requestEscalation call already left status at
// "escalated" (agentCompleted only ever promotes "running" -> "completed",
// deliberately never overwrites an existing escalation -- see that
// handler's own comment) -- so this exercises the OTHER resolved branch:
// an escalated run correctly reported as a resolved ("failed") member
// rather than left "pending" forever.
const pipelineDispatchResult = await step("dispatch_group (whole-pipeline member, run already escalated -- reported as failed, no dispatch attempted)", () =>
  client.callTool({
    name: "dispatch_group",
    arguments: {
      caller_agent_slug: "project-manager",
      members: [{ workflow_path: "/workflows/WORKFLOW.md" }],
      max_wait_seconds: 2,
    },
  })
);
if (pipelineDispatchResult) {
  const parsed = JSON.parse(pipelineDispatchResult.content[0].text);
  const member = parsed.members?.[0];
  if (!parsed.complete || member?.id !== "pipeline" || member?.status !== "failed") {
    failures++;
    console.log(`FAIL  dispatch_group whole-pipeline shape: expected a failed 'pipeline' member (run status is 'escalated'), got ${JSON.stringify(parsed)}`);
  } else {
    console.log(`PASS  dispatch_group whole-pipeline shape: escalated run correctly resolved as failed, no spawn attempted`);
  }
}

await step("getProjectState (final)", () => client.callTool({ name: "getProjectState", arguments: {} }));

const stateOnDisk = await fs.readFile(path.join(workspace, ".project-state.json"), "utf8");
const logOnDisk = await fs.readFile(path.join(workspace, ".session-log.jsonl"), "utf8");
console.log(`\n.project-state.json written: ${stateOnDisk.length} bytes`);
console.log(`.session-log.jsonl written: ${logOnDisk.trim().split("\n").length} lines`);

await client.close();
// A just-killed child process (stop_server above) can hold a Windows file
// handle open for a moment after process.kill() returns -- not a
// correctness issue (the real container is Linux, where this race doesn't
// exist), just local test-cleanup timing. Retry rather than let a clean run
// fail on rmdir.
for (let attempt = 0; ; attempt++) {
  try {
    await fs.rm(workspace, { recursive: true, force: true });
    break;
  } catch (err) {
    // Windows' emulated SIGTERM (TerminateProcess under the hood) doesn't
    // release file handles as promptly as a real POSIX signal would, and
    // the delay is genuinely variable run to run -- 20 attempts / 300ms
    // (6s) still wasn't always enough. Widened again rather than treated as
    // a real failure; still a hard stop past a minute if something is
    // actually wrong rather than just slow.
    if (attempt >= 60) throw err;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

console.log(failures === 0 ? "\nALL TOOLS PASSED" : `\n${failures} TOOL(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
