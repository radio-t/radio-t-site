---
worth: later
added: 2026-12-07
---
# Netlify deploy preview fails on every PR

The `deploy/netlify` check (project dev-radio-t, with "Header rules", "Pages changed" and "Redirect rules")
has reported "Deploy Preview failed" on every built PR since #517 (2026-08-12), on master's toolchain:
#531-#536, #538-#543, #546-#552, #555-#559. #553 and #554 show "canceled", which GitHub reports as
success, and PRs before #517 have no Netlify status at all, so no preview has ever succeeded. The
permanent red check makes every PR look broken and reads as if the PR caused it.

The build settings live in the Netlify dashboard; the repo has no `netlify.toml`. One read of the log
showed the dashboard building with Hugo 0.84.4 and failing on `strings.TrimSpace` in
`hugo/layouts/partials/head.html` (unchanged since eb8204a9). That reading is unconfirmed: the log needs a
Netlify login.

Fix: set the dev-radio-t project's Hugo version to the Dockerfile's `HUGO_VER` and its Node version to the
Dockerfile's base image, or disconnect the project so PRs stop carrying the check.

## Resolved (2026-12-07, #559)

The log confirmed Hugo 0.84.4 from the dashboard's `HUGO_VERSION`. With that fixed, the build still
failed: `config.demo.toml` was a 2021 copy of `config.toml` that missed later settings (the `[security]`
allowance for `content/archives.html`). The dashboard now has `HUGO_VERSION` 0.171.0 and builds with
`hugo --minify --baseURL "$DEPLOY_PRIME_URL"` from the real `config.toml`; `hugo/netlify.toml` keeps the
same settings in the repo (it overrides the dashboard) and `config.demo.toml` is gone.
