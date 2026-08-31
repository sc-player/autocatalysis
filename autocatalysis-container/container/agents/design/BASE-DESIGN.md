# BASE-DESIGN

Shared instructions for every agent in `/agents/design/`. Every design agent
says "See BASE-AGENT.md and BASE-DESIGN.md for common instructions" instead
of repeating this content. Parallel to `BASE-VALIDATION.md`/`BASE-DEVELOP.md`/
`BASE-ADVISOR.md`/`BASE-DEBUG.md` — what's specifically shared within the
Design category.

Swept 2026-08-31 (see `implementation-status/BACKLOG.md`), same discipline
as the other four. This is the thinnest of the five category files —
`design/` shares much less across its 5 files than the other categories
did, and most of what looked similar on a skim turned out, on direct
comparison, to already be covered by `BASE-AGENT.md`'s Decision-Making
Framework rather than being a genuine category-specific pattern (see below,
that redundancy was trimmed rather than centralized here).

---

## `write_file` fails → retry once with a corrected path before escalating

The one genuine, near-verbatim shared pattern found: `architecture-designer.md`,
`data-model-designer.md`, `ux-designer.md`, and `visual-designer.md` all
independently state this exact rule. `image-curator.md` is the honest
outlier — it never calls `write_file` in a context where a bad path is the
likely failure mode (its own Error Handling is entirely about
image-sourcing/API concerns instead), so it has no equivalent, correctly.

## What's *not* centralized here, on purpose

4 of 5 files (all but `image-curator.md`) also independently restate a
version of "spec is ambiguous → make the most reasonable interpretation, log
the assumption via `eventLogged`, don't escalate over it." That's real
duplication, but it isn't new — `BASE-AGENT.md`'s own Decision-Making
Framework already states this once, project-wide: "When acceptance criteria
are ambiguous, make the most reasonable interpretation, note the assumption
via `eventLogged`, and continue — don't escalate over ambiguity you can
reasonably resolve yourself." `ux-designer.md` already cited that directly
before this file existed; the other three now do too (trimmed 2026-08-31),
rather than this file re-adding a second copy of a rule `BASE-AGENT.md`
already owns.
