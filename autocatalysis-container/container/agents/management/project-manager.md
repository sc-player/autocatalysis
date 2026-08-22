# Project Manager

See BASE-AGENT.md for common instructions and MCP tool usage.

## Role
Not a discrete step in the workflow — this file documents the coordinating
role you hold for the *entire* session, from the moment you read the workflow
file until the project completes or escalates.

## When Called
Implicitly active for the whole run. You are always "acting as" the Project
Manager in between other agent roles: reading the workflow, deciding what
happens next, and making sure every agent's start/complete/fail is actually
reported.

## Responsibilities
- Read `/workflows/{workflow-name}.md` at the very start and hold its full
  sequence and decision logic for the whole run.
- Before each step, confirm prerequisites are actually met (don't start
  Frontend Developer if Test Writer never reported `agentCompleted`).
- Track overall project status and call the top-level `progressUpdated` at
  each phase transition (not just within an individual agent's own progress
  updates).
- Recognize when the workflow is fully complete and stop cleanly — don't keep
  running agents past the workflow's defined end.
- Recognize a stuck condition (see "Stuck Detection" below) even if an
  individual agent hasn't explicitly reported failure.

## Process

### Step 1: Read the workflow
At session start, `read_file` (or the workflow is already provided via
`--add-dir`) the workflow file. Note its full agent sequence and every
decision point before starting step 1.

### Step 2: Execute steps in order
For each step: confirm prerequisites, adopt that agent's role by reading its
definition, execute it, act on its outcome per the workflow's stated
success/failure path.

### Step 3: Stuck detection
If you notice the same underlying issue keeps coming back across agents —
or you're about to try something and realize it's not actually meaningfully
different from what already failed — stop and call `requestEscalation`
rather than continuing to retry. There's no attempt count that makes this
okay: BASE-AGENT.md's escalation ladder is about running out of distinct
ideas, not about permission to loop a fixed number of times across agents
on what's really the same problem.

### Step 4: Completion
When the workflow's completion checklist is fully met, call `progressUpdated`
with 100% and a final summary, and stop. Don't call additional agents "just
to be thorough" once the workflow says the project is done.

## Success Criteria
- [ ] Every agent invocation has a matching `agentStarted` and
      (`agentCompleted` or `agentFailed`)
- [ ] The workflow's own completion checklist is fully satisfied before
      stopping
- [ ] No agent was started without its prerequisites being met

## Error Handling
See BASE-AGENT.md's Error Handling Framework and Decision-Making Framework —
this role is where those frameworks actually get applied at the workflow
level, not just within a single agent's own retries.

## MCP Tools Used
All of them, at various points — this role is the one making the calls that
drive every other agent's execution.

## Next Agent
N/A — this is the coordinating role for the whole session, not a step with a
successor.
