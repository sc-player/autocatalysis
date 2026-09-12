# Skill: Pexels Image Sourcing

## Purpose
Source real, relevant, properly licensed photography from Pexels for every
identified image need — never a generated placeholder standing in for a
photo (T1's `photography-studio` shipped with none, visibly the weakest
spot across every T1 run — the entire reason `image-curator.md` exists).
Pexels keys issue instantly, with no review queue.

The Pexels-specific implementation of a conceptual "source real stock
photography" operation — a future second provider would get its own
parallel skill rather than this one growing branches internally.

## Parameters
- `image_needs` — `[{ section, page, count, purpose, orientation_hint }]`, already identified by the caller before invoking this skill (this skill only sources what's already been identified, it doesn't decide what needs an image).
- `tone` — the spec's `design_preferences.tone` (e.g. "elegant, minimal"), used to bias search term choice away from busy/cluttered stock photos that don't match.
- `output_path_pattern` — where to save downloaded files. `"public/images/{section-slug}/{n}.jpg"` for the only caller so far.
- `agent_slug` — the calling agent's own slug, for the per-section `git_commit` in Step 4 below.

## Preconditions
`PEXELS_TOKEN` set in the environment.

## Procedure
For each entry in `image_needs`:
1. Query the API: `GET https://api.pexels.com/v1/search?query=...` with
   `Authorization: $PEXELS_TOKEN` (via `execute_command`, `curl`).
2. Pick results that actually match the section's subject and `tone` —
   not just the first result returned.
3. Download each chosen image via `execute_command` (`curl -o`) into
   `output_path_pattern`, sized reasonably for web use (don't ship a
   6000px source file for a 1200px display slot).
4. Record licensing/attribution per image (photographer name,
   attribution URL) — required for correctness even when Pexels' license
   doesn't legally require displayed attribution.
5. `git_commit(agent_slug, "image-curator: source imagery for <section>")`
   for *this* image need's downloaded files, before moving to the next
   entry in `image_needs` — don't wait until every section is sourced to
   commit the whole batch at once (see BASE-AGENT.md's Universal Work
   Cycle).

If a query returns too few usable results, broaden the search terms
before concluding the need can't be filled — only treat it as stuck after
trying a meaningfully different query.

## Output
Downloaded image files at `output_path_pattern`, plus per-image metadata
(`{ path, source: "pexels", photographer, attribution_url }`) for the
caller to fold into its own manifest.

## Error Handling
- Query returns too few/irrelevant results → retry with broadened or
  rephrased search terms (a genuinely different query, not the same one
  again) before treating it as stuck.
- Rate-limited → back off and retry once; if still rate-limited, escalate
  rather than silently sourcing fewer images than needed.

## Used By
`image-curator.md` (Step 4, the Pexels path) — the only caller so far.
