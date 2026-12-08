import { test, expect, settle } from '../support/fixtures';

const PODCAST = '/p/2026/11/28/podcast-1040/';

test.beforeEach(async ({ page }) => {
  await page.goto(PODCAST);
  await settle(page);
});

const player = (page) => page.locator('#player');
const audio = (page) => page.locator('#player audio');
const audioState = (page) =>
  audio(page).evaluate((a: HTMLAudioElement) => ({
    paused: a.paused,
    time: a.currentTime,
    src: a.src,
    rate: a.playbackRate,
    volume: a.volume,
  }));

async function startPlaying(page) {
  await page.locator('.post-podcast .cover-play-button').click();
  await expect(player(page)).toBeVisible();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
}

test('cover play button opens player and plays the episode', async ({ page }) => {
  await expect(player(page)).toBeHidden();
  await startPlaying(page);
  const state = await audioState(page);
  expect(state.src).toContain('rt_podcast1040.mp3');
  await expect(player(page).locator('.player-number a')).toHaveText('1040');
  await expect(player(page).locator('.player-duration')).toHaveText(/^0[2-3]:\d\d:\d\d$/);
  await expect(page.locator('.post-podcast')).toHaveClass(/playing/);
});

test('play/pause toggles audio and podcast state', async ({ page }) => {
  await startPlaying(page);
  await player(page).locator('.player-play').click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  await expect(page.locator('.post-podcast')).not.toHaveClass(/playing/);
  await player(page).locator('.player-play').click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
});

test('clicking a show-notes time label seeks there', async ({ page }) => {
  const label = page.locator('.post-podcast-content em', { hasText: '01:14:57' });
  await expect(label).toBeVisible();
  await label.click();
  await expect(player(page)).toBeVisible();
  await expect.poll(async () => Math.floor((await audioState(page)).time)).toBe(4497);
  await expect(player(page).locator('.player-time').first()).toHaveText(/^01:14:5\d$/);
});

test('active topic follows playback position', async ({ page }) => {
  await page.locator('.post-podcast-content em', { hasText: '01:51:57' }).click();
  await expect(page.locator('.post-podcast-content li.active')).toContainText(
    'AI уже сломала интернет'
  );
});

test('seek ±15s buttons', async ({ page }) => {
  await page.locator('.post-podcast-content em', { hasText: '01:06:39' }).click();
  await expect.poll(async () => Math.floor((await audioState(page)).time)).toBe(3999);
  await player(page).locator('[data-action="player#playPause"]').click(); // pause to keep time stable
  const t0 = (await audioState(page)).time;
  await player(page).locator('[data-action="player#seekForward"]').click();
  await expect.poll(async () => (await audioState(page)).time).toBeCloseTo(t0 + 15, 0);
  await player(page).locator('[data-action="player#seekBackward"]').click();
  await expect.poll(async () => (await audioState(page)).time).toBeCloseTo(t0, 0);
});

test('playback rate cycles and persists', async ({ page }) => {
  await startPlaying(page);
  const rate = player(page).locator('.player-rate');
  await rate.click();
  await expect(rate).toHaveText('1.25');
  await expect.poll(async () => (await audioState(page)).rate).toBe(1.25);
  for (let i = 0; i < 3; i++) await rate.click();
  await expect(rate).toHaveText('2');
  await rate.click();
  await expect(rate).toHaveText('0.5');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('player-parameters')!));
  expect(stored.rate).toBe(0.5);
});

test('mute/unmute', async ({ page }) => {
  await startPlaying(page);
  await player(page).locator('[data-action="player#muteUnmute"]').click();
  await expect.poll(async () => (await audioState(page)).volume).toBe(0);
  await player(page).locator('[data-action="player#muteUnmute"]').click();
  await expect.poll(async () => (await audioState(page)).volume).toBe(1);
});

test('progress is saved and restored on next visit', async ({ page }) => {
  await page.locator('.post-podcast-content em', { hasText: '01:35:47' }).click();
  await expect
    .poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('podcasts') || '{}')['1040']?.currentTime)
    )
    .toBeGreaterThan(5747);
  await page.reload();
  await settle(page);
  // progress bar on the cover and active topic restored from localStorage
  await expect(page.locator('.post-podcast .podcast-progress')).toBeVisible();
  await expect(page.locator('.post-podcast-content li.active')).toContainText('Весь код');
  // pressing play resumes from saved position
  await page.locator('.post-podcast .cover-play-button').click();
  await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(5747);
});

test('close hides player and stops audio', async ({ page }) => {
  await startPlaying(page);
  await player(page).locator('.player-close').click();
  await expect(player(page)).toBeHidden();
  expect((await audioState(page)).paused).toBe(true);
});

test('audio keeps playing across in-place navigation', async ({ page }) => {
  await startPlaying(page);
  await page.evaluate(() => ((window as any).__sameDocument = true));
  await page
    .locator('#navbar .nav-link', { hasText: /архивы/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/archives\/$/);
  expect(await page.evaluate(() => (window as any).__sameDocument)).toBe(true); // no full reload
  await expect(player(page)).toBeVisible();
  expect((await audioState(page)).paused).toBe(false);
  // back on the episode page the podcast shows as playing
  await page.goBack();
  await expect(page.locator('.post-podcast')).toHaveClass(/playing/);
});

test('a seek waiting for the duration is dropped when another episode starts', async ({ page }) => {
  // WebKit can report duration 0 after canplay, so the seek waits; force that in every browser
  await page.evaluate(() => {
    const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration')!;
    (window as any).__zeroDuration = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      configurable: true,
      get() {
        return (window as any).__zeroDuration ? 0 : desc.get!.call(this);
      },
    });
  });
  await page.locator('.post-podcast-content em', { hasText: '01:14:57' }).click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
  expect((await audioState(page)).time).toBeLessThan(60); // still waiting to seek

  // another episode, from the list (in-place navigation keeps the player)
  await page.locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  const other = page.locator('.posts-list-item', {
    has: page.locator('a[href="/p/2026/11/21/podcast-1039/"]'),
  });
  await other.hover();
  await other.locator('.cover-play-button').click();
  await expect.poll(async () => (await audioState(page)).src).toContain('rt_podcast1039.mp3');
  await page.evaluate(() => ((window as any).__zeroDuration = false));
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
  await page.waitForTimeout(1_000);
  expect((await audioState(page)).time).toBeLessThan(60); // not 1040's 01:14:57
});

test('a second time label before the duration is known seeks to that label', async ({ page }) => {
  // regression: a same-episode label click seeked at once, which WebKit clamps to 0 at duration 0
  await page.evaluate(() => {
    const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration')!;
    (window as any).__zeroDuration = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      configurable: true,
      get() {
        return (window as any).__zeroDuration ? 0 : desc.get!.call(this);
      },
    });
  });
  const label = (text: string) => page.locator('.post-podcast-content em', { hasText: text });
  await label('01:14:57').click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
  await label('01:19:47').click();
  await page.waitForTimeout(500);
  expect((await audioState(page)).time).toBeLessThan(60);

  await page.evaluate(() => ((window as any).__zeroDuration = false));
  await expect
    .poll(async () => Math.round((await audioState(page)).time))
    .toBeGreaterThanOrEqual(4787);
  expect((await audioState(page)).time).toBeLessThan(4787 + 60);
});

test('live stream plays at 1x and the episode keeps its own rate', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-12-05T21:00:00Z')); // play button only shows on air
  await page.goto(PODCAST);
  await settle(page);
  await startPlaying(page);
  const rate = player(page).locator('.player-rate');
  await rate.click();
  await rate.click();
  await expect.poll(async () => (await audioState(page)).rate).toBe(1.5);

  // in-place navigation: the same <audio> element would carry 1.5x over to the live stream
  await page.locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  await page.locator('.banner-online-play-button').click();
  await expect.poll(async () => (await audioState(page)).src).toBe('https://stream.radio-t.com/');
  await expect(player(page).locator('.player-number a')).toHaveText('Online');
  await expect.poll(async () => (await audioState(page)).rate).toBe(1);
  await expect(rate).toHaveText('1');

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${PODCAST}$`));
  await startPlaying(page);
  await expect.poll(async () => (await audioState(page)).rate).toBe(1.5);
  await expect(rate).toHaveText('1.5');
});

// a real Icecast stream has no length: browsers report duration Infinity (the stub mp3 has one)
test('live stream with infinite duration plays without errors', async ({ page, context }) => {
  await context.addInitScript(() => {
    const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration')!;
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      get() {
        const d = desc.get!.call(this);
        return this.src.startsWith('https://stream.radio-t.com') && !isNaN(d) ? Infinity : d;
      },
    });
  });
  await page.clock.setSystemTime(new Date('2026-12-05T21:00:00Z'));
  await page.goto('/');
  await settle(page);
  await page.locator('.banner-online-play-button').click();
  await expect.poll(async () => (await audioState(page)).paused).toBe(false);
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.duration)).toBe(Infinity);
  await expect(player(page).locator('.player-duration')).toHaveText('--:--:--');
  await page.waitForTimeout(1500); // a few timeupdates
});

test('dragging the seek slider shows and seeks to that time', async ({ page }) => {
  await startPlaying(page);
  await player(page).locator('.player-play').click(); // paused: no timeupdate fixes the label
  await expect.poll(async () => (await audioState(page)).paused).toBe(true);
  // label right after the input event, before the (debounced) seek and its timeupdate
  const label = await page.evaluate(() => {
    const seek = document.querySelector<HTMLInputElement>('input[data-target="player.seek"]')!;
    seek.value = '3725';
    seek.dispatchEvent(new Event('input', { bubbles: true }));
    return document.querySelector('#player .player-time')!.textContent;
  });
  expect(label).toBe('01:02:05');
  await player(page).locator('input[data-target="player.seek"]').dispatchEvent('change');
  await expect.poll(async () => Math.floor((await audioState(page)).time)).toBe(3725);
});
