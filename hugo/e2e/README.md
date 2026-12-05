# e2e + visual regression tests

Playwright suite for the Hugo site. Runs in Docker so screenshots are pixel-stable.

```sh
cd hugo
npm run test:e2e          # chromium only (fast)
npm run test:e2e:full     # chromium + firefox + webkit (screenshots: chromium only)
npm run test:e2e:update   # re-record screenshots after an intended visual change
npm run test:e2e -- -g podcast            # extra args go to `playwright test`
npm run metrics           # bundle/page/deps metrics vs metrics/baseline.json (report only)
npm run metrics:update    # re-record the metrics baseline
```

`npm run metrics` covers bundle sizes (raw/gzip/brotli, critical path), JS composition by npm
package (from rollup-plugin-visualizer, treemap at `.analyze/bundle.html`), and per page: requests,
JS/CSS bytes, JS coverage, DOM nodes. It also records dependency counts, outdated packages, `npm audit`
and build time. Timing and memory are medians of 3 loads and still noisy: treat them as rough indicators.

Needs Docker running. The first run builds the image and installs `node_modules` into a
Docker volume (`radio-t-site-e2e-node-modules`). Later runs reinstall only when `package-lock.json` changes.
Failure report: `npx playwright show-report e2e/playwright-report`; traces are in `e2e/test-results/`.

## What it covers

- `tests/visual.spec.ts`: full-page screenshots of every template and page type, light
  desktop (1280), light mobile (390) and dark mobile. Long post lists are capped at 3200px.
  Chromium only (baselines for every browser would bloat the repo): `tests/__screenshots__/chromium/`.
- `tests/player.spec.ts`: player play/pause, time-label seek, ±15s, rate, mute, saved
  progress, close, playback across in-place navigation, live stream.
- `tests/sentry.spec.ts`: the first JS error lazy-loads the Sentry chunk and sends the report (stubbed).
- `tests/a11y.spec.ts`: axe-core WCAG 2.1 A/AA on every page type in both themes, plus open player, search and mobile menu. Colour contrast is not checked (design decision, see the spec).
- `tests/ui.spec.ts`: theme toggle/persistence, mobile menu, search, comment counters,
  last comments, avatars, remark42 embed, pagination, archives, online countdown.
- `tests/navigation.spec.ts`: in-place page swaps (`src/js/nav.js`: controllers re-connect, back/forward, scroll restore, fallbacks,
  theme and comments embed across navigation) and quicklink prefetch, including `[noprefetch]`.
- Every test fails on JS errors and on any third-party request that has no stub.

## Determinism

- **Content**: Hugo serves `fixtures/content/`, a frozen subset of posts (via the `hugo.toml`
  overlay), so new weekly episodes don't change home, archives or pagination. Refresh it only on purpose.
- **Network**: `support/stubs.ts` answers remark42, search, images and mp3 (generated silent
  audio, with Range support). Everything else is blocked and reported.
- **Clock**: starts at `NOW` (Wed 2026-12-02 12:00 UTC). Screenshot tests freeze it.
  Behaviour tests let it run, because `debounce`/`throttle` stop firing when `Date.now()` is frozen.

## Caveat

Baselines were recorded on an arm64 (Apple silicon) host. If this ever runs on amd64 CI,
re-record the baselines there, because small anti-aliasing differences between architectures are possible.
