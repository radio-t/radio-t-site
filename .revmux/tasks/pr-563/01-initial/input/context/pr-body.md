# Keep the theme switch and post lists working when remark42 is unreachable

Previously, when remark42 was unreachable, the site raised two errors, and its error handler sent both to Sentry:

- The theme switch threw `Cannot read properties of undefined (reading 'changeTheme')`, because `comments_embed_controller` called `window.REMARK42.changeTheme` without checking that the embed script had loaded.
- Each avatar strip that scrolled into view left an unhandled `Failed to fetch` rejection from its `/api/v1/find` request.

After this change, the controller updates `remark_config.theme` at once and calls `changeTheme` only when the embed provides it; the widget uses the configured theme when it loads. A failed avatar request leaves the strip empty and clears its `data-loaded` flag, so the next visit to the page tries again. `_remark.scss` is removed: it styled `#remark42` content on the parent page, but the widget renders inside its iframe, so those rules matched nothing.

Verification:

- `ui.spec.ts` blocks all remark42 requests and checks the avatar strip and the theme switch. Each check fails on master and passes with this change.
- The full e2e suite passes in Chromium, Firefox and WebKit, with the screenshot baselines unchanged; three WebKit tests unrelated to this change (player, scroll restore, archives) timed out once under the parallel run and passed on rerun. In Firefox an aborted cross-origin request is logged as a failed CORS request, so the suite's console filter now ignores that message too, as it already ignored Chromium's "Failed to load resource". oxlint and prettier pass.

