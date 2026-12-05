import { test, expect, settle } from '../support/fixtures';

// One page per template/content type. Content comes from e2e/fixtures/content.
// Not covered: static/1000, 2024, 2025: standalone pages outside the site bundle.
const PAGES: Record<string, string> = {
  'home': '/',
  'home-page-2': '/page/2/',
  'archives': '/archives/',
  'category-podcast': '/categories/podcast/',
  'podcast': '/p/2026/11/28/podcast-1040/',
  'podcast-1000': '/p/2026/02/14/podcast-1000/',
  'podcast-old': '/p/2008/08/24/podcast-100/',
  'podcast-nogo': '/p/2016/04/16/podcast-492-nogo/',
  'podcast-special': '/p/2011/09/04/podcast-253/',
  'podcast-no-image': '/p/2006/09/05/podcast-1/',
  'prep': '/p/2026/12/01/prep-1041/',
  'prep-special': '/p/2016/08/16/prep-10y/',
  'post-other': '/p/2017/11/27/site-api/',
  'post-others-category': '/p/2012/08/04/podarki-k-iubilieiu/',
  'post-no-category': '/p/2012/06/14/yes-we-did-it/',
  'category-special': '/categories/special/',
  'online': '/online/',
  'about': '/about/',
  'advertising': '/advertising/',
  'api-docs': '/api-docs/',
  'apps': '/apps/',
  'comment-policy': '/comment-policy/',
  'faq': '/faq/',
  'feeds': '/feeds/',
  'info': '/info/',
  'license': '/license/',
  'payment': '/payment/',
  'sponsor': '/sponsor/',
  'ui': '/ui/',
  '404': '/no-such-page/',
};

// Long post lists repeat the same item template: only the top (incl. the online
// banner) is captured, to keep baselines small.
const CAPPED = new Set(['home', 'home-page-2', 'category-podcast']);
const CAP_HEIGHT = 3200;

// Dark desktop is skipped: same CSS as light desktop with other colours, and dark
// mobile already covers the dark stylesheet.
const VARIANTS = [
  { theme: 'light', vp: 'desktop', viewport: { width: 1280, height: 800 } },
  { theme: 'light', vp: 'mobile', viewport: { width: 390, height: 844 } },
  { theme: 'dark', vp: 'mobile', viewport: { width: 390, height: 844 } },
] as const;

for (const { theme, vp, viewport } of VARIANTS) {
  test.describe(`${theme} ${vp}`, () => {
    test.use({ theme, viewport, frozenClock: true });

    for (const [name, url] of Object.entries(PAGES)) {
      test(name, async ({ page }) => {
        await page.goto(url);
        await settle(page);
        const clip = CAPPED.has(name)
          ? { x: 0, y: 0, width: viewport.width, height: CAP_HEIGHT }
          : undefined;
        await expect(page).toHaveScreenshot(`${name}-${theme}-${vp}.png`, { fullPage: true, clip });
      });
    }
  });
}
