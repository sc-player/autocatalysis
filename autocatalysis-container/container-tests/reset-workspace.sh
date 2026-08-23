#!/usr/bin/env bash
# Archive the current workspace/, then reset it to a clean slate.
#
# Usage: ./reset-workspace.sh <archive-label>
#   e.g. ./reset-workspace.sh tier1-artisan-bakery
#
# Archives to <repo-parent>/autocatalysis-runs/run-<timestamp>-<label>/
# (node_modules excluded -- it's reproducible via `npm install` and isn't
# needed to verify agent behavior; large symlink-heavy node_modules trees
# also don't survive a plain `cp`/`rm` round-trip cleanly on Windows/WSL2
# bind mounts). <repo-parent> is resolved via `git rev-parse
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
      node_modules) continue ;;
    esac
    cp -r "$item" "$ARCHIVE_DIR"/
  done
  shopt -u dotglob
else
  echo "    workspace/ already empty, nothing to archive"
fi

purge_dir() {
  local target="$1"
  [ -e "$target" ] || return 0
  if rm -rf "$target" 2>/dev/null && [ ! -e "$target" ]; then
    return 0
  fi
  echo "    plain rm -rf failed on $target (Windows reparse point?), falling back to robocopy purge"
  local winpath
  winpath=$(cd "$(dirname "$target")" && pwd -W 2>/dev/null || pwd)/$(basename "$target")
  powershell.exe -NoProfile -Command "
    \$empty = New-Item -ItemType Directory -Force -Path (Join-Path \$env:TEMP 'reset_ws_empty')
    \$t = '$winpath'
    if (Test-Path \$t) {
      robocopy \$empty.FullName \$t /MIR /NFL /NDL /NJH /NJS | Out-Null
      Remove-Item -Recurse -Force \$t -ErrorAction SilentlyContinue
    }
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
