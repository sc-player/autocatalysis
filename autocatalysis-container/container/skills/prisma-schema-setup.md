# Skill: Prisma Schema Setup

## Purpose
Install and write a Prisma schema for the project's persistent data —
matches this project's "well-audited established tool over hand-rolled"
default (same reasoning as the NextAuth default) and gives Backend
Developer type-safe queries and a real migration workflow instead of raw
SQL string-building.

The Prisma-specific implementation of a conceptual "set up the ORM/schema
layer" operation — a future non-Prisma choice (raw SQL, Drizzle) would get
its own parallel skill rather than this one growing branches internally.

## Parameters
- `resources` — the designed resource list: `[{ name, fields: [{name, type}], relationships: [...] }]`, already decided by the caller before invoking this skill (this skill only writes what's already been designed, it doesn't design the schema itself).
- `database_url_env_var` — which env var holds the connection string. `"DATABASE_URL"` for every caller so far.

## Procedure

### Step 1: Install, pinned
`npm install prisma@^6 @prisma/client@^6` (via `execute_command`). **The
version pin matters and is not optional**: unversioned `prisma` resolves
to v7, which removes the `url` property from `schema.prisma` entirely in
favor of a separate `prisma.config.ts` plus a driver adapter (confirmed
via a live smoke test against a real database, 2026-08-23 — v6 works with
the classic pattern below, v7 hard-fails schema validation on it).

### Step 2: Write the schema
Write `prisma/schema.prisma` (via `write_file`) with:
- The datasource block: `provider = "postgresql"`, `url = env("<database_url_env_var>")`.
- The generator block.
- One model per entry in `resources`, each with a primary key and
  `createdAt`/`updatedAt` timestamps at minimum — every table needs these
  basics for a real admin CRUD interface, regardless of what the caller's
  `resources` list explicitly asked for.

### Step 3: Write the lightweight summary
Also write `design-system/schema.json` — a lighter-weight summary
(resource name → fields → relationships) for Backend Developer and
Functional Testing to reference without re-parsing the Prisma file.

## Output
`{ schema_path: "prisma/schema.prisma", summary_path: "design-system/schema.json" }`.
`prisma/schema.prisma` exists, is syntactically valid, and matches
`design-system/schema.json`.

## Error Handling
If `write_file` fails, retry once with a corrected path before escalating
(`BASE-DESIGN.md`'s pattern).

## Used By
`data-model-designer.md` (Step 3) — the only caller so far.
