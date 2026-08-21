# Autocatalysis - Step 1 container
#
# NOTE: verify the exact Claude Code CLI package name/version and the current
# recommended install method against docs.claude.com before first build —
# pinned here as a placeholder for the install shape, not a guaranteed-current
# package reference.

FROM ubuntu:22.04

ARG NODE_MAJOR=22
ENV DEBIAN_FRONTEND=noninteractive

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
    && npx --yes playwright install --with-deps chromium

# --- claude-run: routes CLAUDE_AUTH_TOKEN (API key or OAuth token) to the
# correct env var before invoking claude. See container/bin/claude-run.sh. --
COPY container/bin/claude-run.sh /usr/local/bin/claude-run
RUN chmod 0755 /usr/local/bin/claude-run

# --- Non-root user -----------------------------------------------------------
RUN useradd --create-home --shell /bin/bash dev
USER dev
WORKDIR /workspace

# agents/, workflows/, and workspace/ are bind-mounted at run time (see
# docker-compose.yml) rather than baked in here — that's what makes this the
# "local" image. A future cloud image variant would bake agents/workflows
# into the image instead of mounting them.

CMD ["bash"]
