# Skill: Dependency Resolution

## Purpose
Confirm, resolve, and install a genuinely new dependency the project needs
— a runtime need, a test-only need, or a build-tool need — against the
project's actual dependency manifest and package manager for whatever
stack Deployment Planner chose, verifying the install doesn't break the
existing build, before code gets written against something that was never
actually resolved. The callable-skill form of what `dependency-resolver.md`
covers as a full agent hand-off for the harder case (a non-trivial
peer-dependency conflict, two genuinely ambiguous options) — this skill is
for the common, straightforward case: a clear need, no real ambiguity
about which package, just do it correctly and move on.

## Parameters
- `package_need` — what capability is needed and why an existing
  dependency doesn't already cover it.
- `dependency_kind` — `runtime` | `test` | `build`. Determines which
  section of the manifest it goes into (e.g. `dependencies` vs.
  `devDependencies` for npm) — a test-only assertion library landing in
  the runtime dependency list bloats every production install for
  something the shipped app never uses.
- `agent_slug` — the calling agent's own slug, for the `git_commit` in
  Step 5 below.

## Preconditions
The project's dependency manifest already exists (created by whichever
agent scaffolded the project) and the caller has already read
`getPreviousAgentOutput("deployment-planner")` for the actual framework/
stack decision — this skill resolves *within* whatever stack was already
chosen, it doesn't re-decide the stack itself.

## Procedure

### Step 1: Identify the manifest and package manager for the actual stack
For every project this system has built so far (Node.js via Next.js):
`package.json` + npm, `read_file("package.json")` for current state,
`dependencies` for `runtime`, `devDependencies` for `test`/`build`.
**A future non-Node stack needs its own equivalent here** — a Python
project's `pyproject.toml`/`requirements.txt` + pip, a Go project's
`go.mod`, a Rust project's `Cargo.toml` — not designed yet, since every
real run so far has been Node-based. Extend this step with the real
mapping when a genuinely non-Node spec exists; don't invent it
speculatively now (see `implementation-status/BACKLOG.md`'s note on the
same discipline applied to the container image itself).

### Step 2: Confirm the right package
Identify the specific package and version range that satisfies the need
without conflicting with what's already in the manifest — confirm it's
real, actively maintained, and actually the right tool, not just the
first name that matches a search. Prefer the smallest correct addition —
don't pull in a package that duplicates something already available
(built into the framework already in use, or an existing dependency) for
convenience alone.

### Step 3: Install into the correct section for `dependency_kind`
`execute_command("npm install <package>@<version>")` for `runtime`;
`execute_command("npm install -D <package>@<version>")` for `test`/
`build`.

### Step 4: Verify
For `runtime`/`build`: `execute_command("npm run build")` to confirm the
install didn't break the existing build — a clean install exit code alone
doesn't prove this (the package manager can silently downgrade something
else to resolve a conflict). For `test`: confirm the test suite's own
list/dry-run command still runs without a config error (the same "list,
not full run" bar `test-writer.md` itself uses, since tests may not all
pass yet regardless).

### Step 5: Commit
`git_commit(agent_slug, "<agent_slug>: add <package> for <need>")` — the
manifest/lockfile change, immediately, as its own commit, not left for the
calling agent to notice and fold into an unrelated one.

## Output
`{ package, version, dependency_kind, build_verified: true|false }` for the
caller to fold into its own report.

## Error Handling
- Install succeeds but the build (or test list/dry-run) then fails → this
  is now a build error, not a dependency-resolution problem — don't loop
  on install variations; hand back to the calling agent to classify it the
  way `build-error-debugger` would (likely a peer-dependency/version
  conflict).
- No version satisfies both the new need and existing constraints, or two
  genuinely reasonable package choices exist with no clear winner → this is
  the harder case this skill isn't for — escalate to `dependency-resolver`
  (the full agent) rather than forcing a choice or using `--force`/
  `--legacy-peer-deps` without the calling agent knowingly accepting that
  tradeoff.

## Used By
`backend-developer.md`, `frontend-developer.md`, `integration-developer.md`
(via `BASE-DEVELOP.md`'s "Adding a package dependency not already in the
project" — required whenever any of them needs a package the manifest
doesn't already have, not a discretionary consultation).
