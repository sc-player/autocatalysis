# Testing Conventions

Conventions for how test projects (under `../../specs/`) are authored,
distinct from the actual container/agent implementation. Agent instructions
should never need to know a build is a "test" — every convention here works
by being a normal spec requirement, indistinguishable from any other page a
customer might ask for. Real customer specs simply won't include it.

## Input verification page

**Testing only — a spec-authoring convention, not an agent capability.**
Every test spec should include, as an ordinary page requirement (in
`requirements.pages`, same as any other page), a page that renders the full
spec JSON so a human can directly compare the live site against its input
without digging through logs.

**How:** add a page to the spec like any other, e.g.:
```json
{
  "name": "Spec Verification",
  "path": "/spec-input",
  "sections": ["RawSpecDump"]
}
```
and an acceptance criterion describing it, e.g.: *"A page at `/spec-input`
renders the complete project spec JSON exactly as provided; it does not
need to be linked from site navigation, just reachable by URL."*

That's it — no flag, no testing-mode field, no agent file needs to change.
`frontend-developer` already implements every page listed in the spec; this
is just one more page requirement like any other.

All current and future test specs under `../../specs/` should include this.

## Spec variety within a test tier

**Every test tier gets 3 distinct spec variants, not just 3 identical
reruns.** `plans/step-1/testing-plan.md`'s Phase C calls for running each
test project 3 times "for consistency" — but running the exact same spec
3 times only proves the pipeline is *repeatable*, not that it *generalizes*.
A pipeline can look perfectly consistent while actually being overfit to
one specific spec's wording, structure, or content.

**How:** each tier gets its own subfolder — `specs/{tier-name}/` — holding
3 spec variants with the *same structural complexity* (same rough page
count, section types, acceptance-criteria shape) but genuinely different
content: different business type, tone, and at least one deliberately
varied field per variant (e.g. explicit `brand_colors` vs. `null`, a higher
item count than the "at least N" minimum, `customer_info` populated vs.
`null`). The goal is to exercise paths a single fixed spec never would.

## Tier 0 vs. Tier 1 within "Simple Static Page"

**`specs/tier-0-smoke-test/`** holds one spec (`consulting-firm.json`) kept
separate as a minimal, already-proven pipeline sanity check — the thing to
run first when validating a container/agent change, not meant to exercise
T1's full agent roster. **`specs/tier-1-simple-static-page/`** holds the 3
variants meant to actually exercise T1 (per `implementation-status/AGENT-STATUS.md`'s
tier-mapping table). This split lives *within* the "Simple Static Page"
project type — it is not a 6th tier alongside T1–T5.

**Example — `specs/tier-1-simple-static-page/`:** audited against what
`visual-designer.md` actually reads (`design_preferences`: brand colors,
tone, references) and what `test-writer`/`frontend-developer` have to
build (the spec's `pages[].sections`), not just varied arbitrarily:
- `artisan-bakery.json` — warm/cozy tone, explicit `brand_colors` (tests
  the "spec provides colors" path), adds a `Testimonials` section (a
  component type `consulting-firm.json`, the T0 control, never requires).
- `fitness-studio.json` — bold/energetic tone, no brand colors but an
  explicit `references` field (tests the one `design_preferences` field
  the others never use), adds a `Pricing` section, 5 features (scaling
  past the minimum), `customer_info` populated.
- `photography-studio.json` — elegant/minimal tone, explicit `brand_colors`,
  adds a `Gallery` section with real image assets (genuine performance
  stress, not just text/CSS) and a stricter Lighthouse bar (95 instead of
  90) — specifically closing the gap that `Performance Expert`/
  `Performance Testing` had never been given real work to do across the
  other variants, where Lighthouse always passed comfortably.

Together the 3 variants exercise every field `visual-designer.md` reads
(`brand_colors` present/absent, `tone` always different, `references`
present/absent), give `test-writer`/`frontend-developer` 3 distinct
component sets to build instead of reworded text for identical structure,
and put real performance pressure on the pipeline for the first time.

Consistency testing (Phase C's "run 3x") means: run all 3 variants within
a tier, not the same variant 3 times. If you want *both* generalization and
repeatability confidence, running each variant more than once is fine — just
don't treat 3 runs of one variant as equivalent to testing 3 variants.

## Track cost, run time, and quality for every run

**Three axes to optimize together** (see `plans/step-1/testing-plan.md`'s
Metrics to track) — a change that improves one while quietly regressing
another (e.g. a cheaper model that saves cost but tanks quality, or a
"faster" restructuring that actually just moves cost around) should be
visible, not missed because only one axis got measured. Every `REPORT.md`
should report all three as explicit header fields — extending the existing
`**Spec:**`/`**Run:**`/`**Result:**`/`**Deployed:**`/`**Wall time:**` block
— not leave them implicit in narrative prose:

- **Run time** — already the `**Wall time:**` header field plus the
  Timeline table's per-agent breakdown. No change needed, just don't drop
  it.
- **Cost** — read from `workspace/.claude-usage.json`
  (`container-tests/lib/common.sh`'s `run_claude()` captures this
  automatically as of 2026-08-22 via `--output-format json`). Report
  `total_cost_usd` and the `usage.cache_read_input_tokens` /
  `cache_creation_input_tokens` ratio — the latter is what actually confirms
  whether the single-continuous-session design (`run-full-workflow.sh` plays
  all 9 agent roles in one `claude -p` call) is getting real prompt-cache
  reuse across steps, which matters before considering any restructuring
  toward per-step `--model` tiering (not implemented anywhere in this
  codebase yet). If `CLAUDE_AUTH_TOKEN` is a subscription OAuth token
  (`sk-ant-oat*`), note that `total_cost_usd` won't reflect real spend —
  report raw token counts instead.
- **Quality** — not a single number; report the concrete signals the
  pipeline already produces every run rather than inventing a new metric:
  escalation count (0 = full autonomy), e2e test pass count (`X/X`),
  Lighthouse performance/accessibility scores, and whether all acceptance
  criteria were met. These are already what every `REPORT.md` narrative
  mentions informally (e.g. "37 e2e tests passing," "Lighthouse 100 perf /
  96 a11y," "zero escalations") — this convention just makes them a required
  header field instead of prose color, so runs are comparable at a glance.

This applies going forward; past runs' `REPORT.md` files (which predate
`.claude-usage.json`) aren't being retroactively backfilled with cost data
that was never captured.

## Customer-supplied images (`requirements.customer_assets`)

**A spec field, not a testing-only convention** — a real customer spec can
use this exactly the same way a test spec does; nothing here is
test-mode-only (same principle as the input verification page above, minus
the "testing only" caveat).

`image-curator.md` (2026-09-03) sources customer-supplied photography
before falling back to Pexels stock, via
`requirements.customer_assets: [{ path, applies_to, description }]`.
`path` is workspace-relative (e.g. `customer-assets/hero.jpg`) and must
already exist in `/workspace` by the time Image Curator runs — Phase 1's
whole-directory bind mount (`docker-compose.yml`'s `./workspace:/workspace`)
already provides this for free, no new mount config needed.

**To exercise this in a test run:** put the actual image file(s) under a
`{spec-name}-customer-assets/` folder next to the spec JSON (e.g.
`specs/tier-2-multi-page-marketing-site/marrow-and-vine-bistro-customer-assets/`
sits alongside `marrow-and-vine-bistro.json` — specs are flat files per
tier folder, not one directory per spec, so the assets folder is a named
sibling, not a subfolder), then — same manual step as copying the spec
itself into `workspace/.spec.json` (see `run-single-agent.sh`/
`run-full-workflow.sh`'s own header comments) — also copy that folder's
contents into `workspace/customer-assets/` before starting the run.
Reference the copied path (`customer-assets/...`, not the `specs/` source
path) in the spec's own `customer_assets` entries, since that's the path
Image Curator will actually read at runtime.

This is deliberately Phase 1's stand-in for Phase 2's real upload path —
see `implementation-status/BACKLOG.md`'s resolved "Spec canonicalization"
entry for why a bind-mounted file and a future S3/Blob-materialized one are
the same shape from the agent's own perspective, just seeded differently.

## Testing Dev Advisors: two separate concerns, not one

Dev Advisors (`/agents/advisors/`) are consulted organically, at another
agent's discretion (see `BASE-AGENT.md`'s Decision-Making Framework) —
deliberately no fixed trigger condition, so there's no spec field or
workflow hook to point at and say "this exercises the advisor." A
performance-heavy spec like `photography-studio.json` can only increase
the odds of a real performance problem occurring; it can't make anything
consult `Performance Expert`, because whether to consult one is left
entirely to the calling agent's own judgment. That means testing an
advisor is genuinely two different questions, not one:

1. **Does the advisor agent itself work correctly when invoked?** Test this
   directly and deliberately, the same way as any other agent — via
   `container-tests/run-single-agent.sh advisors/{slug}`, feeding it a
   scenario in the workspace that matches its domain. This validates the
   advisor's own instructions/judgment in isolation, independent of whether
   anything would ever organically call it.
2. **Does the *system* organically reach for advisors when it should?**
   This is a property of the full autonomous workflow, not of any single
   agent — and can't be forced by spec design. Test it by running full
   workflows (`container-tests/run-full-workflow.sh`) across a variety of
   specs and *observing* whether/when Claude chooses to consult an advisor,
   rather than engineering a spec to guarantee it does. A workflow that
   never once reaches for an advisor across many varied runs is itself a
   real finding — either the "organic discovery" framing isn't working, or
   the situations it's meant for haven't come up yet — not something to
   paper over with an explicit trigger rule.
