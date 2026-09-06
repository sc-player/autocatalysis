#!/usr/bin/env bash
# Archive the current workspace/, then reset it to a clean slate.
#
# Usage: ./reset-workspace.sh <archive-label>
#   e.g. ./reset-workspace.sh tier1-artisan-bakery
#
# Archives to <repo-parent>/autocatalysis-runs/run-<timestamp>-<label>/
# (node_modules and .next excluded -- both reproducible via `npm
# install`/`npm run build` and not needed to verify agent behavior; both are
# also large, symlink-heavy trees that don't survive a plain `cp`/`rm`
# round-trip cleanly on Windows/WSL2 bind mounts -- confirmed for real
# 2026-08-24, when a marlowe-finch run's `.next/node_modules` symlinks
# aborted the archive mid-copy before `.next` got the same exclusion
# node_modules already had). <repo-parent> is resolved via `git rev-parse
# --git-common-dir` rather than a fixed number of `../` hops, so this lands
# in the same shared location whether run from the main checkout or a git
# worktree (which sits deeper on disk, e.g. `.claude/worktrees/<name>/`) --
# a fixed relative path silently split T2's archives from T1's on the first
# worktree-based run before this fix.
#
# Then removes workspace/{node_modules,.next,.vercel,.git} and recreates an
# empty workspace/ with just .gitkeep. node_modules/.next/.vercel/.git can
# contain Windows reparse points (symlinks/junctions) that plain `rm -rf`
# can leave in a "directory not empty" state -- this script falls back to a
# robocopy-mirror-empty-dir purge (via PowerShell) when that happens, which
# reliably clears reparse-point loops that `rm`/`rd` choke on.

set -euo pipefail
cd "$(dirname "$0")/.."   # -> autocatalysis-container/

LABEL="${1:?usage: reset-workspace.sh <archive-label>}"
TIMESTAMP=$(date +%Y-%m-%d_%H%M%S)
MAIN_GIT_DIR="$(git rev-parse --path-format=absolute --git-common-dir)"
REPO_ROOT="$(dirname "$MAIN_GIT_DIR")"
RUNS_DIR="$(dirname "$REPO_ROOT")/autocatalysis-runs"
ARCHIVE_DIR="${RUNS_DIR}/run-${TIMESTAMP}-${LABEL}"

echo "==> Archiving workspace/ to $ARCHIVE_DIR (excluding node_modules)"
mkdir -p "$ARCHIVE_DIR"
if [ -n "$(ls -A workspace 2>/dev/null)" ]; then
  shopt -s dotglob
  for item in workspace/*; do
    base=$(basename "$item")
    case "$base" in
      node_modules|.next) continue ;;
      services)
        # Multi-service builds (2026-09-03) put node_modules/.next under
        # workspace/services/<id>/ instead of workspace/'s own top level, so
        # the skip-list above needs applying one level deeper too. This used
        # to be handled by copying `services` wholesale (cp -r) and pruning
        # node_modules/.next out of the archive afterward -- doesn't work on
        # Windows: `cp -r` aborts outright (exit 1 under `set -e`, "cannot
        # create symbolic link") the instant it hits an npm-created
        # node_modules/.bin symlink, before the prune pass ever runs.
        # Confirmed for real 2026-09-04 (quickdesk T7 run). Excluding during
        # the copy itself, not after, is the same fix the sibling .next case
        # already needed above (2026-08-24) -- applying it one level deeper
        # here instead of inventing a different (weaker) pattern.
        mkdir -p "$ARCHIVE_DIR/services"
        for svc_dir in workspace/services/*/; do
          svc_id=$(basename "$svc_dir")
          mkdir -p "$ARCHIVE_DIR/services/$svc_id"
          for svc_item in "$svc_dir"*; do
            svc_base=$(basename "$svc_item")
            case "$svc_base" in
              node_modules|.next) continue ;;
            esac
            cp -r "$svc_item" "$ARCHIVE_DIR/services/$svc_id"/
          done
        done
        continue
        ;;
    esac
    cp -r "$item" "$ARCHIVE_DIR"/
  done
  shopt -u dotglob
else
  echo "    workspace/ already empty, nothing to archive"
fi

# Backstop for any node_modules/.next that still slips through (e.g. a
# service directory layout not anticipated above) -- the copy loop's own
# exclusions are the real fix; this just catches what they'd miss.
find "$ARCHIVE_DIR" -type d \( -name node_modules -o -name .next \) -prune -exec rm -rf {} + 2>/dev/null || true

purge_dir() {
  local target="$1"
  [ -e "$target" ] || return 0
  if rm -rf "$target" 2>/dev/null && [ ! -e "$target" ]; then
    return 0
  fi
  echo "    plain rm -rf failed on $target (Windows reparse point?), falling back to robocopy purge"
  local winpath
  winpath=$(cd "$(dirname "$target")" && pwd -W 2>/dev/null || pwd)/$(basename "$target")
  # robocopy's own exit codes 0-7 all mean success (some combination of
  # "files copied" / "no change needed") -- only 8+ is a real failure. Without
  # explicitly normalizing this, powershell.exe surfaces robocopy's raw exit
  # code as its own process exit code, and under this script's `set -e`, a
  # perfectly successful robocopy run (which almost always returns 1, not 0)
  # kills the whole script right here -- confirmed for real 2026-09-01: the
  # purge itself fully succeeded (node_modules/.next/.vercel/.git were all
  # correctly gone) but the script still died before reaching the final
  # `mkdir -p workspace && touch .gitkeep` step, leaving workspace/ purged
  # but not re-initialized.
  powershell.exe -NoProfile -Command "
    \$empty = New-Item -ItemType Directory -Force -Path (Join-Path \$env:TEMP 'reset_ws_empty')
    \$t = '$winpath'
    if (Test-Path \$t) {
      robocopy \$empty.FullName \$t /MIR /NFL /NDL /NJH /NJS | Out-Null
      Remove-Item -Recurse -Force \$t -ErrorAction SilentlyContinue
    }
    if (\$LASTEXITCODE -ge 8) { exit 1 } else { exit 0 }
  "
}

echo "==> Removing workspace/{node_modules,.next,.vercel,.git}"
purge_dir workspace/node_modules
purge_dir workspace/.next
purge_dir workspace/.vercel
purge_dir workspace/.git

echo "==> Clearing remaining workspace/ contents"
purge_dir workspace
mkdir -p workspace
touch workspace/.gitkeep

echo "==> Done. Archive: $ARCHIVE_DIR"
echo "==> workspace/ reset:"
ls -la workspace/
