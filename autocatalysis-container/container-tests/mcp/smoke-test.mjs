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

await step("getProjectState (final)", () => client.callTool({ name: "getProjectState", arguments: {} }));

const stateOnDisk = await fs.readFile(path.join(workspace, ".project-state.json"), "utf8");
const logOnDisk = await fs.readFile(path.join(workspace, ".session-log.jsonl"), "utf8");
console.log(`\n.project-state.json written: ${stateOnDisk.length} bytes`);
console.log(`.session-log.jsonl written: ${logOnDisk.trim().split("\n").length} lines`);

await client.close();
await fs.rm(workspace, { recursive: true, force: true });

console.log(failures === 0 ? "\nALL TOOLS PASSED" : `\n${failures} TOOL(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
