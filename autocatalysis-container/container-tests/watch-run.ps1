# Live-watch a running container-tests/run-*.sh workflow, from PowerShell.
# Native PowerShell equivalent of watch-run.sh -- that one is a bash script,
# and running it *from* PowerShell (via Git Bash's interpreter) doesn't
# reliably attach a real TTY to stdin, which breaks `tail -f`. This avoids
# bash entirely: Get-Content -Wait is PowerShell's own tail -f, piped
# through the same Node formatter both watchers share.
#
# claude -p (used by run-full-workflow.sh / run-single-agent.sh) buffers its
# own output until the whole session completes -- the shell running one of
# those scripts shows "Container ... Creating/Created" and then nothing
# until the final result. workspace/.session-log.jsonl, by contrast, is
# written directly to the bind-mounted workspace/ as the run happens (see
# container/mcp/project-state-server.js's appendLog), independent of that
# buffering -- tailing it here is the actual way to watch a run live.
#
# Usage (from autocatalysis-container/, in a separate terminal from the one
# running run-full-workflow.sh / run-single-agent.sh):
#   .\container-tests\watch-run.ps1

$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$LogPath = "workspace\.session-log.jsonl"

if (-not (Test-Path $LogPath)) {
    Write-Host "==> Waiting for $LogPath to appear (run a workflow in another terminal)..."
    while (-not (Test-Path $LogPath)) {
        Start-Sleep -Seconds 1
    }
}

Write-Host "==> Watching $LogPath (Ctrl+C to stop)"
Get-Content -Path $LogPath -Wait -Tail 50 | node (Join-Path $PSScriptRoot "lib\format-log-line.mjs")
