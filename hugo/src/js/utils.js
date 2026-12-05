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

export function getTextSnippet(html) {
  const LENGTH = 120;
  const tmp = document.createElement('div');
  tmp.innerHTML = html.replace('</p><p>', ' ').replace(/src=".*"/, '');

  const result = tmp.innerText || '';
  const snippet = result.substr(0, LENGTH);

  return snippet.length === LENGTH && result.length !== LENGTH ? `${snippet}...` : snippet;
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
      link.rel = link.rel.length ? `${link.rel} noopener` : 'noopener';
      link.target = '_blank';
    }
  }
}
