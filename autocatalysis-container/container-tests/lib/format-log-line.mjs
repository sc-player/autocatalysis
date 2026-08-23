#!/usr/bin/env node
// Reads .session-log.jsonl lines from stdin, one JSON object per line, and
// prints one readable line per event. Used by watch-run.sh to live-tail a
// running workflow. A line that isn't valid JSON (shouldn't happen, but
// don't crash the watch over it) is printed as-is.

import readline from "node:readline";

const rl = readline.createInterface({ input: process.stdin });

rl.on("line", (line) => {
  if (!line.trim()) return;
  try {
    const { timestamp, event_type, message, execution_id } = JSON.parse(line);
    const time = typeof timestamp === "string" ? timestamp.slice(11, 19) : "??:??:??";
    const who = execution_id != null ? `[exec ${execution_id}] ` : "";
    console.log(`${time}  ${who}${event_type}: ${message ?? ""}`);
  } catch {
    console.log(line);
  }
});
