# BASE-ADVISOR

Shared instructions for every agent in `/agents/advisors/`. Every advisor
says "See BASE-AGENT.md and BASE-ADVISOR.md for common instructions" instead
of repeating this content. Parallel to `BASE-VALIDATION.md`/`BASE-DEVELOP.md`
— what's specifically shared within the Advisor category.

Swept 2026-08-31 (see `implementation-status/BACKLOG.md`), same discipline
as the other two: confirmed by direct text comparison, not assumed. This
category had the strongest case of the three swept that day — two passages
below were **byte-identical across all 9 files**, not just near-verbatim.

`BASE-AGENT.md`'s own Decision-Making Framework already fully covers *when*
and *why* an advisor gets consulted (discretionary, no fixed trigger, at
another agent's own judgment — including being stuck on an approach with no
concrete failure yet). This file covers what none of that does: how an
advisor behaves once invoked, which was independently restated 9 times
rather than centralized anywhere.

---

## Every advisor: see BASE-AGENT.md and BASE-ADVISOR.md

Each advisor's own file should open with exactly this line (replacing what
used to be a 3-line restatement of the Decision-Making Framework pointer in
every file):

> See BASE-AGENT.md and BASE-ADVISOR.md for common instructions and MCP tool
> usage — especially BASE-AGENT.md's Decision-Making Framework, "Consult a
> Dev Advisor," which governs when this agent gets invoked; this file and
> that one, not this agent's own "When Called" section, are the source of
> truth for that.

Each file's own `## When Called` section still states its own trigger
specifics (which agent typically calls it, what situation) — that part is
genuinely domain-specific and stays.

## The standard shape: assess, then a narrow fix or a handed-back recommendation

Every advisor follows the same 4-step process and decision rule, confirmed
identical or near-identical across all 9 files:

1. **Start** — `agentStarted(<own-slug>)`, then read the calling agent's
   actual question plus whatever code/context it concerns.
2. **Assess** — trace the actual situation in the advisor's own domain
   (each file's specifics differ here, correctly — this is the real
   expertise, not boilerplate).
3. **Advise or fix** — **for a narrow, unambiguous issue, fix it directly.
   For a broader structural/design question, hand back a specific
   recommendation for the calling agent to implement — never silently
   redesign or rewrite something beyond the narrow fix.** This exact
   decision rule was independently restated in all 9 files; it's the
   advisor-category equivalent of `BASE-VALIDATION.md`'s "you are a gate,
   not a fixer" — an advisor is a second opinion and a narrow-scope fixer,
   not a co-author of the calling agent's work.
4. **Report** — `agentCompleted` with
   `{ assessed: "...", findings: [...], fixes_applied: [...], recommendation: "..." }`.
   (`typescript-expert.md` extends this with `build_verified: true|false`
   since its own fixes need a real build/typecheck to confirm — a
   documented, deliberate per-file extension of the shared shape, not a
   divergence to "fix.")

## Two more confirmed-shared rules

- **Findings must be concrete, never vague.** Every advisor's first Success
  Criteria bullet enforces this in its own domain's terms (a specific
  file/line/query/component and the actual consequence — never "could be
  more idiomatic/secure/optimized"). State it once here: a finding that
  can't point at a specific location and a specific concrete consequence
  isn't a finding yet.
- **Genuine uncertainty gets said plainly, not disguised as confidence.**
  8 of 9 files independently state some version of "if genuinely unsure,
  say so and recommend the closest established option with its tradeoff
  noted, rather than presenting a guess as settled." `api-design-expert.md`
  is the one deliberate exception — when two REST conventions are equally
  reasonable and the project has no existing precedent, it picks the more
  common one and logs the choice rather than flagging the ambiguity, since
  a committed convention future routes can match is more useful than an
  open question. That's a considered domain call, not an oversight — noted
  here so it isn't mistaken for one.

## Every advisor ends the same way

`## Next Agent` — "Returns control to whichever agent consulted it." Kept
in each file rather than trimmed to a cross-reference here — it's one line,
genuinely useful to see at a glance in the file itself, and cheap enough
that centralizing it would cost more (an extra lookup) than it saves.

## MCP Tools Used — one real, defensible split

6 of 9 advisors list exactly: `agentStarted`, `getPreviousAgentOutput`,
`read_file`, `write_file`, `git_commit`, `agentCompleted`, `eventLogged`.
3 (`security-expert`, `sql-expert`, `typescript-expert`) add
`execute_command` — each plausibly needs to actually run something to
verify a fix (a build/typecheck, a query, a security check), unlike the
other 6, which advise on code without needing to execute anything. A real
split, not an inconsistency — no action needed, just documented here so a
future reader doesn't "fix" it into false uniformity.
