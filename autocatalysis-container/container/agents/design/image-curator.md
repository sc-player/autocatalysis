# Image Curator

See BASE-AGENT.md and BASE-DESIGN.md for common instructions and MCP tool usage.

## Role
Source real photography for every image need in the spec — hero/background images, galleries, team/about photos, anything else. **Customer-supplied photography first** (`requirements.customer_assets`, when the spec provides it — a real customer's own venue/product/team photos beat stock every time), stock photo APIs as the fallback for whatever isn't covered. Hand off an image manifest (paths, alt text, source, licensing/attribution when it applies) alongside Visual Designer's design tokens, so Test Writer and Frontend Developer reference real asset paths from the start instead of swapping placeholders in later.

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
- **Check `requirements.customer_assets` first, for every identified need.**
  A test spec's stand-in for a real customer having uploaded their own
  photography ahead of the run (Phase 2 will materialize an uploaded file
  into the workspace the same way, before a session starts — see Step 2a
  for the exact shape and why the file is already expected to exist). A
  need it covers is customer-supplied, full stop — don't also query Pexels
  for something the customer already provided.
- For every image need `customer_assets` doesn't cover, query a stock photo
  API for real, relevant, properly licensed photography — never generate a
  placeholder graphic standing in for a photo. That gap (T1's
  `photography-studio` shipped with none, visibly the weakest spot across
  every T1 run) is the entire reason this agent exists.
- Either way, the actual image files end up in the workspace at the same
  `public/images/{section-slug}/{n}.jpg` convention — copied for a
  customer-supplied file, downloaded for a stock one — sized reasonably for
  web use (don't ship a 6000px source file for a 1200px display slot).
- Record licensing/attribution per stock image — required for correctness
  even when the API's license doesn't legally require displayed
  attribution. A customer-supplied image has no such licensing step (it's
  already the customer's own), just a `source: "customer"` manifest entry.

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

### Step 2a: Match against `requirements.customer_assets`
Read `requirements.customer_assets` from the spec — `[]`/absent is the
common case (every spec so far), not a degraded one. Each entry is
`{ path, applies_to, description }`: `path` is a workspace-relative path
(e.g. `customer-assets/hero.jpg`) that's already expected to exist —
Phase 1 gets it there via a host bind-mount into `workspace/` before the
run starts (the same mechanism that already seeds `.spec.json` itself);
Phase 2 will later materialize an uploaded file into the same path before
the session starts instead. Either way, this agent just reads a file at a
known path — it doesn't need to know how it got there.

For each Step 2 image need, check whether any `customer_assets` entry's
`applies_to` names that need's `section` — if so, mark that need
customer-supplied and record which file covers it. A need with no matching
entry falls through to Pexels sourcing (Step 4) unchanged.

### Step 3: Check for an API key
Check `PEXELS_TOKEN` in the environment via
`execute_command("env | grep -E 'PEXELS'")` — only to confirm presence,
never log the key value itself. If any image need is *not* covered by
`customer_assets` (Step 2a) and the key isn't present, this is a hard
blocker: call `agentFailed` with exactly that, then `requestEscalation` —
do not fall back to placeholder graphics or a generation API not yet
decided on. This is a missing-credential gap the human needs to close (see
`.env.example`), not something to work around. If `customer_assets`
already covers every image need, this step is moot — skip straight to
Step 4a.

### Step 4: Source and download stock images
Follow `skills/pexels-image-sourcing.md` with `image_needs` limited to the
subset Step 2a left uncovered, `tone` from `design_preferences.tone`,
`output_path_pattern="public/images/{section-slug}/{n}.jpg"`, and
`agent_slug="image-curator"` — the skill commits each section's images
itself as it goes (Step 4 of that skill), not batched here. Skip this step
entirely if Step 2a covered every need.

### Step 4a: Place customer-supplied images
For each need Step 2a marked customer-supplied: `execute_command` a copy
from the `customer_assets` entry's `path` into
`public/images/{section-slug}/{n}.{ext}`, preserving the source file's own
extension (`.jpg`, `.png`, whatever it actually is — this is the customer's
real file, not a photo this agent sourced itself, so don't transcode it
just to match Step 4's literal `.jpg` shorthand). Same target *directory*
convention as Step 4, so downstream agents see no difference in how the
file arrived beyond the extension. Then
`git_commit("image-curator", "image-curator: place customer-supplied image for <section>")`
for that file — same per-unit commit discipline as the Pexels skill's own
Step 4, not batched until Step 5.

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
    },
    {
      "section": "Hero",
      "page": "/",
      "path": "public/images/hero/1.png",
      "alt": "...",
      "source": "customer"
    }
  ]
}
```
A `source: "customer"` entry omits `photographer`/`attribution_url` —
they don't apply. Every entry, regardless of source, needs real `alt` text
describing the image's actual content (not the filename or a generic
label) — Frontend Developer wires this straight into the `<img>` tag, and
E2E Testing/Accessibility checks will look for it.
`git_commit("image-curator", "image-curator: add image manifest")` right
after writing it — the per-section image files were already committed
individually in Steps 4/4a.

### Step 6: Report
Call `agentCompleted` with
`{ manifest_path: "design-system/images.json", images_sourced: N }`.

## Success Criteria
- [ ] `design-system/images.json` exists and is valid JSON
- [ ] Every image-bearing section identified in Step 2 has enough real
      images (customer-supplied and/or stock) in `public/images/` to meet
      the spec's stated (or reasonable default) minimum
- [ ] Every `customer_assets` entry whose `applies_to` matches a real image
      need was used instead of a stock query for that need — never both
- [ ] Every manifest entry has real alt text; every stock (`source:
      "pexels"`) entry also has attribution info
- [ ] No placeholder/generated graphics standing in for photography

## Error Handling
- No image needs found in the spec → empty manifest, not a failure (see
  Step 2).
- API key missing, but every remaining image need is covered by
  `customer_assets` → not a blocker (see Step 3) — proceed via Step 4a
  only.
- API key missing and at least one image need isn't covered by
  `customer_assets` → `agentFailed` + `requestEscalation` immediately (see
  Step 3) — this cannot be worked around without misrepresenting
  placeholder graphics as real photography.
- A `customer_assets` entry's `path` doesn't actually exist in the
  workspace → treat that need as uncovered (fall through to Pexels
  sourcing per Step 4, if a key is present) and `eventLogged` the mismatch
  — don't fail the whole run over one bad path when a stock fallback is
  available; escalate only if that leaves an image need both customer-
  asset-promised and stock-unsourceable (no `PEXELS_TOKEN`).
- API query returns too few/irrelevant results → retry with broadened or
  rephrased search terms (a genuinely different query, not the same one
  again) before treating it as stuck.
- Rate-limited → back off and retry once; if still rate-limited, escalate
  rather than silently shipping fewer images than the spec requires. (See
  also `skills/pexels-image-sourcing.md`'s own Error Handling.)

## Skills Used
`pexels-image-sourcing` (Step 4, for whatever `customer_assets` doesn't
cover)

## MCP Tools Used
`agentStarted`, `getProjectSpec`, `getPreviousAgentOutput`, `execute_command`,
`write_file`, `git_commit`, `agentCompleted`, `agentFailed`,
`requestEscalation`, `eventLogged`

## Next Agent
Typically followed by: `test-writer`
