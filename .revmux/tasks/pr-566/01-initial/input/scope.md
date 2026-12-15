# Scope

Diff: `git diff 9b30a298500425d640065fdfc5ea75d9dba3aa67...feb4e3ca6dac3e00811eca2da4be76301c0da654`

Scale: +1/-0 across 1 file (hugo/build-cf.sh, the Cloudflare Pages build command).

Read in full:
- hugo/build-cf.sh (the Cloudflare Pages build: npm build, hugo --minify, RSS generation into public/)
- hugo/netlify.toml (the Netlify deploy-preview build, which blocks indexing via robots.txt; separate host, not affected by build-cf.sh)
- hugo/static/robots.txt
- the repo-root Dockerfile and whatever builds production radio-t.com (production is NOT Cloudflare Pages: it is built by the root Dockerfile and served from the Hetzner master via nginx behind Cloudflare CDN)
- hugo/generate_rss.py only as far as what it writes into public/

Facts established before this round (verified by the orchestrator with curl against live hosts on 2026-12-14):
- https://radio-t.com/ is served by nginx (no Pages headers, no X-Robots-Tag), not by the Cloudflare Pages project.
- https://radio-t-site.pages.dev/ (the Pages project's production deployment) currently sends no X-Robots-Tag and is indexed by Google (PR screenshot shows site:radio-t-site.pages.dev results), even though its pages carry <link rel=canonical href=https://radio-t.com/...>.
- Preview deployments of OTHER PRs built without this change (e.g. https://62dfac87.radio-t-site.pages.dev/, https://build-failure-fixes.radio-t-site.pages.dev/) already send `X-Robots-Tag: noindex`: Cloudflare Pages adds it to preview hosts by itself.
- Cloudflare docs (https://developers.cloudflare.com/pages/configuration/headers/): a `_headers` rule whose URL is a path (`/*`) applies to every host of the project, custom domains included; the documented pattern to block only pages.dev hosts is `https://:project.pages.dev/*` plus `https://:version.:project.pages.dev/*`. Whether the radio-t-site Pages project has a custom domain attached cannot be checked from here (dashboard only).

Validation runs separately and may be pending, failed, or unavailable. Treat its status as unknown for this round and judge each finding from the pinned code and its evidence.
