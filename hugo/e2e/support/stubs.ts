// Canned responses for every third-party request the site makes, so screenshots
// and behaviour don't depend on the network or on live data.
import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Route } from '@playwright/test';

/** Frozen "now": a Wednesday, after the newest fixture post (prep-1041). */
export const NOW = new Date('2026-12-02T12:00:00Z');

const STATIC = path.resolve(__dirname, '../../static');
const COVER = fs.readFileSync(path.join(STATIC, 'images/cover.jpg'));

/**
 * 2.5h of silent CBR MP3 (MPEG-2 Layer III, 8 kbps, 16 kHz mono), built from one
 * repeated all-zero frame: long enough for every time label in the fixture posts.
 */
const SILENT_MP3 = (() => {
  const frame = Buffer.alloc(36); // 72 * 8000 / 16000
  frame.set([0xff, 0xf3, 0x18, 0xc4]);
  const frames = Math.ceil(9000 / (576 / 16000));
  return Buffer.concat(Array(frames).fill(frame));
})();

const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const avatar = (n: number) => `https://remark42.radio-t.com/api/v1/avatar/user${n}.image`;

export const LAST_COMMENTS = [
  [
    'p/2026/12/01/prep-1041/',
    'Темы для 1041',
    'Предлагаю обсудить новый релиз Go и <b>итераторы</b>.',
    'Алиса',
    true,
    5,
  ],
  [
    'p/2026/11/28/podcast-1040/',
    'Радио-Т 1040',
    'Спасибо за выпуск! Про web разработку очень в точку, слушал два раза подряд и всё равно хочется ещё.',
    'Боб',
    false,
    95,
  ],
  [
    'p/2026/11/28/podcast-1040/',
    'Радио-Т 1040',
    'Не согласен про AI и open source.',
    'Ева',
    false,
    60 * 26,
  ],
  [
    'p/2026/11/21/podcast-1039/',
    'Радио-Т 1039',
    'Таймкоды съехали после второй темы?',
    'Дмитрий',
    false,
    60 * 24 * 9,
  ],
].map(([url, title, text, name, verified, ago], i) => ({
  id: `c${i}`,
  title,
  text: `<p>${text}</p>`,
  time: minutesAgo(ago as number),
  locator: { site: 'radiot', url: `https://radio-t.com/${url}` },
  user: { name, picture: avatar(i), verified },
}));

const FIND_COMMENTS = {
  comments: Array.from({ length: 12 }, (_, i) => ({ user: { picture: avatar(i % 8) } })),
};

export const SEARCH_RESULTS = [
  {
    url: 'https://radio-t.com/p/2026/11/28/podcast-1040/',
    title: 'Радио-Т 1040',
    date: '2026-11-28T17:22:17Z',
    image: 'https://radio-t.com/images/radio-t/rt1040.jpg',
    show_notes: 'OpenAI опять подрежут GPT-6.2. Год, когда web разработка сдалась.',
  },
  {
    url: 'https://radio-t.com/p/2026/02/14/podcast-1000/',
    title: 'Радио-Т 1000',
    date: '2026-02-14T17:13:47Z',
    image: 'https://radio-t.com/images/radio-t/rt1000.jpg',
    show_notes: 'Радио-Т — 1000 выпусков. Markdown для агентов.',
  },
];

// stand-in for remark42's counter.mjs: fills every counter with a stable number
const COUNTER_JS = `
document.querySelectorAll('.remark42__counter').forEach(function (el) {
  var url = el.getAttribute('data-url') || '';
  el.textContent = String((url.length * 7) % 23);
});`;

// stand-in for remark42's embed.mjs: fixed-size placeholder + a call log for tests
const EMBED_JS = `
window.__remark42 = { calls: [] };
function mount(cfg) {
  window.__remark42.calls.push(['create', cfg.theme, cfg.url]);
  var root = document.getElementById('remark42');
  if (root) root.innerHTML = '<div data-remark42-stub style="height:240px;border:1px dashed #888;display:flex;align-items:center;justify-content:center;opacity:.6">remark42 (stub)</div>';
}
window.REMARK42 = {
  createInstance: mount,
  destroy: function () { window.__remark42.calls.push(['destroy']); },
  changeTheme: function (t) { window.__remark42.calls.push(['theme', t]); },
};
mount(window.remark_config);`;

// stand-in for the PayPal SDK on /payment/: renders a fixed-size button placeholder
const PAYPAL_JS = `
window.paypal = { Buttons: function () { return { render: function (sel) {
  var el = document.querySelector(sel);
  if (el) el.innerHTML = '<div data-paypal-stub style="height:45px;border-radius:4px;background:#ffc439"></div>';
} }; } };`;

function serveMp3(route: Route) {
  const total = SILENT_MP3.length;
  const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
  const headers = { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes' };
  if (!range) return route.fulfill({ status: 200, headers, body: SILENT_MP3 });
  const start = Number(range[1]);
  const end = range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
  return route.fulfill({
    status: 206,
    headers: { ...headers, 'content-range': `bytes ${start}-${end}/${total}` },
    body: SILENT_MP3.subarray(start, end + 1),
  });
}

const json = (route: Route, body: unknown) =>
  route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const js = (route: Route, body: string) =>
  route.fulfill({ contentType: 'application/javascript', body });

/** Routes every non-local request to a stub; anything unknown is aborted. */
export async function stubNetwork(context: BrowserContext, unexpected: string[]) {
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const host = url.hostname;

    if (host === 'remark42.radio-t.com') {
      if (url.pathname === '/web/counter.mjs') return js(route, COUNTER_JS);
      if (url.pathname.startsWith('/web/embed')) return js(route, EMBED_JS);
      if (url.pathname.startsWith('/api/v1/last/')) return json(route, LAST_COMMENTS);
      if (url.pathname === '/api/v1/find') return json(route, FIND_COMMENTS);
      if (url.pathname.startsWith('/api/v1/avatar/'))
        return route.fulfill({ contentType: 'image/jpeg', body: COVER });
    }
    if (host === 'www.paypal.com' && url.pathname === '/sdk/js') return js(route, PAYPAL_JS);
    if (host === 'radio-t.com' && url.pathname === '/site-api/search')
      return json(route, SEARCH_RESULTS);
    if (url.pathname.endsWith('.mp3') || host === 'stream.radio-t.com') return serveMp3(route);
    if (req.resourceType() === 'image')
      return route.fulfill({ contentType: 'image/jpeg', body: COVER });

    // analytics, gitter, sentry etc. Record so a new dependency doesn't go unnoticed.
    unexpected.push(req.url());
    return route.abort('blockedbyclient');
  });
}
