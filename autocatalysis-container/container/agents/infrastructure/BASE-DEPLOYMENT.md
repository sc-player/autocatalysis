# BASE-DEPLOYMENT

Shared instructions for the deployment-pipeline trio in `/agents/infrastructure/`
— `deployment-planner.md`, `deployment-executor.md`, `deployment-validator.md`.
**Deliberately not `BASE-INFRASTRUCTURE.md`** — `dependency-resolver.md`,
`environment-validator.md`, `os-troubleshooter.md`, and `process-manager.md`
don't share this pattern; naming it as if it covered the whole category
would overstate what was actually found. Swept 2026-08-31 (see
`implementation-status/BACKLOG.md`), narrower than the other four category
files: one real pattern, not several.

---

## A transient network/API failure gets one retry, then a real response

All three deployment agents call an external API (Vercel CLI, the Neon
API) that can fail transiently for reasons that have nothing to do with
whether the underlying operation is actually wrong. Independently stated 5
times across the three files (`deployment-executor.md`'s `vercel link`,
`vercel env add`, and deploy steps; `deployment-planner.md`'s Neon project
provisioning; `deployment-validator.md`'s `vercel inspect` check): retry
once, since transient network/API issues happen and don't warrant treating
the operation as broken; if it still fails, don't retry again — respond for
real (fail the step, fall back, or escalate, depending on what that
specific failure actually blocks). This is distinct from `BASE-AGENT.md`'s
general escalation ladder (which governs when a whole *agent* hands off to
a debugger) — this is the narrower, lower-level rule for one flaky external
call inside a step that's otherwise working correctly.
