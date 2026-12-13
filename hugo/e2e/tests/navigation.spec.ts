import { test, expect, settle } from '../support/fixtures';
import { LAST_COMMENTS } from '../support/stubs';

// In-place navigation (src/js/nav.js: page swaps without reload) and quicklink (prefetch of links in viewport).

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

test.describe('in-place navigation', () => {
  test('link click swaps page in place and new page controllers work', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);

    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/\/p\/2026\/11\/21\/podcast-1039\/$/);
    await expect(page).toHaveTitle(/^Радио-Т 1039 — /);
    expect(await isSameDocument(page)).toBe(true);
    // per-page <head> elements replaced, not accumulated
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      /podcast-1039\/$/
    );
    await expect(page.locator('title')).toHaveCount(1);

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

  test('back restores the scroll position, new pages start at the top', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    const older = page.getByRole('link', { name: 'Раньше', exact: true });
    await older.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => scrollY);
    expect(y).toBeGreaterThan(500);
    await older.click();
    await expect(page).toHaveURL(/\/page\/2\/$/);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('missing pages and non-HTML links get a normal page load', async ({ page }) => {
    const addLink = (href: string) =>
      page.evaluate((h) => {
        const a = document.createElement('a');
        a.href = h;
        a.id = 'test-link';
        a.textContent = 'test link';
        document.querySelector('.page-main')!.prepend(a);
      }, href);
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    await addLink('/no-such-page/');
    await page.locator('#test-link').click();
    await expect(page).toHaveURL(/\/no-such-page\/$/);
    await expect.poll(() => isSameDocument(page)).toBe(false);

    await page.goto('/');
    await settle(page);
    await markDocument(page);
    await addLink('/sitemap.xml');
    await page.locator('#test-link').click();
    await expect(page).toHaveURL(/\/sitemap\.xml$/);
    await expect.poll(() => isSameDocument(page)).toBe(false);
  });

  test('external links on swapped-in page open in a new tab', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/podcast-1039\/$/);
    const ext = page.locator('.post-podcast-content a[href^="http"]').first();
    await expect(ext).toHaveAttribute('target', '_blank');
  });

  test('the sidebar shows comments posted since the previous page', async ({ page }) => {
    let fresh = false;
    const posted = { ...LAST_COMMENTS[0], id: 'new', text: '<p>Новый комментарий</p>' };
    await page.route('https://remark42.radio-t.com/api/v1/last/**', (route) =>
      route.fulfill({ json: fresh ? [posted, ...LAST_COMMENTS] : LAST_COMMENTS })
    );
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    const first = page.locator('.last-comments-text a').first();
    await expect(first).not.toHaveText('Новый комментарий');

    fresh = true;
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await expect(page).toHaveURL(/\/p\/2026\/11\/21\/podcast-1039\/$/);
    expect(await isSameDocument(page)).toBe(true);
    await expect(first).toHaveText('Новый комментарий');
  });
});

test.describe('in-place navigation: overlapping visits and edge cases', () => {
  // slow down same-origin page loads for one path
  const slowPage = (page, path: string, ms: number) =>
    page.route(
      (url) => url.pathname === path,
      async (route) => {
        await new Promise((r) => setTimeout(r, ms));
        await route.continue();
      }
    );

  test('double-click on a slow link leaves no progress bar behind', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await slowPage(page, '/p/2026/11/21/podcast-1039/', 1500);
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().dblclick();
    await expect(page).toHaveURL(/podcast-1039\/$/);
    await expect(page.locator('.nav-progress')).toHaveCount(0, { timeout: 3_000 });
    await page.waitForTimeout(700); // a leaked trickle interval would throw here
  });

  test('a superseded request that fails does not reload its own url', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await markDocument(page);
    // the first request fails only once the second page is shown (no race with a slow machine)
    let release!: () => void;
    const shown = new Promise<void>((r) => (release = r));
    await page.route(
      (url) => url.pathname === '/p/2026/11/21/podcast-1039/',
      async (route) => {
        await shown;
        await route.fulfill({ status: 500, contentType: 'text/html', body: 'error' });
      }
    );
    await page.locator('a[href="/p/2026/11/21/podcast-1039/"]').first().click();
    await page
      .locator('#navbar .nav-link', { hasText: /архивы/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/archives\/$/);
    release();
    await page.waitForTimeout(1_000); // the first request fails meanwhile
    await expect(page).toHaveURL(/\/archives\/$/);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('back/forward through a same-page hash link shows the right page', async ({ page }) => {
    const episode = '/p/2026/11/28/podcast-1040/';
    await page.goto(episode);
    await settle(page);
    await markDocument(page);
    // sidebar comment for the episode being read: a same-page hash link (browser handles it)
    await page.locator(`.last-comments-list-item a[href^="${episode}#"]`).first().click();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await page
      .locator('#navbar .nav-link', { hasText: /архивы/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/archives\/$/);

    const showsEpisode = async () => {
      await expect(page).toHaveTitle(/^Радио-Т 1040 — /);
      await expect(page.locator('.post-podcast')).toBeVisible();
    };
    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await showsEpisode();
    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/$/);
    await showsEpisode();
    await page.goForward();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await showsEpisode();
    await page.goForward();
    await expect(page).toHaveURL(/\/archives\/$/);
    await expect(page.locator('[data-target="archives.range"]').first()).toBeVisible();
    expect(await isSameDocument(page)).toBe(true);
  });

  test('back then forward before the back page loads stays on the forward page', async ({
    page,
  }) => {
    const episode = '/p/2026/11/28/podcast-1040/';
    await page.goto(episode);
    await settle(page);
    await markDocument(page);
    await page
      .locator('#navbar .nav-link', { hasText: /архивы/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/archives\/$/);
    // a theme change empties the navigation cache: Back has to fetch the episode
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('theme:change')));
    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const requested = new Promise<void>((r) => (held = r));
    await page.route(
      (url) => url.pathname === episode,
      async (route) => {
        held();
        await released;
        await route.continue();
      }
    );
    const finished = page.waitForEvent(
      'requestfinished',
      (req) => new URL(req.url()).pathname === episode
    );
    await page.goBack({ waitUntil: 'commit' });
    await requested;
    await page.goForward({ waitUntil: 'commit' });
    await expect(page).toHaveURL(/\/archives\/$/);
    release();
    await finished;
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/archives\/$/);
    await expect(page).toHaveTitle(/^Архивы/);
    await expect(page.locator('[data-target="archives.range"]').first()).toBeVisible();
    await expect(page.locator('.post-podcast')).toHaveCount(0);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('back through a same-page hash link restores each entry’s scroll position', async ({
    page,
  }) => {
    const episode = '/p/2026/11/28/podcast-1040/';
    const scrollTo = async (y: number) => {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(y);
      await page.waitForTimeout(100); // let the scroll event record it
    };
    // JS clicks: Playwright's own click would scroll the link into view first
    const jsClick = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((a: HTMLElement) => a.click());
    await page.goto(episode);
    await settle(page);
    await markDocument(page);
    await scrollTo(150);
    // a comment on this episode in the sidebar: a same-page hash link (the browser handles it)
    await jsClick(`.last-comments-list-item a[href^="${episode}#"]`);
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await scrollTo(600);
    await jsClick('#navbar a[href="/archives/"]');
    await expect(page).toHaveURL(/\/archives\/$/);

    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(600);
    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/$/);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(150);
    await page.goForward();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(600);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('back from a same-page hash link returns to the top when the page was not scrolled', async ({
    page,
  }) => {
    // regression: the entry opened at the top had no saved position, so Back kept the scroll
    const episode = '/p/2026/11/28/podcast-1040/';
    const pageScrollY = () => page.evaluate(() => Math.round(window.scrollY));
    await page.goto(episode);
    await settle(page);
    await markDocument(page);
    await page
      .locator(`.last-comments-list-item a[href^="${episode}#"]`)
      .first()
      .evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect.poll(pageScrollY).toBe(600);
    await page.waitForTimeout(100);

    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/$/);
    await expect.poll(pageScrollY).toBe(0);
    expect(await isSameDocument(page)).toBe(true);
  });

  test('a failed back to an uncached hash entry reloads that page', async ({ page }) => {
    // regression: assign() to the current fragment url only scrolled, leaving the old page shown
    const episode = '/p/2026/11/28/podcast-1040/';
    await page.goto(episode);
    await settle(page);
    await page
      .locator(`.last-comments-list-item a[href^="${episode}#"]`)
      .first()
      .evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await page
      .locator('#navbar a[href="/archives/"]')
      .first()
      .evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(/\/archives\/$/);
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('theme:change')));
    await markDocument(page);
    await page.route(
      (url) => url.pathname === episode,
      (route) =>
        route.request().isNavigationRequest()
          ? route.fallback()
          : route.fulfill({ status: 500, contentType: 'text/html', body: 'error' })
    );

    await page.goBack();
    await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
    await expect(page).toHaveTitle(/^Радио-Т 1040 — /);
    await expect(page.locator('.post-podcast')).toBeVisible();
    expect(await isSameDocument(page)).toBe(false);
  });

  const wheelUp = async (page, dy: number) => {
    const pageScrollY = () => page.evaluate(() => Math.round(window.scrollY));
    const before = await pageScrollY();
    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, -dy);
    await expect.poll(pageScrollY).toBeLessThan(before);
    let last = -1;
    await expect
      .poll(
        async () => {
          const y = await pageScrollY();
          const still = y === last;
          last = y;
          return still;
        },
        { intervals: [250] }
      )
      .toBe(true);
    return last;
  };

  test('scrolling before load stops the scroll restore after a reload', async ({ page }) => {
    // regression: the load-time retry pulled the reader back down after he scrolled up
    const pageScrollY = () => page.evaluate(() => Math.round(window.scrollY));
    await page.goto('/');
    await settle(page);
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(pageScrollY).toBe(500);
    await page.waitForTimeout(100);

    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    await page.route(/^https?:\/\/(?!localhost[:/])/, async (route) => {
      await released;
      await route.fallback();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(pageScrollY).toBe(500);
    const y = await wheelUp(page, 400);
    release();
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    expect(await pageScrollY()).toBe(y);
  });

  const reloadWithPageGrowingAtLoad = async (page) => {
    const pageScrollY = () => page.evaluate(() => Math.round(window.scrollY));
    await page.goto('/');
    await settle(page);
    const target = await page.evaluate(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      document.body.style.paddingBottom = '3000px';
      return max + 1500;
    });
    await page.evaluate((y) => window.scrollTo(0, y), target);
    await expect.poll(pageScrollY).toBe(target);
    await page.waitForTimeout(100);
    await page.addInitScript(() =>
      window.addEventListener('load', () => (document.body.style.paddingBottom = '3000px'))
    );
    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    await page.route(/^https?:\/\/(?!localhost[:/])/, async (route) => {
      await released;
      await route.fallback();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(pageScrollY).toBeGreaterThan(0);
    expect(await pageScrollY()).toBeLessThan(target);
    return { target, release, pageScrollY };
  };

  test('a restore cut short by page height reaches the saved position at load', async ({
    page,
  }) => {
    const { target, release, pageScrollY } = await reloadWithPageGrowingAtLoad(page);
    release();
    await page.waitForLoadState('load');
    await expect.poll(pageScrollY).toBe(target);
  });

  test('scrolling during a restore cut short by page height keeps the reader position', async ({
    page,
  }) => {
    const { release, pageScrollY } = await reloadWithPageGrowingAtLoad(page);
    const y = await wheelUp(page, 1000);
    release();
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    expect(await pageScrollY()).toBe(y);
  });

  test('reload, and back into a page left by a full load, keep the scroll position', async ({
    page,
  }) => {
    const pageScrollY = () => page.evaluate(() => Math.round(window.scrollY));
    const scrollTo = async (y: number) => {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await expect.poll(pageScrollY).toBe(y);
      await page.waitForTimeout(100); // let the scroll event record it
    };
    await page.goto('/');
    await settle(page);
    await scrollTo(500);
    await page.reload();
    await settle(page);
    await expect.poll(pageScrollY).toBe(500);

    // in-place to the archives, scroll, then a full page load away and Back
    await page
      .locator('#navbar a[href="/archives/"]')
      .first()
      .evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(/\/archives\/$/);
    await scrollTo(900);
    await page.goto('/about/');
    await page.goBack();
    await expect(page).toHaveURL(/\/archives\/$/);
    await settle(page);
    await expect.poll(pageScrollY).toBe(900);
  });

  test('standalone pages (/1000/ from the show notes) get a full page load', async ({ page }) => {
    test.slow();
    // their own fonts: not part of the site, stub them here
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) =>
      r.fulfill({ contentType: 'text/css', body: '' })
    );
    await page.goto('/p/2026/02/14/podcast-1000/');
    await settle(page);
    await markDocument(page);
    // the show notes link to https://radio-t.com/1000/: same origin in production
    const link = page.locator('.post-podcast-content a', { hasText: '1000 выпусков' });
    await expect(link).toHaveAttribute('href', 'https://radio-t.com/1000/');
    await link.evaluate((a: HTMLAnchorElement) => {
      a.href = '/1000/';
      a.removeAttribute('target');
    });
    await link.click();
    // a heavy standalone page (charts): WebKit in a full parallel run can need over 5 s for it
    const slow = { timeout: 20_000 };
    await expect(page).toHaveURL(/\/1000\/$/, slow);
    await expect.poll(() => isSameDocument(page), slow).toBe(false);
    await expect
      .poll(() => page.evaluate(() => typeof (window as any).Chart), slow)
      .toBe('function');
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
