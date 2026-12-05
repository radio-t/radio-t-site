import { test, expect, settle } from '../support/fixtures';
import { NOW } from '../support/stubs';

const linkMedia = (page, theme: string) =>
  page.locator(`link[data-theme="${theme}"]`).evaluateAll((ls: HTMLLinkElement[]) => ls.map((l) => l.media));

test.describe('theme', () => {
  test('toggle switches stylesheets, persists, and updates remark42', async ({ page }) => {
    await page.goto('/p/2026/11/28/podcast-1040/');
    await settle(page);
    expect(await page.evaluate(() => (window as any).RADIOT_THEME)).toBe('light');

    await page.locator('[data-controller="theme"]').click();
    await expect.poll(() => linkMedia(page, 'dark')).toEqual(['', '']);
    await expect.poll(() => linkMedia(page, 'light')).toEqual(['none', 'none']);
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
    expect(await page.evaluate(() => (window as any).__remark42.calls)).toContainEqual(['theme', 'dark']);

    await page.reload();
    await settle(page);
    expect(await page.evaluate(() => (window as any).RADIOT_THEME)).toBe('dark');
    expect(await linkMedia(page, 'light')).toEqual(['none', 'none']);
  });

  test('follows system preference when nothing saved', async ({ page, context }) => {
    await context.addInitScript(() => localStorage.removeItem('theme'));
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await settle(page);
    expect(await page.evaluate(() => (window as any).RADIOT_THEME)).toBe('dark');
  });
});

test.describe('mobile navbar', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('hamburger opens menu, backdrop closes it, links navigate', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const nav = page.locator('#navbar');
    const link = nav.locator('.nav-link', { hasText: /о нас/i });
    await expect(link).not.toBeInViewport();
    await nav.locator('.navbar-toggler').click();
    await expect(nav).toHaveClass(/navbar-open/);
    await expect(link).toBeInViewport();
    await link.click();
    await expect(page).toHaveURL(/\/about\/$/);
    await expect(nav).not.toHaveClass(/navbar-open/);
    await expect(link).toHaveClass(/active/);
  });
});

test.describe('search', () => {
  test('opens, shows highlighted results, navigates, closes on Escape', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const search = page.locator('.page-search');
    await expect(search).toBeHidden();
    await page.locator('[data-action="click->search#toggle"]').click();
    await expect(search).toBeVisible();

    await page.locator('#page-search-input').fill('web');
    const items = page.locator('.page-search-list-item');
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText('Радио-Т 1040');
    await expect(items.first()).toContainText('28 нояб. 2026');
    await expect(items.first().locator('mark')).toHaveText('web');

    await page.locator('#page-search-input').press('Escape');
    await expect(search).toBeHidden();

    await page.locator('[data-action="click->search#toggle"]').click();
    await items.nth(1).click();
    await expect(page).toHaveURL(/\/p\/2026\/02\/14\/podcast-1000\/$/);
    await expect(search).toBeHidden();
  });
});

test.describe('comments', () => {
  test('counters show pluralised counts', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const counters = page.locator('.comments-counter');
    expect(await counters.count()).toBeGreaterThan(5);
    for (const text of await counters.allInnerTexts()) {
      const m = /^(\d+)\s(\S+)$/.exec(text.trim());
      expect(m, text).not.toBeNull();
      const n = Number(m![1]);
      const want = n % 10 === 1 && n % 100 !== 11 ? 'комментарий'
        : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'комментария'
        : 'комментариев';
      expect(m![2], text).toBe(want);
    }
  });

  test('sidebar lists latest comments with relative times', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const items = page.locator('.last-comments-list-item');
    await expect(items).toHaveCount(4);
    await expect(items.first()).toContainText('Алиса');
    await expect(items.first()).toContainText('5 минут назад');
    await expect(items.first().locator('a').first()).toHaveAttribute(
      'href', '/p/2026/12/01/prep-1041/#remark42__comment-c0'
    );
  });

  test('avatars load for posts scrolled into view', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const avatars = page.locator('.comments-counter-avatars').first();
    await avatars.scrollIntoViewIfNeeded();
    await expect(avatars.locator('.comments-counter-avatars-item')).toHaveCount(8);
  });

  test('embed gets page url and theme', async ({ page }) => {
    await page.goto('/p/2026/11/28/podcast-1040/');
    await settle(page);
    await expect(page.locator('[data-remark42-stub]')).toBeVisible();
    const calls = await page.evaluate(() => (window as any).__remark42.calls);
    expect(calls[0]).toEqual(['create', 'light', 'https://radio-t.com/p/2026/11/28/podcast-1040/']);
  });
});

test.describe('home & archives', () => {
  test('"suggest topic" button shown on first prep before any podcast', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await expect(page.locator('.btn-suggest-topic').first()).toBeVisible();
    await page.goto('/page/2/');
    await settle(page);
    await expect(page.locator('.btn-suggest-topic:visible')).toHaveCount(0);
  });

  test('pagination navigates between pages', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.getByRole('link', { name: 'Раньше', exact: true }).click();
    await expect(page).toHaveURL(/\/page\/2\/$/);
  });

  test('archives year ranges and anchor scroll', async ({ page }) => {
    await page.goto('/archives/');
    await settle(page);
    const ranges = page.locator('[data-target="archives.range"]');
    expect(await ranges.count()).toBeGreaterThan(1);
    await expect(ranges.first()).toHaveText(/^\d+ – \d+$/);
    const yearLink = page.locator('a[href^="#year-"]').last();
    const target = (await yearLink.getAttribute('href'))!;
    await yearLink.click();
    await expect(page.locator(target)).toBeInViewport();
  });
});

test.describe('online countdown', () => {
  test('shows time to next show', async ({ page }) => {
    // NOW is Wed 12:00 UTC; show starts Sat 20:00 UTC
    await page.goto('/online/');
    await settle(page);
    await expect(page.locator('[data-target="online.time"]')).toHaveText(/^3 дня 0[78]:\d\d:\d\d$/);
  });

  test('shows on-air state during the show', async ({ page }) => {
    await page.clock.setSystemTime(new Date('2026-12-05T21:00:00Z'));
    await page.goto('/');
    await settle(page);
    await expect(page.locator('.banner-online [data-target="online.time"]')).toHaveText('Мы в эфире!');
    await expect(page.locator('.banner-online')).toHaveClass(/is-online/);
  });
});

test('external links open in a new tab', async ({ page }) => {
  await page.goto('/p/2026/11/28/podcast-1040/');
  await settle(page);
  const ext = page.locator('.post-podcast-content a[href^="https://twitter.com"]').first();
  await expect(ext).toHaveAttribute('target', '_blank');
  await expect(ext).toHaveAttribute('rel', /noopener/);
});

test('clock starts at NOW', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => Date.now() - 60_000)).toBeLessThan(NOW.getTime());
});
