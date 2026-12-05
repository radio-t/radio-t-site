# Pinned Linux env for e2e + visual regression: screenshots only match when
# browser, fonts and OS are identical, so baselines are always made in here.
# Keep the tag in sync with @playwright/test in hugo/package.json.
FROM mcr.microsoft.com/playwright:v1.65.2-noble

# keep in sync with HUGO_VER in the repo-root Dockerfile
ARG HUGO_VER=0.160.1
ARG TARGETARCH
RUN curl -fsSL "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VER}/hugo_${HUGO_VER}_linux-${TARGETARCH}.tar.gz" \
    | tar -xz -C /usr/local/bin hugo \
 && hugo version

WORKDIR /work
