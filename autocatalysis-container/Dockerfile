# Autocatalysis - Step 1 container
#
# NOTE: verify the exact Claude Code CLI package name/version and the current
# recommended install method against docs.claude.com before first build —
# pinned here as a placeholder for the install shape, not a guaranteed-current
# package reference.

FROM ubuntu:22.04

ARG NODE_MAJOR=22
ENV DEBIAN_FRONTEND=noninteractive
ENV NEEDRESTART_MODE=a
ENV NEEDRESTART_SUSPEND=1

# Playwright defaults to caching browsers under the current user's home dir
# (~/.cache/ms-playwright). The global install below runs as root (before
# `USER dev`), so without this, the browsers land in /root/.cache — invisible
# to the `dev` user who actually runs everything at runtime, and every
# workspace-local `npm install` (test-writer, frontend-developer, etc.) would
# need to re-download the ~100MB Chromium binary from scratch on every fresh
# container. A shared, explicit path — baked into the image, readable by any
# user — fixes both: one download at build time, found regardless of who's
# asking or which ephemeral container instance they're in.
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers

# --- Prevent apt-get from ever hanging on an interactive prompt ------------
# Ubuntu 22.04's `needrestart` package prompts interactively ("which
# services should be restarted?") during apt-get install of service-
# affecting libraries — exactly the kind of packages Playwright's
# `--with-deps` installer pulls in (libx11, xvfb, fonts, etc). This
# container is fully autonomous/non-interactive (no tty, nothing to answer
# a prompt), and DEBIAN_FRONTEND=noninteractive does not reliably survive a
# `su root -c "..."` privilege escalation (which is exactly how Playwright's
# own install script escalates, since sudo isn't installed here) — so
# without this, apt-get can hang forever with zero automatic recovery.
# Config file (not just env vars) because it's read directly by needrestart
# regardless of how the environment got there.
RUN mkdir -p /etc/needrestart/conf.d \
    && printf '%s\n' "\$nrconf{restart} = 'a';" "\$nrconf{ucodehint} = 0;" \
        > /etc/needrestart/conf.d/no-prompt.conf

# --- Base OS + build essentials ---------------------------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        gnupg \
        git \
        build-essential \
        unzip \
        jq \
    && rm -rf /var/lib/apt/lists/*

# --- Node.js -----------------------------------------------------------------
RUN curl -fsSL https://deb.nodesource.com/setup_${NODE_MAJOR}.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# --- GitHub CLI ----------------------------------------------------------------
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
        -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
        > /etc/apt/sources.list.d/github-cli.list \
    && apt-get update && apt-get install -y --no-install-recommends gh \
    && rm -rf /var/lib/apt/lists/*

# --- Global npm tooling: Vercel CLI, Claude Code CLI, MCP client deps ---------
RUN npm install -g \
        vercel \
        @anthropic-ai/claude-code

# --- Playwright + Chromium ------------------------------------------------
RUN npm install -g playwright \
    && npx --yes playwright install --with-deps chromium \
    && chmod -R a+rX /opt/playwright-browsers

# --- claude-run: routes CLAUDE_AUTH_TOKEN (API key or OAuth token) to the
# correct env var before invoking claude. See container/bin/claude-run.sh. --
COPY container/bin/claude-run.sh /usr/local/bin/claude-run
RUN chmod 0755 /usr/local/bin/claude-run

# --- compute-agent-report.js: attributes per-agent cost/time for the
# Reporting agent. See container/bin/compute-agent-report.js and
# agents/management/reporting.md's Step 2b. Baked in, not bind-mounted
# (like everything else under container/bin/) -- needs an image rebuild to
# pick up a change, unlike container/agents or container/workflows.
COPY container/bin/compute-agent-report.js /usr/local/bin/compute-agent-report.js
RUN chmod 0755 /usr/local/bin/compute-agent-report.js

# --- Non-root user -----------------------------------------------------------
RUN useradd --create-home --shell /bin/bash dev

# Playwright's browsers dir was installed as root at build time and only
# chmod'd a+rX above (read/execute, no write). dev can run the pre-installed
# Chromium fine, but any agent that runs `npx playwright install chromium`
# (harmless no-op when already cached) hits EACCES writing the lock file at
# /opt/playwright-browsers/__dirlock, sending agents on an unnecessary
# diagnostic detour every run (cost ~8min in T1's fitness-studio run — see
# container-tests/ run reports). Chowning to dev makes the no-op an actual
# no-op instead of a false alarm.
RUN chown -R dev:dev /opt/playwright-browsers

USER dev

# /workspace is bind-mounted from the host, so its owning UID won't match
# `dev` inside the container — git refuses to operate on such directories by
# default ("dubious ownership"). Pre-approving it, and setting a default
# committer identity, means environment-validator's `git init` succeeds on
# the first try instead of every agent run needing to rediscover this fix.
RUN git config --global --add safe.directory /workspace \
    && git config --global user.name "Autocatalysis Agent" \
    && git config --global user.email "agent@autocatalysis.local"

WORKDIR /workspace

# agents/, workflows/, and workspace/ are bind-mounted at run time (see
# docker-compose.yml) rather than baked in here — that's what makes this the
# "local" image. A future cloud image variant would bake agents/workflows
# into the image instead of mounting them.

CMD ["bash"]
