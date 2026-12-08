import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, settle } from '../support/fixtures';

// WCAG 2.1 A/AA checks (axe-core). Colour contrast is a design decision and not checked here
// (light theme muted text is 4.44:1, active nav links 2.6:1); the remark42 stub isn't ours.
async function violations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .disableRules(['color-contrast'])
    .exclude('[data-remark42-stub]')
    .analyze();
  return violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help} — ${v.nodes.length}x ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`
  );
}

const PAGES = ['/', '/p/2026/11/28/podcast-1040/', '/archives/', '/about/', '/online/', '/feeds/'];

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ theme });
    for (const url of PAGES) {
      test(`a11y ${url}`, async ({ page }) => {
        await page.goto(url);
        await settle(page);
        expect(await violations(page)).toEqual([]);
      });
    }
  });
}

test('a11y: open player, search, on-air banner', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-12-05T21:00:00Z')); // banner play button on air
  await page.goto('/');
  await settle(page);
  await page.locator('.post-podcast .cover-play-button').first().click();
  await expect(page.locator('#player')).toBeVisible();
  await page.locator('[data-action="click->search#toggle"]').click();
  await expect(page.locator('.page-search')).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('a11y: open menu', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.locator('#navbar .navbar-toggler').click();
    await expect(page.locator('#navbar')).toHaveClass(/navbar-open/);
    expect(await violations(page)).toEqual([]);
  });
});
