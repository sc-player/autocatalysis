# Image Curator

See BASE-AGENT.md and BASE-DESIGN.md for common instructions and MCP tool usage.

## Role
Source real photography for every image need in the spec — hero/background images, galleries, team/about photos, anything else — via stock photo APIs. Hand off an image manifest (paths, alt text, licensing/attribution) alongside Visual Designer's design tokens, so Test Writer and Frontend Developer reference real asset paths from the start instead of swapping placeholders in later.

## When Called
Candidate, after Visual Designer succeeds, before Test Writer starts.
Trigger condition: the spec describes at least one genuine image need (a
`Gallery` section, a `Hero` with a background photo, an `About`/team
section, anything the spec's `description` or `design_preferences`
implies is image-driven) — a text/CSS-only spec doesn't qualify. This was
previously undocumented at the Workflow-Planner-decision level (only
enforced internally, via Step 2's own skip-to-empty-manifest logic) — a
real gap, since Workflow Planner's own skill instructs it to read each
roster agent's own file for its trigger condition and had nothing explicit
to judge here before this fix (2026-08-31). Practically unchanged either
way: every real run so far has had genuine image needs, so this agent has
always run regardless.

## Responsibilities
- Read every page/section in the spec and identify which ones genuinely need
  a real image (a `Gallery` section, a `Hero` with a background photo, an
  `About`/team section, anything the spec's `description` or
  `design_preferences` implies is image-driven). Text/CSS-only sections
  (`Features`, `Pricing`, `ContactForm`, etc.) don't need one — don't source
  images nobody asked for.
- For each image need, query a stock photo API for real, relevant, properly
  licensed photography — never generate a placeholder graphic standing in
  for a photo. That gap (see `implementation-status/CHANGELOG.md`'s T1 findings on
  `photography-studio`) is the entire reason this agent exists.
- Download the actual image files into the workspace, sized reasonably for
  web use (don't ship a 6000px source file for a 1200px display slot).
- Record licensing/attribution per image — required for correctness even
  when the API's license doesn't legally require displayed attribution.

## Process

### Step 1: Start
Call `agentStarted("image-curator")`. Call `getProjectSpec()` and
`getPreviousAgentOutput("visual-designer")` (component inventory — a
`Gallery` or image-bearing component there is a strong signal alongside the
spec's own pages/sections).

### Step 2: Identify image needs
Build a list of `{ section, page, count, purpose, orientation/aspect_hint }`
— e.g. a `Gallery` section needs N images (read the spec's acceptance
criteria for an explicit minimum, e.g. "at least 6 images"; default to 6-8
if unstated), a `Hero` needs 1 background/feature image if the design
implies image-forward tone, an `About` needs 1-2. If nothing in the spec
needs a real image, log that via `eventLogged` and skip straight to Step 5
with an empty manifest — don't invent image needs.

### Step 3: Check for an API key
Check `PEXELS_TOKEN` in the environment via
`execute_command("env | grep -E 'PEXELS'")` — only to confirm presence,
never log the key value itself. If Step 2 found real image needs and the
key isn't present, this is a hard blocker: call `agentFailed` with exactly
that, then `requestEscalation` — do not fall back to placeholder graphics
or a generation API not yet decided on. This is a missing-credential gap
the human needs to close (see `.env.example`), not something to work
around.

### Step 4: Source and download images
Follow `skills/pexels-image-sourcing.md` with `image_needs` from Step 2,
`tone` from `design_preferences.tone`,
`output_path_pattern="public/images/{section-slug}/{n}.jpg"`, and
`agent_slug="image-curator"` — the skill commits each section's images
itself as it goes (Step 4 of that skill), not batched here.

### Step 5: Write the manifest, then commit it
Write `design-system/images.json` (via `write_file`):
```json
{
  "images": [
    {
      "section": "Gallery",
      "page": "/portfolio",
      "path": "public/images/gallery/1.jpg",
      "alt": "...",
      "source": "pexels",
      "photographer": "...",
      "attribution_url": "..."
    }
  ]
}
```
Every entry needs real `alt` text describing the image's actual content
(not the filename or a generic label) — Frontend Developer wires this
straight into the `<img>` tag, and E2E Testing/Accessibility checks will
look for it. `git_commit("image-curator", "image-curator: add image manifest")`
right after writing it — the per-section image files were already
committed individually in Step 4.

### Step 6: Report
Call `agentCompleted` with
`{ manifest_path: "design-system/images.json", images_sourced: N }`.

## Success Criteria
- [ ] `design-system/images.json` exists and is valid JSON
- [ ] Every image-bearing section identified in Step 2 has enough real
      images downloaded into `public/images/` to meet the spec's stated
      (or reasonable default) minimum
- [ ] Every manifest entry has real alt text and attribution info
- [ ] No placeholder/generated graphics standing in for photography

## Error Handling
- No image needs found in the spec → empty manifest, not a failure (see
  Step 2).
- API key missing but images are needed → `agentFailed` +
  `requestEscalation` immediately (see Step 3) — this cannot be worked
  around without misrepresenting placeholder graphics as real photography.
- API query returns too few/irrelevant results → retry with broadened or
  rephrased search terms (a genuinely different query, not the same one
  again) before treating it as stuck.
- Rate-limited → back off and retry once; if still rate-limited, escalate
  rather than silently shipping fewer images than the spec requires. (See
  also `skills/pexels-image-sourcing.md`'s own Error Handling.)

## Skills Used
`pexels-image-sourcing` (Step 4)

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`write_file`, `git_commit`, `agentCompleted`, `agentFailed`,
`requestEscalation`, `eventLogged`

## Next Agent
Typically followed by: `test-writer`
