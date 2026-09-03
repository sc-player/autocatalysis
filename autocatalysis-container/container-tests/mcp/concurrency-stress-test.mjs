#!/usr/bin/env node
// Concurrency stress test for ../../container/mcp/project-state-server.js —
// spawns TWO separate server processes (mirroring two separate `claude`
// sessions, each of which spawns its own MCP server subprocess over stdio)
// pointed at the SAME workspace directory, then hammers both with
// concurrent, unawaited tool calls to see whether .project-state.json /
// .session-log.jsonl survive concurrent read-modify-write from two
// processes with no coordination. Exists to answer a concrete backlog
// question (implementation-status/BACKLOG.md, "Management thread/session
// separation") with real evidence instead of designing in the abstract.
//
// Run with `node concurrency-stress-test.mjs` (uses this directory's
// existing node_modules, same as smoke-test.mjs).
//
// Exit code 0 = no corruption detected. Non-zero = real corruption found
// (see the printed report for specifics).

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promises as fs } from "node:fs";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.join(__dirname, "..", "..", "container", "mcp", "project-state-server.js");

const CALLS_PER_WORKER = Number(process.env.STRESS_CALLS) || 25; // agentStarted+agentCompleted+eventLogged, each

async function makeClient(workspace, name) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_PATH],
    env: { ...process.env, WORKSPACE_DIR: workspace },
  });
  const client = new Client({ name, version: "0.0.1" });
  await client.connect(transport);
  return client;
}

async function worker(client, label, n) {
  // Fire everything concurrently (Promise.all, not sequential awaits) --
  // the point is to maximize the odds two read-modify-write cycles
  // interleave, both within this client's own server process (if the
  // server handles concurrent requests concurrently) and against the
  // OTHER worker's entirely separate server process.
  const starts = await Promise.all(
    Array.from({ length: n }, (_, i) =>
      client.callTool({ name: "agentStarted", arguments: { agent_slug: `${label}-agent-${i}` } })
    )
  );
  const ids = starts.map((r) => JSON.parse(r.content[0].text).execution_id);

  await Promise.all([
    ...ids.map((id) =>
      client.callTool({
        name: "agentCompleted",
        arguments: { execution_id: id, result: { worker: label } },
      })
    ),
    ...Array.from({ length: n }, (_, i) =>
      client.callTool({
        name: "eventLogged",
        arguments: {
          agent_slug: `${label}-agent-${i}`,
          event_type: "stress_test",
          message: `${label} event ${i}`,
        },
      })
    ),
  ]);

  return ids;
}

async function main() {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "acat-concurrency-"));
  await fs.writeFile(
    path.join(workspace, ".spec.json"),
    JSON.stringify({ projectId: "concurrency-stress-test" }, null, 2)
  );

  console.log(`Workspace: ${workspace}`);
  console.log(`Spawning 2 separate server processes, ${CALLS_PER_WORKER} calls each, fully concurrent...\n`);

  const [clientA, clientB] = await Promise.all([
    makeClient(workspace, "worker-a-client"),
    makeClient(workspace, "worker-b-client"),
  ]);

  const [idsA, idsB] = await Promise.all([
    worker(clientA, "worker-a", CALLS_PER_WORKER),
    worker(clientB, "worker-b", CALLS_PER_WORKER),
  ]);

  await Promise.all([clientA.close(), clientB.close()]);

  // --- Inspect what actually landed on disk ---------------------------------
  let corrupted = false;
  const problems = [];

  let state;
  try {
    const raw = await fs.readFile(path.join(workspace, ".project-state.json"), "utf8");
    state = JSON.parse(raw);
  } catch (err) {
    corrupted = true;
    problems.push(`.project-state.json failed to parse: ${err.message}`);
  }

  const expectedIds = [...idsA, ...idsB];
  const expectedTotal = expectedIds.length;

  if (state) {
    const actualTotal = state.executions.length;
    if (actualTotal !== expectedTotal) {
      corrupted = true;
      problems.push(
        `Expected ${expectedTotal} executions recorded, found ${actualTotal} (${expectedTotal - actualTotal} lost to a race)`
      );
    }

    const seenIds = new Set();
    const duplicates = new Set();
    for (const e of state.executions) {
      if (seenIds.has(e.id)) duplicates.add(e.id);
      seenIds.add(e.id);
    }
    if (duplicates.size > 0) {
      corrupted = true;
      problems.push(`Duplicate execution ids (two agentStarted calls raced on the same id): ${[...duplicates].join(", ")}`);
    }

    const notComplete = state.executions.filter((e) => e.status !== "complete");
    if (notComplete.length > 0) {
      corrupted = true;
      problems.push(
        `${notComplete.length} execution(s) never reached "complete" status (an agentCompleted write was lost): ${notComplete.map((e) => e.id).join(", ")}`
      );
    }
  }

  let logLines = [];
  try {
    const rawLog = await fs.readFile(path.join(workspace, ".session-log.jsonl"), "utf8");
    logLines = rawLog.trim().split("\n").filter(Boolean);
  } catch (err) {
    corrupted = true;
    problems.push(`.session-log.jsonl failed to read: ${err.message}`);
  }

  let badLogLines = 0;
  for (const line of logLines) {
    try {
      JSON.parse(line);
    } catch {
      badLogLines++;
    }
  }
  if (badLogLines > 0) {
    corrupted = true;
    problems.push(`${badLogLines} line(s) in .session-log.jsonl are not valid JSON (interleaved concurrent appends)`);
  }

  // Expected log lines: agent_start + agent_complete per execution, plus one eventLogged line per call
  const expectedLogLines = expectedTotal * 2 + CALLS_PER_WORKER * 2;
  if (logLines.length !== expectedLogLines) {
    corrupted = true;
    problems.push(`Expected ${expectedLogLines} log lines, found ${logLines.length} (some appends were lost or merged)`);
  }

  console.log(`.project-state.json: ${state ? `${state.executions.length} executions recorded` : "UNPARSEABLE"}`);
  console.log(`.session-log.jsonl: ${logLines.length} lines (${badLogLines} malformed)\n`);

  if (corrupted) {
    console.log("CORRUPTION DETECTED:");
    for (const p of problems) console.log(`  - ${p}`);
  } else {
    console.log("No corruption detected -- state and log are consistent across both concurrent workers.");
  }

  await fs.rm(workspace, { recursive: true, force: true });
  process.exit(corrupted ? 1 : 0);
}

main().catch((err) => {
  console.error("Stress test harness itself failed:", err);
  process.exit(2);
});
