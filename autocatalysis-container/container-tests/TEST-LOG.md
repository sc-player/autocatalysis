# Test Log — Test Project #1 (Simple Static Page)

Chained Phase A/B testing of the 6-agent `website-workflow.md` sequence,
run manually one agent at a time (separate `claude -p` invocations per
agent, state bridged via the MCP server's persisted `.project-state.json` —
see `../../plans/phase-1/testing-plan.md` and the architecture discussion in
project notes for why this is a stricter test than the real continuous-session
autonomous run).

**Spec under test:** `../../specs/simple-static-page.json` at the time —
path is now `../../specs/tier-0-smoke-test/consulting-firm.json` after two
reorgs (2026-08-22): first into per-tier variant folders, then split further
into a T0 smoke-test spec (this one) vs. T1 specs actually designed to
exercise T1's agent roster. Same file content throughout, just relocated.
See `TESTING-CONVENTIONS.md`, "Tier 0 vs. Tier 1 within Simple Static Page."
**Started:** 2026-08-21 (autonomous session, unattended)

Each entry below is written immediately after that agent's run completes, in
order, so this reflects what actually happened — not a cleaned-up summary
after the fact. Issues found are marked **FIXED** (applied autonomously,
with reasoning) or **NEEDS DECISION** (left for human review).

---

## Step 1: environment-validator — PASS

- Tools: Node v22.23.2, git 2.34.1, gh 2.98.0, vercel 59.3.0, playwright
  1.62.1 — all present, zero exit codes.
- `GITHUB_TOKEN` / `VERCEL_TOKEN` both present (optional, checked anyway).
- Workspace writable; `.git` was missing, initialized it, initial commit
  `e08a79c`.
- No issues. Matches the two prior standalone runs of this agent
  (2026-08-21) — see `implementation-status/CHANGELOG.md` "Resolved this
  session" for the auth-check and git-config fixes that made this a clean,
  one-shot pass.

---

## Step 2: visual-designer — PASS

- Spec had no `brand_colors`; agent defaulted to neutral white/near-black +
  blue accent (`#2563EB`), logged the assumption via `eventLogged`, and
  self-checked contrast (~8.6:1, passes WCAG AA) rather than escalating over
  an ambiguous spec — correct per its own Error Handling section.
- **Verified on disk (not just self-report):** both `design-system/tokens.json`
  and `design-system/components.json` exist, are valid JSON (`node -e
  "JSON.parse(...)"` on both), and match what was reported —
  colors/typography/spacing/breakpoints all present; 6 components enumerated
  (`Nav`, `Hero`, `Features`, `CTA`, `ContactForm`, `Footer`) covering every
  section implied by the spec.
- Committed (`61abd51`), reported via `agentCompleted` with
  `tokens_path` + `components_defined` for the next agent.
- No issues.

---

## Step 3: test-writer — PASS (with a real self-recovered failure)

- Pulled acceptance criteria + visual-designer's component inventory and
  breakpoints correctly via `getPreviousAgentOutput`.
- Scaffolded `playwright.config.ts` (3 viewport projects: mobile 375px,
  tablet 768px, desktop 1920px) + `tests/e2e/` with 3 spec files, 12 base
  tests (36 with the 3 viewport projects), covering all 8 acceptance
  criteria including an axe-core accessibility scan as a documented proxy
  for the spec's Lighthouse requirement (logged the interpretation rather
  than treating it as a blocker).
- **Real failure, self-recovered correctly:** `npx playwright test --list`
  initially failed with `MODULE_NOT_FOUND` (no `package.json` yet). Per its
  own Error Handling section ("check for a Node/npm issue via
  `execute_command`, retry once"), it ran `npm init -y` + installed
  `@playwright/test`/`@axe-core/playwright`, retried, and passed. No
  debugger agent needed — this is exactly the kind of transient
  scaffolding issue `test-writer.md`'s Error Handling section anticipated.
- **Self-corrected its own mistake:** first commit accidentally swept
  `node_modules` into git (232 files). Agent caught this itself before
  reporting, added `.gitignore`, and untracked it in a follow-up commit —
  unprompted, not something I asked it to fix.
- **Verified independently (not just self-report):** `tests/e2e/` has
  exactly the 3 files claimed; `.gitignore` correctly excludes
  `node_modules/`; `git ls-files | grep node_modules` returns 0 (truly
  untracked); ran `npx playwright test --list` myself inside the container
  and got the exact same result claimed — **"Total: 36 tests in 3 files"**,
  zero config errors.
- No open issues.

---

## Step 4: frontend-developer — INTERRUPTED (not pass/fail)

Run was killed externally (session interrupted) mid-execution, not stuck or
erroring. `.project-state.json` still shows execution 4 as `in_progress` —
no `agentCompleted`/`agentFailed` was ever reached.

**Real progress made before interruption** (verified on disk):
- Next.js + Tailwind scaffolded: `package.json`, `next.config.ts`,
  `tailwind.config.ts`, `tsconfig.json`, `postcss.config.js`, `app/`
- `.next/` build output directory exists — a build ran at least once
- `test-results/` exists — Playwright ran at least once
- No commits yet from this agent (`git log` still ends at test-writer's
  `3c4547b`) — working tree has uncommitted scaffolding/component changes

**Not yet known:** whether the build actually succeeds, whether tests pass,
whether it hit a real failure needing the (still-missing) debugger agents.
None of that was reached before the interrupt.

**Next step:** rerun `./container-tests/run-single-agent.sh develop/frontend-developer`
against this same workspace state (don't reset — real progress exists) and
let it continue/redo from here.

### Resumed run (execution #5) — PASS, plus a hang found and fixed manually

Resumed against the same workspace. On resume it recognized the prior
in-progress execution (#4), found the work already complete (component
build + a self-caught CTA contrast fix, committed `ca884ef`), and started a
fresh execution (#5) to independently re-verify rather than blindly
re-doing the work — reasonable recovery behavior.

**A real infrastructure bug was found and fixed mid-run, not by the agent:**
during its verification test pass, a workspace-local `npx playwright
install --with-deps chromium` triggered `apt-get install` (needlessly — the
image already has Chromium's system deps installed globally), which then
hung indefinitely. Root cause: Ubuntu 22.04's `needrestart` package prompts
interactively during `apt-get install` of service-affecting libraries
(`libx11`, `xvfb`, fonts, etc.), and `DEBIAN_FRONTEND=noninteractive`
doesn't survive the `su root -c "..."` escalation this container uses — so
the prompt hangs forever with no tty to answer it. Confirmed via `docker
exec ... ps aux`: the `apt-get` process had `0:00` CPU time after running
21+ minutes — genuinely blocked, not slow. Killed the stuck process tree
manually (`docker exec --user root ... kill -9 <pids>`); the session
recovered immediately (CPU jumped to ~300%) and finished normally.

**This is a real gap, not a one-off:** `execute_command` has no timeout at
all, so *any* hung command (not just this one) silently freezes the whole
session with no automatic recovery. Three fixes were proposed; user decided
to fix the root cause now and defer the generic safety net:

- **FIXED — Dockerfile hardened against `apt-get` hangs.** Added
  `/etc/needrestart/conf.d/no-prompt.conf` (`$nrconf{restart} = 'a'`) plus
  `NEEDRESTART_MODE=a`/`NEEDRESTART_SUSPEND=1` env vars, so `needrestart`'s
  interactive "which services to restart?" prompt can never fire regardless
  of how root gets escalated to (`su`, `sudo`, whatever). **Verified**: full
  image rebuild reinstalled the exact same package set that hung before
  (64s, no hang); a targeted test installing genuinely new service packages
  (`cron`, `rsyslog` — classic `needrestart` triggers) completed in 3.2s
  with zero prompt.
- **FIXED — `BASE-AGENT.md` now tells agents** Playwright's system deps are
  already installed globally, so local installs should never use
  `--with-deps` (removes the most likely trigger for this class of hang in
  the first place).
- **DEFERRED, not fixed** — a timeout + process-group kill on
  `execute_command` itself (the generic safety net for *any* future hang,
  not just this cause). User's call: fix root causes as they're found rather
  than build defensive infrastructure preemptively; revisit if hangs recur.

**Final result:** `npm run build` succeeds; 33/36 Playwright tests pass
(mobile/tablet/desktop). The 3 failures are all the same underlying issue
(`contact-form.spec.ts:14`, once per viewport) and were correctly diagnosed
as a **test-authoring bug, not an app bug**: `toHaveJSProperty('validationMessage',
/.+/)` uses strict deep-equality, which can never match a `RegExp` against a
string value — confirmed by reading Playwright's matcher source and an
isolated repro. The app's native HTML5 validation does produce a correct,
non-empty `validationMessage`; the assertion just can't detect it. Correctly
left `test-writer`'s file alone rather than working around it in app code —
that fix belongs to `test-writer`, out of scope for `frontend-developer`.
**Verified independently:** `.project-state.json` execution #5's recorded
result matches the self-report exactly; no new commits beyond `ca884ef`
(correct — no app changes were needed).

**No debugger agents were needed** for this test project — the only real
failure encountered (`playwright install` hang) was an infrastructure issue
outside any agent's own error-handling scope, not a test/build/runtime/logic
failure of the kind `test-failure-debugger` etc. are meant for.

---

## Step 5: e2e-testing — FAILED (correctly), and it surfaced a real workflow gap

Ran the full gate exactly as specified: `npx playwright test` (33/36 pass,
same 3 `contact-form.spec.ts:14` failures as before, across all 3
breakpoints), `npm run build` (succeeds), console/runtime check (clean, no
errors), responsive check (no overflow at 375/768/1920px). Correctly called
`agentFailed` (not `agentCompleted`) because its own Success Criteria
require *all* tests passing — it does not get to decide the failing test
doesn't count, even though the root cause (same `toHaveJSProperty` regex
misuse) was independently re-confirmed. No commits made, matching its scope
("does not fix issues itself, it reports them precisely").

Two more infra hiccups, both self-recovered without a debugger agent:
Chromium's browser binary was missing in the workspace (fixed with `npx
playwright install chromium` — **no `--with-deps`, confirming the
`BASE-AGENT.md` fix from Step 4 is working**), and the first test run hit
Playwright's `webServer` 60s startup timeout on a cold `next dev` boot
(fixed by warming the `.next` cache once before retrying).

**Real gap this surfaces, not yet resolved — needs a decision:**
`website-workflow.md`'s Decision Points say an E2E Testing failure goes
"Back to Frontend Developer." But `frontend-developer.md`'s own Role
explicitly says it should build to make tests pass and *not* second-guess
test correctness ("they are the actual definition of 'done' here, not your
own judgment of completeness") — which is good, that's what stops an agent
from just weakening assertions to cheat the gate. But it means **nothing in
the current 7-agent set has a clear mandate to fix a test-authoring bug** —
frontend-developer would just re-diagnose the same "not my bug" conclusion
it already reached once, and there's no path back to `test-writer` at all
in the current workflow. This is exactly the kind of concrete, real gap
worth having a debugger/repair agent for — but *which* agent's job "the
test itself is wrong" should be doesn't cleanly match any of the 4 planned
debugger agents (`test-failure-debugger` sounds closest by name, but its
implied job per BASE-AGENT.md's escalation ladder is unclear on this exact
case: a real failing assertion against a real, correct app). Not fixed
here — flagging for a real decision rather than guessing at agent scope.

**Per the workflow's own logic, deployment-agent should NOT run** — Step 6
only proceeds "On Success" from e2e-testing. Stopping the chain here.

---

## Step 6: test-failure-debugger — PASS (first real run of this new agent)

Written specifically in response to Step 5's gap (see above), then run
immediately against the real diagnosed failure — not a synthetic test.

- Independently re-verified the diagnosis via its own isolated repro (bare
  `<input required>`, no app code) before touching anything: confirmed
  `toHaveJSProperty` does strict equality, never regex matching, so a
  correct `validationMessage` string could never satisfy `/.+/ `.
  Separately confirmed `ContactForm.tsx` itself is correct (required
  attributes, native validation, proper success-state gating) — a real app
  bug was ruled out, not assumed absent.
- Classified as **test-authoring bug**, logged the proof via `eventLogged`
  *before* editing (per its own Process), then fixed the assertion mechanics
  (`toHaveJSProperty(..., /.+/)` → `.evaluate()` + `.length > 0` check) —
  same acceptance criterion validated, not weakened or removed.
- **Verified independently:** `git show` on commit `95e12d8` confirms the
  diff is exactly that — a mechanics fix, not a weakened assertion.
- Called `agentCompleted` with the classification and fix summary.

## Step 7: Full suite re-verification — a second real infra bug found and fixed

Reran the full suite independently to confirm 36/36. First attempt: **all
36 failed**, contradicting the debugger's report. Root cause (found via
direct error output, not assumed): `Executable doesn't exist at
/home/dev/.cache/ms-playwright/...` — Chromium was never actually missing
from the *image*, but every fresh `docker compose run --rm` container's
`dev` user has zero access to it, because the build-time global Playwright
install ran as `root` (before `USER dev`), caching browsers under
`/root/.cache` — invisible to `dev`, and re-verified directly (`ls
/root/.cache/ms-playwright` succeeds, `ls /home/dev/.cache` — no such
file). **This explains the recurring "Chromium missing" hiccups
test-writer, frontend-developer, and e2e-testing each separately hit and
self-fixed earlier** — not flakiness, a structural gap that would recur on
every single fresh container indefinitely.

**FIXED:** `Dockerfile` now sets `PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers`
before the Playwright install step (shared location, not tied to any one
user's home dir) and `chmod -R a+rX` on it after install, so it's readable
by any user regardless of which ephemeral container instance asks.
**Verified:** rebuilt, confirmed `dev` can list the browsers directory with
no install step, then reran the full suite fresh — **36 passed (1.2m)**,
real per-test timings (0.7–2.4s each, not instant/fake), no reinstall
needed.

---

## Step 8: deployment-agent — PASS. Test project #1 is complete, end to end.

User provided a real `VERCEL_TOKEN`. Ran `vercel deploy --prod`, verified
the returned URL with `curl` (200), wrote `.deployment-url.txt`, reported
`agentCompleted` with the deployment/inspector URLs. Matches its own
Success Criteria exactly.

**Verified independently, from outside the container entirely:**
`curl -o /dev/null -w '%{http_code}'` → **200**, and the page title
(`<title>Consulting Services That Move You Forward</title>`) matches the
spec. This is a genuinely live, real website, not a self-report.

**Deployment URL:** https://workspace-wine-omega-70.vercel.app

---

## Summary: Test Project #1 (Simple Static Page)

**Result: full pass, end to end, real deployed site.** All 6 workflow
agents plus `test-failure-debugger` executed successfully; every artifact
was independently verified on disk / via direct HTTP request, not just
trusted from self-reports.

**Real things this run found and fixed** (the actual point of testing):
1. `environment-validator`'s auth-var check was testing something Claude
   Code deliberately hides from spawned MCP servers — rewritten.
2. `git init` needed manual `safe.directory`/identity config every fresh
   container — baked into the `Dockerfile`.
3. `apt-get` could hang forever on an interactive `needrestart` prompt with
   zero automatic recovery — fixed at the source in the `Dockerfile`
   (chose this over a generic `execute_command` timeout, deliberately).
4. The workflow had no path to fix a genuinely broken test file — wrote
   `test-failure-debugger`, the first debugging agent, in response to a
   real case rather than speculatively; proved correct on that same case.
5. Fixed-count retry logic ("3 attempts") across `BASE-AGENT.md`,
   `frontend-developer.md`, `project-manager.md`, and `website-workflow.md`
   replaced with a qualitative "out of meaningfully different ideas"
   trigger, after hitting a case correctly resolved on the *first* attempt.
6. Chromium was invisible to the `dev` user on every fresh container
   (root-vs-dev home directory split) — the real cause behind three
   separate agents each hitting and self-fixing the same "missing
   Chromium" hiccup. Fixed at the source in the `Dockerfile`.

**Agents exercised, all passing:** `environment-validator`,
`visual-designer`, `test-writer`, `frontend-developer`, `e2e-testing`,
`test-failure-debugger`, `deployment-agent`. `project-manager`'s role is
implicit (whole-session coordination) — not separately tested here.

**Per `../../plans/phase-1/testing-plan.md`'s Phase C**, this should be run
2 more times for consistency before test project #1 is considered fully
validated. Next: test project #2 (multi-page marketing site), or the
consistency reruns — user's call.

---

## Run 2: Full autonomous unattended run — PASS, zero manual intervention

**The real target design, finally exercised.** Everything above was me
manually invoking one agent at a time via `container-tests/run-single-agent.sh`
(separate `claude -p` process per agent). This run instead used the new
`container-tests/run-full-workflow.sh`: one continuous session, given only
`/workflows/website-workflow.md` and told to self-orchestrate the entire
6-step sequence autonomously. Preceded by two changes made specifically to
de-risk this: (1) `execute_command` output capped at ~8000 chars (head+tail)
to control context growth across a long multi-agent session, verified with
a standalone truncation check; (2) archived the prior manual-chain run's
workspace to `../../../autocatalysis-runs/` and started this run from a
genuinely blank workspace, so this is a real test of full-sequence
orchestration, not resumption of already-completed work. Also fixed:
`README.md`'s example command used `--bg`, which would have killed the run
the moment it returned (since `docker compose run --rm` tears the container
down as soon as its foreground process exits) — switched to plain `-p`.

**Result: all 6 steps completed, zero failures, zero escalations, zero
manual intervention.** `environment-validator` → `visual-designer` →
`test-writer` → `frontend-developer` → `e2e-testing` → `deployment-agent`,
all `agentCompleted`, no debugger agent needed.

**A genuinely new bug, found and fixed correctly, unprompted:**
`frontend-developer` hit `lighthouse.spec.ts` scoring performance 0.
Isolated repro (running the Lighthouse CLI by hand) proved this was
`NO_TRACING_STARTED` — a Chrome tracing failure caused by the container's
`/dev/shm` being only 64MB (a known Docker+Chrome issue), not an actually
slow page (accessibility scored 100 the whole time). Fixed by adding
`--disable-dev-shm-usage` to the Lighthouse Chrome flags, *and* added an
explicit `runtimeError` assertion so this fails loudly instead of silently
reporting a misleading low score if it recurs elsewhere. Re-verified
manually before committing: performance 0.98, accessibility 1.0, no error.

**The new `/spec-input` testing convention worked exactly as designed:**
`test-writer` wrote a test for it (from the spec's own acceptance criterion,
no special-casing needed) and `frontend-developer` built it as an ordinary
page (from the spec's own page list). **Verified independently, live:**
`curl` to `/spec-input` on the production URL returns 200 and contains the
real spec content (`test-simple-static-page`). Confirms the whole point of
this convention — no agent file needed to know about "testing mode" for it
to work; it was indistinguishable from any other page requirement.

**Deployed to the same production URL as Run 1** (same Vercel project name,
`--prod` promotes the new build to the existing alias — expected, not a
bug): https://workspace-wine-omega-70.vercel.app — verified both `/` and
`/spec-input` return 200 with live, current content.

**Open question this raises:** the `/dev/shm` size issue could in principle
affect other Chrome-based tooling in this container beyond Lighthouse
(Playwright's own browser launches didn't hit it here, but might under
different load). Worth considering `shm_size: 1gb` in `docker-compose.yml`
as a container-level root-cause fix later, matching how we fixed `apt-get`
and Chromium's path — not urgent since the agent's own fix already works
and fails loudly if it recurs.

---
