# Handoff: Continue T2 (Multi-Page Marketing Site)

Written 2026-08-22, for a fresh Claude Code conversation to pick up with
clean context. **Once you've read and absorbed this doc, delete it** —
handoffs in this project are single-use; keeping stale ones around just
adds clutter. (If you write a new handoff for whoever picks up after you,
say the same thing in it.)

## Where things stand

**T2's first agent and first spec are both built and validated live.**
`image-curator.md` (Design category, step 4 of `website-workflow.md`,
now a 9-step sequence) sources real stock photography via Pexels (preferred
— instant key issuance) or Unsplash (fallback — now gates even Demo-tier
keys behind a ~5-day review, discovered this session) instead of the
placeholder graphics `frontend-developer` shipped for T1's
`photography-studio`. `specs/tier-2-multi-page-marketing-site/aperture-photography-studio.json`
(7 pages, site-wide nav, a static blog, a 10+ image Portfolio gallery) ran
end to end via `run-full-workflow.sh`: **9/9 agents, zero escalations**,
12 real gallery images + 2 About images sourced, deployed to
`workspace-wine-omega-70.vercel.app`. Full account:
`../../autocatalysis-runs/run-2026-08-22_170632-tier2-aperture-photography-SUCCESS/REPORT.md`.
All of this is committed to `master`.

**A real infra bug was found and fixed this session, worth knowing about
even though it's resolved**: `container/mcp/node_modules` is gitignored and
bind-mounted (not baked into the Docker image), so it silently doesn't
survive into a fresh git worktree — every agent's MCP tools vanish, and the
agent, unable to detect this via its own equally-missing reporting tools,
free-styles a confusing native-tool-fallback misdiagnosis instead of a clean
failure. Both launcher scripts (`run-full-workflow.sh`, `run-single-agent.sh`)
now auto-install it via a shared `ensure_mcp_deps` pre-flight check in
`container-tests/lib/common.sh` before any container starts — this can't
live in `environment-validator.md` itself (chicken-and-egg: if the MCP
server never connects, that agent's own `agentFailed`/`requestEscalation`
tools are among the ones missing). If you ever see an agent claim "no MCP
tools are registered" or blame permissions for something that should just
work, check `container/mcp/node_modules` exists before assuming anything
else is wrong.

**Also fixed this session** (see `IMPLEMENTATION-STATUS.md`'s 2026-08-22
notes for full detail, not repeated here): the launcher scripts were
refactored to dedupe shared setup into `container-tests/lib/common.sh`;
`container/workflows/BASE-WORKFLOW.md` now holds what's generic across any
workflow (parallel to `BASE-AGENT.md`); `container-tests/watch-run.sh`
tails `workspace/.session-log.jsonl` live in a separate terminal (the only
channel that actually updates live — `claude -p` buffers everything else,
including MCP server stderr, until the whole session completes); a
recurring secret-leak bug in `environment-validator.md`'s env-var check is
fixed (it now specifies an exact safe command instead of leaving the
implementation to improvisation); `reset-workspace.sh`'s archive path now
resolves via `git rev-parse --git-common-dir` instead of a fixed number of
`../` hops, so it lands in the same shared `../autocatalysis-runs/`
regardless of whether you're in the main checkout or a worktree.

**Debugger agents still unexercised.** `test-failure-debugger` and
`build-error-debugger` have never actually triggered, across T0, all 3 T1
runs, or this T2 run — every real failure so far got self-resolved inside
`frontend-developer` without a hand-off, and this T2 run had zero failures
at all. Carried forward from the previous handoff, still true, still not
blocking — just worth knowing if T2's remaining variants also come back
clean.

## The task

T2 currently has **1 of the recommended 3 spec variants**
(`container-tests/TESTING-CONVENTIONS.md`'s "Spec variety within a test
tier" convention — same structural complexity, genuinely different content,
at least one deliberately varied field per variant — is what got T1 to 3
variants; T2 should get the same treatment, same "start with 1 to prove the
pipeline" discipline T1 itself followed before adding more).

1. Design and write 2 more T2 spec variants under
   `specs/tier-2-multi-page-marketing-site/`. Different business type/tone
   than `aperture-photography-studio.json`, same rough page count (5-8) and
   structural shape (nav, a static blog listing, an image gallery — T2's
   defining requirements per `plans/step-1/testing-plan.md`), with at least
   one deliberately varied spec field per variant (e.g. `brand_colors`
   explicit vs. null, `customer_info` populated vs. null, a different
   `design_preferences.tone`).
2. Run each via `run-full-workflow.sh` (reset workspace first with
   `container-tests/reset-workspace.sh <label>`, watch it live with
   `container-tests/watch-run.sh` in a second terminal if you want to
   follow along).
3. **Build against real encountered need, not speculatively.** T2's other 6
   candidate agents — `UX Designer`, `Integration Developer`,
   `Process Manager`, `Runtime Error Debugger`, `Visual Validation`,
   `Accessibility Testing` (see `IMPLEMENTATION-STATUS.md`'s roster table)
   — are still all unbuilt. `aperture-photography-studio.json` didn't need
   any of them. A spec variant with, say, a newsletter signup or analytics
   embed might genuinely need `Integration Developer`; one that pushes
   nav/routing complexity further might surface a real case for
   `Runtime Error Debugger` or `Visual Validation`. Let the spec's actual
   acceptance criteria decide which agent gets built next, same discipline
   as every agent built so far.
4. Update `IMPLEMENTATION-STATUS.md` as you go (agent built checked off,
   session notes, spec results) — same discipline as T1 and this session.

**Do not commit without asking first** — same standing rule as always in
this repo.

## Process reminders worth carrying forward

- **This session worked out of a git worktree** (`EnterWorktree`), and kept
  the main checkout in sync by copying every changed file over manually
  after each edit. If you're also in a worktree, remember: `.env` is
  gitignored and per-directory, so it won't carry over automatically —
  check the worktree actually has one with a real `PEXELS_TOKEN` before
  assuming image sourcing will work.
- **`container-tests/watch-run.sh`** is new this session — use it. It's the
  only way to actually see a `run-full-workflow.sh`/`run-single-agent.sh`
  invocation progress live; the shell running the script itself only ever
  shows Docker's own "Container Creating/Created" lines, then nothing until
  the final result.
