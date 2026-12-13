export function getLocalStorage(key, selector = (s) => s) {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(key) || '{}');
  } catch (e) {
    //
  }
  return selector(data);
}

export function updateLocalStorage(key, fn) {
  try {
    const newValue = fn(getLocalStorage(key));
    if (typeof newValue === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(newValue));
  } catch (e) {
    //
  }
}

export function getUnits(value, units) {
  return /^[0,2-9]?[1]$/.test(value)
    ? units[0]
    : /^[0,2-9]?[2-4]$/.test(value)
      ? units[1]
      : units[2];
}

// 00:02:24 => 144
export function parseTime(time) {
  return time
    .split(':')
    .reverse()
    .reduce((acc, curr, i) => acc + parseInt(curr) * Math.pow(60, i), 0);
}

// 144 => 00:02:24
export function composeTime(time) {
  const seconds = Number(time); // range inputs give strings
  return new Date(Number.isFinite(seconds) ? seconds * 1000 : 0).toISOString().substr(11, 8);
}

// the characters of `text` as a reader sees them, so that a cut keeps a flag or an emoji with a skin
// tone whole; by code point in browsers without Intl.Segmenter
function graphemes(text) {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) return Array.from(text);
  return Array.from(
    new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(text),
    (s) => s.segment
  );
}

// what the sidebar shows for a comment that has pictures and no text
export const PICTURE_SNIPPET = '[картинка]';

// The start of a comment's text for the sidebar: at most `length` characters, its paragraphs and
// lines joined by spaces. The HTML is parsed into a document of its own, which loads none of its
// pictures and runs nothing.
export function getTextSnippet(html, length = 120) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
  doc
    .querySelectorAll('p, li, pre, blockquote, h1, h2, h3, h4, h5, h6, tr, td, th')
    .forEach((el) => el.append(' '));
  const text = doc.body.textContent.replace(/\s+/g, ' ').trim();
  if (!text) return doc.querySelector('img') ? PICTURE_SNIPPET : '';
  const chars = graphemes(text);
  return chars.length > length ? `${chars.slice(0, length).join('').trimEnd()}…` : text;
}

// Appends an async classic <script> (was scriptjs `$script.get`).
export function loadScript(src) {
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  document.head.appendChild(script);
}

// Calls fn every `visibleMs` while the page is visible and every `hiddenMs` while hidden;
// runs it right away when the page becomes visible again (was visibilityjs `every`).
// Returns a stop function.
export function everyWhileVisible(visibleMs, hiddenMs, fn) {
  let id;
  const schedule = () => {
    clearInterval(id);
    const hidden = document.visibilityState === 'hidden';
    if (!hidden) fn();
    id = setInterval(fn, hidden ? hiddenMs : visibleMs);
  };
  id = setInterval(fn, document.visibilityState === 'hidden' ? hiddenMs : visibleMs);
  document.addEventListener('visibilitychange', schedule);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', schedule);
  };
}

// open external links in a new tab
export function externalLinksInNewTab() {
  for (const link of document.links) {
    if (link.hostname !== window.location.hostname) {
      link.relList.add('noopener');
      link.target = '_blank';
    }
  }
}
