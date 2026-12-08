# Pinned Linux env for e2e + visual regression: screenshots only match when
# browser, fonts and OS are identical, so baselines are always made in here.
# Keep the tag in sync with @playwright/test in hugo/package.json.
FROM mcr.microsoft.com/playwright:v1.65.2-noble

# keep in sync with HUGO_VER in the repo-root Dockerfile, HUGO_VERSION in hugo/netlify.toml and
# the radio-t-site Cloudflare Pages project's HUGO_VERSION (dashboard only)
ARG HUGO_VER=0.171.0
ARG TARGETARCH
RUN curl -fsSL "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VER}/hugo_${HUGO_VER}_linux-${TARGETARCH}.tar.gz" \
    | tar -xz -C /usr/local/bin hugo \
 && hugo version

# keep in sync with hugo/.nvmrc and the repo-root Dockerfile (the image ships an older Node)
ARG NODE_VER=26.14.0
RUN arch=$([ "$TARGETARCH" = amd64 ] && echo x64 || echo "$TARGETARCH") \
 && curl -fsSL "https://nodejs.org/dist/v${NODE_VER}/node-v${NODE_VER}-linux-${arch}.tar.gz" \
    | tar -xz -C /usr/local --strip-components=1 \
 && node -v && npm -v

WORKDIR /work
