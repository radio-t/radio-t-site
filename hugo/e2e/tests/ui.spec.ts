import { test, expect, settle } from '../support/fixtures';
import { LAST_COMMENTS, NOW } from '../support/stubs';

const linkMedia = (page, theme: string) =>
  page
    .locator(`link[data-theme="${theme}"]`)
    .evaluateAll((ls: HTMLLinkElement[]) => ls.map((l) => l.media));

test.describe('theme', () => {
  test('toggle switches stylesheets, persists, and updates remark42', async ({ page }) => {
    await page.goto('/p/2026/11/28/podcast-1040/');
    await settle(page);
    expect(await page.evaluate(() => (window as any).RADIOT_THEME)).toBe('light');

    await page.locator('[data-controller="theme"]').click();
    await expect.poll(() => linkMedia(page, 'dark')).toEqual(['', '']);
    await expect.poll(() => linkMedia(page, 'light')).toEqual(['none', 'none']);
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
    expect(await page.evaluate(() => (window as any).__remark42.calls)).toContainEqual([
      'theme',
      'dark',
    ]);

    await page.reload();
    await settle(page);
    expect(await page.evaluate(() => (window as any).RADIOT_THEME)).toBe('dark');
    expect(await linkMedia(page, 'light')).toEqual(['none', 'none']);
  });

  test('double-click on the toggle keeps one theme enabled', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.locator('[data-controller="theme"]').dblclick();
    await page.waitForTimeout(300); // the old theme is disabled after a delay
    expect(await linkMedia(page, 'light')).toEqual(['', '']);
    expect(await linkMedia(page, 'dark')).toEqual(['none', 'none']);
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

test('mobile: a sidebar comment link for the episode on screen closes the sidebar', async ({
  page,
}) => {
  const episode = '/p/2026/11/28/podcast-1040/';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(episode);
  await settle(page);
  await page.locator('.navbar-btn-sidebar-toggle').click();
  await expect(page.locator('body')).toHaveClass(/sidebar-open/);
  await page.locator(`.last-comments-list-item a[href^="${episode}#"]`).first().click();
  await expect(page).toHaveURL(/podcast-1040\/#remark42__comment-/);
  await expect(page.locator('body')).not.toHaveClass(/sidebar-open/);
  await expect(page.locator('.page-sidebar-backdrop')).toBeHidden();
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
    // Bootstrap's mark style (PurgeCSS must keep it: only JS creates <mark>)
    await expect(items.first().locator('mark')).toHaveCSS('background-color', 'rgb(252, 251, 53)');

    await page.locator('#page-search-input').press('Escape');
    await expect(search).toBeHidden();

    await page.locator('[data-action="click->search#toggle"]').click();
    await items.nth(1).click();
    await expect(page).toHaveURL(/\/p\/2026\/02\/14\/podcast-1000\/$/);
    await expect(search).toBeHidden();
  });
});

test('search highlights accented letters (café for cafe), like mark.js did', async ({ page }) => {
  await page.route('https://radio-t.com/site-api/search**', (route) =>
    route.fulfill({
      json: [
        {
          url: 'https://radio-t.com/p/2026/11/28/podcast-1040/',
          title: 'Радио-Т 1040',
          date: '2026-11-28T17:22:17Z',
          image: 'https://radio-t.com/images/radio-t/rt1040.jpg',
          show_notes: 'Обсуждаем Café Résumé и Pokémon Go.',
        },
      ],
    })
  );
  await page.goto('/');
  await settle(page);
  await page.locator('[data-action="click->search#toggle"]').click();
  await page.locator('#page-search-input').fill('cafe resume pokemon');
  await expect(page.locator('.page-search-list-item mark')).toHaveText([
    'Café',
    'Résumé',
    'Pokémon',
  ]);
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
      const want =
        n % 10 === 1 && n % 100 !== 11
          ? 'комментарий'
          : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)
            ? 'комментария'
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
      'href',
      '/p/2026/12/01/prep-1041/#remark42__comment-c0'
    );
  });

  test('sidebar shows comment text as written, a picture-only comment as a placeholder', async ({
    page,
  }) => {
    const picture = 'https://remark42.radio-t.com/api/v1/picture/github_1/abc';
    const texts = [
      `<p><img src="${picture}" alt="image.png" loading="lazy"/></p>\n`,
      `<p>до <img src="${picture}" alt="x"/> после, <a href="https://example.com/" rel="nofollow">ссылка</a></p>\n`,
      '<p>первый абзац</p>\n\n<p>второй<br/>\nстрока</p>\n',
      `<p>${'ж'.repeat(119)}😀 конец</p>\n`,
      `<p>${'ж'.repeat(119)}🇺🇦👍🏽 конец</p>\n`,
    ];
    const comments = texts.map((text, i) => ({
      id: `t${i}`,
      title: 'Темы для 1041',
      text,
      time: NOW.toISOString(),
      locator: { site: 'radiot', url: 'https://radio-t.com/p/2026/12/01/prep-1041/' },
      user: { name: `user${i}`, picture: '' },
    }));
    await page.route('https://remark42.radio-t.com/api/v1/last/**', (route) =>
      route.fulfill({ json: comments })
    );
    const pictureRequests: string[] = [];
    page.on('request', (req) => req.url().startsWith(picture) && pictureRequests.push(req.url()));
    await page.goto('/');
    await settle(page);

    const snippets = page.locator('.last-comments-text a');
    await expect(snippets).toHaveCount(5);
    const shown = await snippets.evaluateAll((links) => links.map((a) => a.textContent));
    expect(shown).toEqual([
      '[картинка]',
      'до после, ссылка',
      'первый абзац второй строка',
      `${'ж'.repeat(119)}😀…`,
      `${'ж'.repeat(119)}🇺🇦…`,
    ]);
    expect(pictureRequests, 'the sidebar loads no comment pictures').toEqual([]);
  });

  test('avatars load for posts scrolled into view', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    const avatars = page.locator('.comments-counter-avatars').first();
    await avatars.scrollIntoViewIfNeeded();
    await expect(avatars.locator('.comments-counter-avatars-item')).toHaveCount(8);
  });

  test('avatars are not reloaded on back/forward (restored from the navigation cache)', async ({
    page,
    context,
  }) => {
    // counts how often an avatar strip starts loading (gets the 'loaded' class), page-wide
    await context.addInitScript(() => {
      (window as any).__avatarLoads = 0;
      new MutationObserver((records) => {
        for (const r of records) {
          const el = r.target as Element;
          if (
            el.classList.contains('comments-counter-avatars') &&
            el.classList.contains('loaded') &&
            !(r.oldValue || '').includes('loaded')
          )
            (window as any).__avatarLoads++;
        }
      }).observe(document, {
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
        attributeOldValue: true,
      });
    });
    await page.goto('/');
    await settle(page);
    const avatars = page.locator('.comments-counter-avatars').first();
    await avatars.scrollIntoViewIfNeeded();
    await expect(avatars.locator('.comments-counter-avatars-item')).toHaveCount(8);
    await expect.poll(() => page.evaluate(() => (window as any).__avatarLoads)).toBe(1);
    await page.locator('#navbar .nav-link', { hasText: /о нас/i }).first().click();
    await expect(page).toHaveURL(/\/about\/$/);
    await page.goBack();
    await expect(avatars.locator('.comments-counter-avatars-item')).toHaveCount(8);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).__avatarLoads)).toBe(1);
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
    // anchors are zero-height: check the scroll lands them at the viewport top (or the page end)
    const scrollsTo = async (i: number) => {
      const link = page.locator('a[href^="#year-"]').nth(i);
      await link.click();
      await expect
        .poll(async () => {
          await page.clock.runFor(100); // the old smooth-scroll lib animated via rAF
          return link.evaluate((a: HTMLAnchorElement) => {
            const top = document.getElementById(a.hash.slice(1))!.getBoundingClientRect().top;
            const atEnd = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
            return Math.abs(top) <= 1 || (atEnd && top > 0);
          });
        })
        .toBe(true);
      expect(new URL(page.url()).hash).toBe(''); // smooth scroll doesn't write the hash
    };
    const years = await ranges.count();
    await scrollsTo(years - 1);
    await scrollsTo(0);

    // still works on the page restored from the navigation cache
    await page
      .locator('#navbar .nav-link', { hasText: /подкасты/i })
      .first()
      .click();
    await expect(page).not.toHaveURL(/archives/);
    await page.goBack();
    await expect(page).toHaveURL(/\/archives\/$/);
    await scrollsTo(years - 1);
    await scrollsTo(1);
  });
});

// the old smooth-scroll lib: easeOutCubic, at most 400 ms (native smooth scroll: up to 1.5 s in Chrome)
test('archives year link scroll is fast and eases out, like the old smooth-scroll lib', async ({
  page,
}) => {
  await page.goto('/archives/');
  await settle(page);
  const link = page.locator('a[href^="#year-"]').last();
  const targetY = await link.evaluate((a: HTMLAnchorElement) =>
    Math.min(
      document.getElementById(a.hash.slice(1))!.getBoundingClientRect().top + scrollY,
      document.documentElement.scrollHeight - innerHeight
    )
  );
  expect(targetY).toBeGreaterThan(1000);
  await link.click();
  await page.clock.runFor(100);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(targetY * 0.4);
  await page.clock.runFor(350);
  expect(Math.abs((await page.evaluate(() => scrollY)) - targetY)).toBeLessThanOrEqual(1);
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
    await expect(page.locator('.banner-online [data-target="online.time"]')).toHaveText(
      'Мы в эфире!'
    );
    await expect(page.locator('.banner-online')).toHaveClass(/is-online/);
  });
});

test('archives year link with Ctrl/Cmd/Shift held is left to the browser', async ({
  page,
  context,
}) => {
  await page.goto('/archives/');
  await settle(page);
  const link = page.locator('a[href^="#year-"]').last();
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  const tab = context.waitForEvent('page');
  await link.click({ modifiers: ['ControlOrMeta'] });
  await page.clock.runFor(500);
  expect(await page.evaluate(() => scrollY)).toBe(y); // this tab doesn't scroll
  expect(new URL((await tab).url()).hash).toMatch(/^#year-/);
});

test('online page: the play button works only on air', async ({ page }) => {
  // NOW is Wed 12:00 UTC: off air, the button shows only the logo
  await page.goto('/online/');
  await settle(page);
  await page.locator('.online-play-button').click();
  await page.waitForTimeout(500);
  await expect(page.locator('#player')).toBeHidden();

  await page.clock.setSystemTime(new Date('2026-12-05T21:00:00Z'));
  await page.goto('/online/');
  await settle(page);
  await expect(page.locator('[data-controller="online"]').first()).toHaveClass(/is-online/);
  await page.locator('.online-play-button').click();
  await expect(page.locator('#player')).toBeVisible();
  await expect
    .poll(() => page.locator('#player audio').evaluate((a: HTMLAudioElement) => a.src))
    .toBe('https://stream.radio-t.com/');
});

// the build targets Chrome 80 / Firefox 72 (vite.config.mjs): no DOM APIs newer than that
test('sidebar and search work without replaceChildren (Chrome < 86, Firefox < 78)', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    for (const proto of [Element.prototype, Document.prototype, DocumentFragment.prototype]) {
      delete (proto as any).replaceChildren;
    }
  });
  await page.goto('/');
  await settle(page);
  await expect(page.locator('.last-comments-list-item')).toHaveCount(4);
  await page.locator('[data-action="click->search#toggle"]').click();
  await page.locator('#page-search-input').fill('web');
  await expect(page.locator('.page-search-list-item')).toHaveCount(2);
  await page.locator('#page-search-input').fill('');
  await expect(page.locator('.page-search-list-item')).toHaveCount(0);
});

// remark42 down or blocked: the pages work without it and raise no JS error (the guard fails on one)
test('the site works with remark42 unreachable', async ({ page }) => {
  let finds = 0;
  await page.route('https://remark42.radio-t.com/**', (route) => {
    if (new URL(route.request().url()).pathname === '/api/v1/find') finds++;
    return route.abort();
  });
  await page.goto('/');
  await page.waitForLoadState('load');
  const avatars = page.locator('.comments-counter-avatars').first();
  await avatars.scrollIntoViewIfNeeded();
  await expect.poll(() => finds).toBeGreaterThan(0);
  // the failed request lets the strip go back to its idle state, so a later visit tries again
  await expect(avatars).not.toHaveAttribute('data-loaded');
  await expect(avatars).not.toHaveClass(/\bloaded\b/);

  await page.goto('/p/2026/11/28/podcast-1040/');
  await page.waitForLoadState('load');
  await page.locator('[data-controller="theme"]').click();
  await expect.poll(() => page.evaluate(() => (window as any).remark_config.theme)).toBe('dark');
});

test('sidebar cuts a snippet by code point without Intl.Segmenter (Chrome < 87, Firefox < 125)', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    delete (Intl as any).Segmenter;
  });
  const comment = {
    ...LAST_COMMENTS[0],
    text: `<p>${'ж'.repeat(119)}😀 конец</p>`,
  };
  await page.route('https://remark42.radio-t.com/api/v1/last/**', (route) =>
    route.fulfill({ json: [comment] })
  );
  await page.goto('/');
  await settle(page);
  await expect(page.locator('.last-comments-text a')).toHaveText(`${'ж'.repeat(119)}😀…`);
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

// src/js/dates.js relies on the browser's Intl.RelativeTimeFormat; expected strings are what
// date-fns (used before) printed: guards against locale-data differences between engines
test('relative time wording (Intl ru) matches the old date-fns output', async ({ page }) => {
  await page.goto('/');
  const got = await page.evaluate(() => {
    const rtf = new Intl.RelativeTimeFormat('ru', { numeric: 'always' });
    const cases: [number, Intl.RelativeTimeFormatUnit][] = [
      [-0, 'second'],
      [-1, 'minute'],
      [-2, 'minute'],
      [-5, 'minute'],
      [-21, 'minute'],
      [-1, 'hour'],
      [-3, 'hour'],
      [-11, 'hour'],
      [-1, 'day'],
      [-2, 'day'],
      [-5, 'day'],
      [-1, 'month'],
      [-4, 'month'],
      [-1, 'year'],
      [-2, 'year'],
      [-5, 'year'],
      [5, 'minute'],
    ];
    return cases.map(([v, u]) => rtf.format(v, u));
  });
  expect(got).toEqual([
    '0 секунд назад',
    '1 минуту назад',
    '2 минуты назад',
    '5 минут назад',
    '21 минуту назад',
    '1 час назад',
    '3 часа назад',
    '11 часов назад',
    '1 день назад',
    '2 дня назад',
    '5 дней назад',
    '1 месяц назад',
    '4 месяца назад',
    '1 год назад',
    '2 года назад',
    '5 лет назад',
    'через 5 минут',
  ]);
});
