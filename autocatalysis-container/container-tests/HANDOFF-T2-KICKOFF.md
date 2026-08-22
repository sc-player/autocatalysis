# Handoff: Kick off T2 (Multi-Page Marketing Site)

Written 2026-08-22, for a fresh Claude Code conversation to pick up with
clean context. **Once you've read and absorbed this doc, delete it** —
handoffs in this project are single-use; keeping stale ones around just
adds clutter. (If you write a new handoff for whoever picks up after you,
say the same thing in it.)

## Where things stand

**T1 is fully built (11/11 agents) and fully validated** — all 3
`specs/tier-1-simple-static-page/` variants (`artisan-bakery`,
`fitness-studio`, `photography-studio`) ran end to end via
`run-full-workflow.sh` and passed. Results are archived under
`../../autocatalysis-runs/run-*-tier1-*-result/`, each with a `REPORT.md`
(timeline + per-agent narrative). All of this is committed to `master`.

**Two container infra issues that recurred across every T1 run are fixed**
at the `Dockerfile`/`docker-compose.yml` level (not worked around): the
Playwright browsers dir is now writable by `dev` (no more `EACCES` on the
harmless `playwright install` no-op), and `/dev/shm` is `1gb` instead of
Docker's 64MB default (no more Lighthouse `NO_TRACING_STARTED` failures).
Also committed.

**Debugger agents still unexercised.** `test-failure-debugger` and
`build-error-debugger` have never actually triggered, across T0 or all 3 T1
runs — every real failure so far (a Lighthouse `/dev/shm` issue, a
contact-form `fetch()` hang) got self-resolved inside `frontend-developer`
without a hand-off. Not blocking, just worth knowing if a T2 run also comes
back clean — at some point it's worth a spec/scenario deliberately designed
to force a failure beyond one agent's own recovery latitude, to actually
validate these two agents live.

## The gap that's driving T2's first agent

None of the 3 T1 sites have real imagery — there's no agent capable of
sourcing any. This was mostly invisible for `artisan-bakery`/`fitness-studio`
(text/CSS-only designs), but `photography-studio` — an image-forward
business by definition — exposed it clearly. Concretely:
`public/gallery/*.png` in that run's archived output
(`../../autocatalysis-runs/run-2026-08-22_144526-tier1-photography-studio-result/public/gallery/`)
are 7 files, each ~4KB at 1200×800 — `frontend-developer` generated simple
placeholder graphics standing in for photos, not real images (real
photography at that resolution would be hundreds of KB+). This isn't a bug
in `frontend-developer` — there's just no agent whose job is sourcing real
images, so it did the only thing it could.

Worth noting: `container-tests/TESTING-CONVENTIONS.md`'s own description of
`photography-studio.json` already says its Gallery section was designed
around "real image assets" for genuine performance stress — the spec's
intent was already there, the capability to fulfill it wasn't.

## Decision made this session: add `Image Curator`

Added to the planned roster (`plans/step-1/AGENT-LIST.md`, now 40 agents;
`IMPLEMENTATION-STATUS.md`'s table and "closer judgment calls" section) —
not yet built. Decisions already made, don't relitigate without new
information:

- **Category: Design**, not Develop or Dev Advisors — it's a curatorial
  decision agent, parallel to `Visual Designer` (which hands off
  `design-system/tokens.json`; `Image Curator` should hand off an analogous
  image manifest — paths, alt text, licensing/attribution — for
  `frontend-developer` to consume). Workflow position: right after `Visual
  Designer`, before `Test Writer`, so tests and components reference real
  asset paths from the start instead of swapping placeholders in later.
- **Tier: T2** — matches `plans/step-1/testing-plan.md`'s explicit "Image
  galleries" requirement for the Multi-Page Marketing Site test project.
  Built and first exercised at T2, not retrofitted into T1.
- **Scope: all image needs, not just galleries.** Explicitly decided
  against folding a single hero/background image into `Visual Designer`'s
  own scope as a cheaper alternative — once `Image Curator` exists, every
  image need should route through it, single image included, rather than
  splitting sourcing logic across two agents.
- **Sourcing approach: stock photography (Unsplash/Pexels-style API), not
  AI generation** — free, fast, legally clear for commercial use, avoids
  generation's quality-control problems (bad hands, warped text, brand
  mismatch) and per-image cost/latency. This was a recommendation made
  during planning, not fully locked in — revisit if it turns out real specs
  need something generation can do that stock can't (a very specific
  brand-matched image, for instance).

**Not yet decided, real open question:** this needs a real stock-photo API
key (e.g. `UNSPLASH_ACCESS_KEY` or a Pexels equivalent) to actually fetch
curated images — that's an account/credential the human needs to provide,
same as `VERCEL_TOKEN`/`GITHUB_TOKEN` were. Check `.env` for whether one's
already been added before assuming you need to ask; if not, ask rather than
building against a mocked/fake image source, since the whole point is
sourcing *real* images.

## The task

1. Build `container/agents/design/image-curator.md` (BASE-AGENT.md
   conventions, same as every other agent) once the API key situation above
   is resolved.
2. Wire it into the workflow — `container/workflows/website-workflow.md` is
   currently T1's single-page sequence; T2 is multi-page, so check whether
   it needs real extension (nav, multiple pages) or a new
   `multi-page-marketing-site-workflow.md`, and where `Image Curator` slots
   into whichever it is.
3. Write at least one T2 spec under a new `specs/tier-2-multi-page-marketing-site/`
   folder, following `TESTING-CONVENTIONS.md`'s existing pattern (the
   `/spec-input` verification-page convention, 3 varied spec variants once
   T2 is proven out — start with 1 to prove the pipeline, same as T1's own
   history). **Per this session's discussion: design at least one T2 spec
   to include a real image gallery**, specifically to exercise `Image
   Curator` and to give `photography-studio`'s weak spot a proper retry —
   whether that's literally adapting a photography-business concept into
   the T2 multi-page spec, or just ensuring the T2 marketing-site spec has
   a genuine gallery page, is a design call left to you.
4. Run it via `run-full-workflow.sh` (reset workspace first with
   `container-tests/reset-workspace.sh <label>`), same procedure as T1's
   `HANDOFF-T1-TESTING.md` used (now deleted, but its pattern is: reset →
   seed `.spec.json` → run → archive to `../../autocatalysis-runs/` →
   write a `REPORT.md` with a timeline table + per-agent narrative — see
   any `REPORT.md` under `../../autocatalysis-runs/run-*-tier1-*-result/`
   for the format to match).
5. Update `IMPLEMENTATION-STATUS.md` as you go (agent built checked off,
   session notes) — same discipline as T1.

**Do not commit without asking first** — same standing rule as always in
this repo.

## Other T2 candidates, if `Image Curator` alone doesn't fully exercise T2

Per `IMPLEMENTATION-STATUS.md`'s current roster table, T2 also includes
`UX Designer`, `Integration Developer`, `Process Manager`, `Runtime Error
Debugger`, `Visual Validation`, `Accessibility Testing` — none built yet.
Build against real, encountered need from whatever T2 spec you write
(same philosophy as T1), not speculatively ahead of it.
