# Scope

Diff: `git diff 099482db656e4b7374d24b3d567724ddc6206502...36e0864cacd5ab9ed1c79a2816f049acb9628437`

Scale: +44/-20 across 6 files (frontend JS controllers, one deleted SCSS partial, Playwright e2e test and fixture).

Read in full:
- hugo/src/js/controllers/avatars_controller.js
- hugo/src/js/controllers/comments_embed_controller.jsx
- hugo/src/js/http-get.js (unchanged; fetchJSON caching/throttling the avatars controller relies on)
- hugo/e2e/support/fixtures.ts
- hugo/e2e/tests/ui.spec.ts (the new test only)
- how remark42's embed script is loaded in hugo/layouts (search for remark42 / remark_config) and how Turbo/in-place navigation reconnects controllers

The PR base is `1` commits behind `master`: code missing from this checkout that exists on the base branch is base drift, not a removal by this PR. (That commit, 1f31e1e5, changes hugo/src/js/http-get.js to add a `fresh` option and touches LastComments.jsx/utils.js.)

Validation runs separately and may be pending, failed, or unavailable. Treat its status as unknown for this round and judge each finding from the pinned code and its evidence.
