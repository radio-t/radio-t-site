import { test as base, expect, type Page } from '@playwright/test';
import { NOW, stubNetwork } from './stubs';

type Theme = 'light' | 'dark';

export const test = base.extend<{ theme: Theme; frozenClock: boolean; guard: void }>({
  theme: ['light', { option: true }],
  // true: Date.now() never moves (stable screenshots); timers still run, so debounce fires, but
  // throttle drops repeated calls until they stop. false: time starts at NOW and flows normally.
  frozenClock: [false, { option: true }],

  context: async ({ context, theme }, use) => {
    await context.addInitScript((t) => {
      // theme is read from localStorage by the inline head script
      // (try: localStorage throws on about:blank and other opaque origins)
      try {
        if (!localStorage.getItem('theme')) localStorage.setItem('theme', t);
      } catch {}
    }, theme);
    await use(context);
  },

  // Every test: stubbed network, clock starting at NOW, and fail on JS errors or
  // unexpected third-party requests.
  guard: [
    async ({ page, context, frozenClock }, use) => {
      const unexpected: string[] = [];
      const errors: string[] = [];
      await stubNetwork(context, unexpected);
      if (frozenClock) await page.clock.setFixedTime(NOW);
      else await page.clock.install({ time: NOW });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        // a request that fails is not a JS error: the browser logs it as "Failed to load resource",
        // or in Firefox as a failed CORS request when it is cross-origin, and an unstubbed
        // third-party request is caught by `unexpected`; <link rel=preconnect> bypasses page.route,
        // and without network WebKit logs its DNS failure (/1000/ page)
        const noise =
          /Failed to load resource|ERR_BLOCKED_BY_CLIENT|Failed to preconnect|CORS request did not succeed/;
        if (m.type() === 'error' && !noise.test(m.text()))
          errors.push(`console.error: ${m.text()}`);
      });
      await use();
      expect(errors, 'JS errors on page').toEqual([]);
      expect(unexpected, 'unstubbed third-party requests').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Wait until async UI (icon sprite, counters, fonts, images) has settled. */
export async function settle(page: Page) {
  const timeout = 5_000;
  await page.waitForLoadState('load', { timeout });
  await page.locator('#icon-play').waitFor({ state: 'attached', timeout });
  await page.waitForFunction(
    () => [...document.querySelectorAll('.remark42__counter')].every((el) => el.textContent !== ''),
    null,
    { timeout }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    // lazy images below the fold never load; decode() on them would hang
    const eager = [...document.images].filter((img) => img.loading !== 'lazy' && !img.complete);
    await Promise.all(eager.map((img) => img.decode().catch(() => null)));
  });
  await page.waitForLoadState('networkidle', { timeout });
}
