// In-place page navigation (replaces Turbolinks): link clicks fetch the next page and swap
// <body>, so [data-nav-permanent] elements (player, navbar, search, sidebar) keep running.
//
// Events on document: nav:visit (navigation started), nav:before-cache (clean up UI before
// the page is snapshotted for back/forward), nav:render, nav:load (also on first page load).
// Opt out per link with data-nav="false"; any failure falls back to a normal page load.
import debug from './debug';

const CACHE_SIZE = 10;
const PERMANENT = '[data-nav-permanent]';

const cache = new Map(); // url -> { head, body } snapshot clones
const scrolls = new Map(); // history entry id -> [x, y]; kept in sessionStorage across full loads
const SCROLLS_KEY = 'nav-scrolls';
let entryId = 0; // id of the current history entry
let visitId = 0; // newest visit; older responses are dropped
let currentUrl = '';

const emit = (name, detail) => {
  debug('nav', name, detail);
  document.dispatchEvent(new CustomEvent(`nav:${name}`, { detail }));
};
const pageUrl = (url) => url.href.split('#')[0];
const newEntryId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

// --- rendering ---

// <head> children that differ between pages (title, meta, canonical, JSON-LD); scripts and
// stylesheets stay: they were loaded once and the theme switcher manages its own links.
const isProvisional = (el) =>
  !(el.tagName === 'SCRIPT' && el.type !== 'application/ld+json') &&
  el.tagName !== 'STYLE' &&
  !(el.tagName === 'LINK' && /stylesheet|preload/.test(el.rel));

function mergeHead(newHead) {
  const next = [...newHead.children].filter(isProvisional);
  const nextHtml = new Set(next.map((el) => el.outerHTML));
  const current = [...document.head.children].filter(isProvisional);
  const currentHtml = new Set(current.map((el) => el.outerHTML));
  current.filter((el) => !nextHtml.has(el.outerHTML)).forEach((el) => el.remove());
  next
    .filter((el) => !currentHtml.has(el.outerHTML))
    .forEach((el) => document.head.append(document.importNode(el, true)));
}

// scripts from fetched HTML are inert: replace them with fresh elements so they run on insert
function activateScripts(body) {
  for (const old of body.querySelectorAll('script')) {
    const script = document.createElement('script');
    for (const { name, value } of old.attributes) script.setAttribute(name, value);
    script.textContent = old.textContent;
    script.async = false; // keep document order, like parsed scripts
    old.replaceWith(script);
  }
}

function renderBody(newBody) {
  const body = document.importNode(newBody, true);
  activateScripts(body);
  // keep the live permanent elements (moving them keeps audio playing and state intact)
  for (const placeholder of body.querySelectorAll(PERMANENT)) {
    const live = placeholder.id && document.getElementById(placeholder.id);
    if (live && live.matches(PERMANENT)) placeholder.replaceWith(live);
  }
  document.body.replaceWith(body);
}

function render({ head, body }) {
  mergeHead(head);
  renderBody(body);
  emit('render');
}

function scrollAfterRender(url, position) {
  if (position) return window.scrollTo(...position);
  const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
  if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
}

// --- snapshot cache (instant back/forward) ---

function cacheSnapshot() {
  emit('before-cache');
  cache.delete(currentUrl);
  cache.set(currentUrl, {
    head: document.head.cloneNode(true),
    body: document.body.cloneNode(true),
  });
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
}

export function clearCache() {
  cache.clear();
}

// --- progress bar (shown only for slow loads) ---

const progress = {
  start() {
    this.timer = setTimeout(() => {
      this.el = document.createElement('div');
      this.el.className = 'nav-progress';
      this.el.style.cssText =
        'position:fixed;top:0;left:0;z-index:2000;height:3px;width:0;background:#0076ff;transition:width .3s ease-out,opacity .15s .3s';
      document.documentElement.append(this.el);
      const el = this.el;
      let width = 10;
      el.style.width = `${width}%`;
      this.trickle = setInterval(() => {
        width += (90 - width) * 0.1;
        el.style.width = `${width}%`;
      }, 300);
    }, 500);
  },
  stop() {
    clearTimeout(this.timer);
    clearInterval(this.trickle);
    const el = this.el;
    this.el = null;
    if (!el) return;
    el.style.width = '100%';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 500);
  },
};

// --- visits ---

async function fetchPage(url) {
  const res = await fetch(url.href, { headers: { Accept: 'text/html' } });
  if (!res.ok || !/text\/html/.test(res.headers.get('content-type') || '')) {
    throw new Error(`nav: ${res.status} ${url.href}`);
  }
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  return { url: new URL(res.url || url.href), head: doc.head, body: doc.body };
}

// on back/forward the address bar already shows url: assigning the current url with a fragment
// can keep the old document on screen, so reload instead
function fullLoad(url, action) {
  if (action === 'restore') window.location.reload();
  else window.location.assign(url.href);
}

// action: 'push' (link click), 'replace' (link to the current page), 'restore' (back/forward,
// with the id of the history entry being restored)
async function visit(url, action, restoreId) {
  const id = ++visitId;
  progress.stop(); // of a superseded visit
  emit('visit', { url: url.href, action });
  const cached = action === 'restore' && cache.get(pageUrl(url));
  let page;
  if (cached) {
    page = { url, head: cached.head.cloneNode(true), body: cached.body.cloneNode(true) };
  } else {
    progress.start();
    try {
      page = await fetchPage(url);
    } catch (e) {
      if (id !== visitId) return; // superseded: the newer visit decides where we go
      debug('nav', 'fallback to full load', e);
      fullLoad(url, action);
      return;
    } finally {
      if (id === visitId) progress.stop();
    }
    if (id !== visitId) return; // a newer visit started meanwhile
    // standalone pages (/1000/, /2025/...) have their own layout, CSS and head scripts
    if (!page.body.querySelector(PERMANENT)) {
      fullLoad(url, action);
      return;
    }
    if (url.hash && !page.url.hash) page.url.hash = url.hash; // fetch() drops the hash
  }

  cacheSnapshot();
  if (action === 'restore') {
    entryId = restoreId;
  } else {
    entryId = newEntryId();
    history[action === 'push' ? 'pushState' : 'replaceState']({ nav: entryId }, '', page.url.href);
  }
  currentUrl = pageUrl(page.url);
  render(page);
  scrollAfterRender(page.url, action === 'restore' && scrolls.get(entryId));
  emit('load', { url: page.url.href });
}

function onClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  const link = e.target.closest && e.target.closest('a[href]');
  if (!(link instanceof HTMLAnchorElement)) return;
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
  if (link.closest('[data-nav="false"]')) return;
  const url = new URL(link.href);
  if (url.origin !== window.location.origin) return;
  if (/\.(?!html?$)[a-z0-9]+$/i.test(url.pathname)) return; // files: mp3, rss, images...
  const samePage = pageUrl(url) === currentUrl;
  if (samePage && url.hash) {
    // in-page anchor: the browser handles it; an entry never scrolled has no position saved yet
    scrolls.set(entryId, [window.scrollX, window.scrollY]);
    return;
  }
  e.preventDefault();
  visit(url, samePage ? 'replace' : 'push');
}

function onPopState(e) {
  // a visit still loading was for the entry we just left
  visitId++;
  progress.stop();
  const state = e.state;
  const url = new URL(window.location.href);
  if (!state || !state.nav) {
    // entries made by the browser (same-page hash links): adopt them, so each keeps its own
    // scroll position
    const id = newEntryId();
    history.replaceState({ ...state, nav: id }, '', url.href);
    if (pageUrl(url) === currentUrl) entryId = id;
    else visit(url, 'restore', id);
    return;
  }
  if (pageUrl(url) !== currentUrl) return visit(url, 'restore', state.nav);
  // another entry of the page being shown (hash links): only its scroll position differs
  if (state.nav !== entryId) {
    entryId = state.nav;
    const position = scrolls.get(entryId);
    if (position) window.scrollTo(...position);
  }
}

// scrollRestoration is manual for in-place navigation, so a reload or Back into this document
// after it was unloaded is ours to restore: the browser no longer does it
function restoreScrollAfterFullLoad() {
  try {
    JSON.parse(sessionStorage.getItem(SCROLLS_KEY) || '[]').forEach(([id, pos]) =>
      scrolls.set(id, pos)
    );
  } catch (e) {
    debug('nav', 'no saved scroll positions', e);
  }
  window.addEventListener('pagehide', () => {
    scrolls.set(entryId, [window.scrollX, window.scrollY]); // the scroll event may not have fired yet
    try {
      sessionStorage.setItem(SCROLLS_KEY, JSON.stringify([...scrolls].slice(-50)));
    } catch (e) {
      debug('nav', 'scroll positions not saved', e);
    }
  });
  const position = scrolls.get(entryId);
  if (!position) return;
  window.scrollTo(...position);
  const restoredId = entryId;
  // layout shifts can move scrollY without reader input
  let readerActive = false;
  const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
  const onInput = () => (readerActive = true);
  inputs.forEach((e) => window.addEventListener(e, onInput, { passive: true }));
  // images and fonts may still grow the page: try again once everything has loaded
  window.addEventListener(
    'load',
    () => {
      inputs.forEach((e) => window.removeEventListener(e, onInput));
      if (readerActive || entryId !== restoredId || window.scrollY >= position[1]) return;
      window.scrollTo(...position);
    },
    { once: true }
  );
}

export function startNav() {
  if (!window.history.pushState || !window.DOMParser) return;
  history.scrollRestoration = 'manual';
  entryId = (history.state && history.state.nav) || newEntryId();
  restoreScrollAfterFullLoad();
  history.replaceState({ ...history.state, nav: entryId }, '', window.location.href);
  currentUrl = pageUrl(new URL(window.location.href));

  document.addEventListener('click', onClick);
  window.addEventListener('popstate', onPopState);
  window.addEventListener('scroll', () => scrolls.set(entryId, [window.scrollX, window.scrollY]), {
    passive: true,
  });
  document.addEventListener('theme:change', clearCache);
}

// fires nav:load for the first page too, like turbolinks:load did
export function onFirstLoad() {
  const fire = () => emit('load', { url: window.location.href });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fire);
  else fire();
}
