import { test, expect, settle } from '../support/fixtures';

// Turbolinks (in-place page swaps) and quicklink (prefetch of links in viewport).

const markDocument = (page) => page.evaluate(() => ((window as any).__sameDocument = true));
const isSameDocument = (page) => page.evaluate(() => (window as any).__sameDocument === true);
// quicklink uses <link rel=prefetch> or, where unsupported (WebKit), fetch(): watch the network.
// Returns a getter for prefetched page paths (with hash, if the link had one).
const trackPrefetch = (page) => {
  const urls: string[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (req.isNavigationRequest() || url.origin !== new URL(page.url()).origin) return;
    if (url.pathname.endsWith('/')) urls.push(url.pathname + url.hash);
  });
  return async () => {
    const links = await page
      .locator('head link[rel="prefetch"]')
      .evaluateAll((ls: HTMLLinkElement[]) =>
        ls.map((l) => new URL(l.href).pathname + new URL(l.href).hash)
      );
    return [...new Set([...urls, ...links])];
  };
};

test.describe('turbolinks', () => {
  test('link click swaps page in place and new page controllers work', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);

    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/\/p\/2026\/11\/21\/podcast-1039\/$/);
    await expect(page).toHaveTitle(/^Радио-Т 1039 — /);
    expect(await isSameDocument(page)).toBe(true);

    // controllers connected on the swapped-in page: time labels processed, comments embed mounted
    const label = page
      .locator('.post-podcast-content em[data-action="click->podcast#goToTimeLabel"]')
      .nth(1);
    await expect(label).toBeVisible();
    await expect(page.locator('[data-remark42-stub]')).toBeVisible();
    await label.click();
    await expect(page.locator('#player')).toBeVisible();
    await expect(page.locator('#player .player-number a')).toHaveText('1039');
  });

  test('back/forward restore pages without reload', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    await page
      .locator('#navbar .nav-link', { hasText: /архивы/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/archives\/$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.posts-list')).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/archives\/$/);
    await expect(page.locator('[data-target="archives.range"]').first()).toHaveText(/^\d+ – \d+$/);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('theme survives navigation and comments embed is re-created for new page', async ({
    page,
  }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    await page.locator('a[href="/p/2026/11/28/podcast-1040/"]').first().click();
    await expect(page.locator('[data-remark42-stub]')).toBeVisible();
    await page.locator('[data-controller="theme"]').click();

    await page
      .locator('#navbar .nav-link', { hasText: /подкасты/i })
      .first()
      .click();
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/podcast-1039\/$/);
    await expect(page.locator('[data-remark42-stub]')).toBeVisible();
    expect(await isSameDocument(page)).toBe(true);
    const darkMedia = await page
      .locator('link[data-theme="dark"]')
      .evaluateAll((ls: HTMLLinkElement[]) => ls.map((l) => l.media));
    expect(darkMedia).toEqual(['', '']);
    const calls = await page.evaluate(() => (window as any).__remark42.calls);
    expect(calls).toContainEqual(['destroy']);
    expect(calls.at(-1)).toEqual([
      'create',
      'dark',
      'https://radio-t.com/p/2026/11/21/podcast-1039/',
    ]);
  });

  test('external links on swapped-in page open in a new tab', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/podcast-1039\/$/);
    const ext = page.locator('.post-podcast-content a[href^="http"]').first();
    await expect(ext).toHaveAttribute('target', '_blank');
  });
});

test.describe('quicklink', () => {
  test('prefetches same-origin links in viewport', async ({ page }) => {
    const prefetched = trackPrefetch(page);
    await page.goto('/');
    await settle(page);
    await expect.poll(prefetched).toContain('/p/2026/12/01/prep-1041/');
    // same-page anchors (href="#...") are ignored. Note: links to *other* pages with a
    // hash (e.g. /p/.../#comments) are prefetched again; documented current behaviour.
    const urls = await prefetched();
    expect(
      urls.filter((u) => u.startsWith('/#')),
      `prefetched: ${urls}`
    ).toEqual([]);
  });

  test('skips links inside [noprefetch]', async ({ page }) => {
    const prefetched = trackPrefetch(page);
    await page.goto('/archives/');
    await settle(page);
    // wait until quicklink has run (navbar links are in viewport and allowed)
    await expect.poll(prefetched).toContain('/about/');
    const blocked = await page
      .locator('[noprefetch] a')
      .evaluateAll((as: HTMLAnchorElement[]) => as.map((a) => a.pathname));
    const allowed = new Set(
      await page
        .locator('a:not([noprefetch] a)')
        .evaluateAll((as: HTMLAnchorElement[]) => as.map((a) => a.pathname))
    );
    const onlyBlocked = blocked.filter((p) => !allowed.has(p));
    expect(onlyBlocked.length).toBeGreaterThan(0);
    const urls = await prefetched();
    expect(urls.filter((u) => onlyBlocked.includes(u))).toEqual([]);
  });
});
