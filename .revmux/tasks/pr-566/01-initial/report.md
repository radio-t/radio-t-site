# Review: pr-566 / 01-initial

scope: `/Users/umputun/dev.umputun/radio-t.com/radio-t-site/.revmux/tasks/pr-566/01-initial/input/scope.md`

## Minor

### No comment says the `/*` noindex rule covers every host on the Pages project, or that production isn't on Pages

`hugo/build-cf.sh:11`

The new line `printf '/*\n  X-Robots-Tag: noindex\n' > public/_headers` adds `noindex` to every response from the radio-t-site Pages project. Per the Cloudflare `_headers` docs, a path rule (`/*`) applies to every host of the project, custom domains included. So the line is safe only because production radio-t.com is built by the repo-root Dockerfile and served by nginx, not by Pages. Nothing in the script says this. Its header (lines 3-6) still just reads `# build site on cloudflare pages`, which reads like the site's main build. No README or CLAUDE.md in the repo documents the Pages project's role either, so this script is the only place a reader could learn it.

Precedent: the same author's #559 put the index-blocking Netlify build at hugo/netlify.toml:1-2, next to `Production is built by the repo-root Dockerfile, not Netlify.` (git blame c06a2b7d). build-cf.sh now does the same kind of index blocking without the matching note.

Impact: build-cf.sh diverges from the netlify.toml precedent, so a maintainer reading it gets no warning that the `/*` noindex covers every host on the Pages project. Attaching radio-t.com, or any domain meant to rank, as a Pages custom domain is a dashboard-only action, and radio-t.com DNS is already on Cloudflare. If someone did that, every page on the domain would be served with `X-Robots-Tag: noindex`, and deindexing takes weeks to recover from.

Fix: Add a comment above line 11 in the style of netlify.toml, for example: `# Pages serves only the radio-t-site.pages.dev mirror and PR previews; production radio-t.com is built by the repo-root Dockerfile. '/*' applies to every host of this Pages project, custom domains included.` Alternatively, scope the rule to `https://:project.pages.dev/*` and `https://:version.:project.pages.dev/*` as Cloudflare documents, so the constraint is built into the rule itself.

Verifier: Real: build-cf.sh:11 adds a project-wide /* noindex with no note that Pages isn't production, breaking the same author's netlify.toml:1-2 precedent (#559); no README/CLAUDE.md documents the Pages project's role either.

_confidence: 80 | sources: docs+tests | lenses: docs, comments | verdict: refined_

## Open questions

### `/*` noindex applies to every host of the Pages project, including custom domains, not only pages.dev mirrors and previews

`hugo/build-cf.sh:11`

The goal is to stop indexing of the Pages previews and the radio-t-site.pages.dev mirror. Line 11 instead writes a path-only rule, `/*` → `X-Robots-Tag: noindex`, into public/_headers. Cloudflare's headers docs show path-only rules matching on custom domains too (their table matches `/static/*` against `https://custom.domain/static/image.jpg`). So the header goes on every response the project serves, on every host attached to it.

For preview hosts the rule adds nothing: Cloudflare already sends `X-Robots-Tag: noindex` on preview deployments without it. The only host this rule usefully changes is radio-t-site.pages.dev. The extra reach falls on any custom domain the project serves now or later.

The question for the author: is the Pages project ever meant to serve radio-t.com or another real domain, for example as a failover? Nothing in the repo or git history answers this, and the dashboard can't be checked from here. There is a hint that it could be: unlike netlify.toml, which builds with `--baseURL "$DEPLOY_PRIME_URL"`, build-cf.sh builds with the production baseurl `https://radio-t.com` (hugo/config.toml:4). That makes the Pages output a ready drop-in copy of production.

If radio-t.com's DNS were ever pointed at this project, for example during a Hetzner outage, every page and feed would carry noindex. Google would start dropping radio-t.com, and deindexing takes weeks to recover. If the project is only ever a pages.dev mirror, the current form is fine.

The host-scoped form that Cloudflare documents for exactly this purpose covers both pages.dev cases at no extra cost and leaves custom domains untouched.

_confidence: 60 | sources: bugs+impl | lenses: impl_

### noindex rule is path-scoped (/*), so it covers every host the Pages project serves, not just *.pages.dev

`hugo/build-cf.sh:11`

The new line writes `_headers` with the rule `/*` → `X-Robots-Tag: noindex`. Per the Cloudflare Pages headers docs, a path-only rule applies to every host of the project, custom domains included. The documented way to block only the pages.dev hosts is `https://:project.pages.dev/*` plus `https://:version.:project.pages.dev/*`. Preview hosts already get `X-Robots-Tag: noindex` from Cloudflare (verified on 62dfac87.radio-t-site.pages.dev and build-failure-fixes.radio-t-site.pages.dev). In practice, then, this line adds noindex to radio-t-site.pages.dev and to any custom domain attached to the radio-t-site project.

The decision for the maintainer: is the Pages project only a non-indexable mirror, or could it ever serve a real domain? Examples are a custom domain attached in the dashboard, or a failover for radio-t.com, which the maintainers keep buildable (0a88d550 fixed its HUGO_VERSION). Whether a custom domain is attached can only be checked in the dashboard. If one is attached, or ever gets attached, that domain is served with noindex on every page and drops out of search; recovery from deindexing takes weeks. Nothing in build-cf.sh warns about this.

Trade-off: a host-scoped rule needs two lines and keeps the Pages project usable as an indexable fallback later. The `/*` form is simpler and correct as long as the project never serves anything but pages.dev hosts. Today radio-t.com is served by nginx, not Pages, so production is unaffected.

_confidence: 55 | sources: arch+quality | lenses: architecture_

## Sources

| agent | executor | model | effort | tokens | raised | status |
| --- | --- | --- | --- | --- | --- | --- |
| bugs+impl | claude | claude-opus-5-5 (requested opus) | xhigh | 306453 | 1 | ok |
| arch+quality | claude | claude-opus-5-5 (requested opus) | xhigh | 299258 | 1 | ok |
| docs+tests | claude | claude-opus-5-5 (requested opus) | xhigh | 223643 | 1 | ok |
| adversarial-codex | codex | gpt-6.2-sol | xhigh | 68541 | 0 | ok, nothing raised |
