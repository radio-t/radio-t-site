// Tiny DOM helpers: replace preact (JSX building real elements, no re-rendering) and mark.js.

const flatten = (children) =>
  children.flat(Infinity).filter((c) => c != null && c !== false && c !== true);

// JSX factory (vite.config.mjs sets pragma h): <div className="x">{text}</div> -> HTMLElement
export function h(tag, props, ...children) {
  if (typeof tag === 'function') return tag({ ...props, children });
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props || {})) {
    if (value == null || value === false || name === 'key') continue;
    if (name === 'className') el.className = value;
    else if (name === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2).toLowerCase(), value);
    } else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...flatten(children));
  return el;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// letters that match their accented forms, as mark.js (used before) did: 'cafe' marks 'café'
const DIACRITICS = [
  'aàáảãạăằắẳẵặâầấẩẫậäåāąAÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÄÅĀĄ',
  'cçćčCÇĆČ',
  'dđďDĐĎ',
  'eèéẻẽẹêềếểễệëěēęEÈÉẺẼẸÊỀẾỂỄỆËĚĒĘ',
  'iìíỉĩịîïīIÌÍỈĨỊÎÏĪ',
  'lłLŁ',
  'nñňńNÑŇŃ',
  'oòóỏõọôồốổỗộơởỡớờợöøōOÒÓỎÕỌÔỒỐỔỖỘƠỞỠỚỜỢÖØŌ',
  'rřRŘ',
  'sšśșşSŠŚȘŞ',
  'tťțţTŤȚŢ',
  'uùúủũụưừứửữựûüůūUÙÚỦŨỤƯỪỨỬỮỰÛÜŮŪ',
  'yýỳỷỹỵÿYÝỲỶỸỴŸ',
  'zžżźZŽŻŹ',
];
const foldDiacritics = (s) =>
  [...s]
    .map((ch) => {
      const group = DIACRITICS.find((g) => g.includes(ch));
      return group ? `[${group}]` : ch;
    })
    .join('');

// Wraps case-insensitive matches of each word of `query` (longest first) in <mark>,
// like mark.js defaults (separate words, partial matches).
export function highlight(root, query) {
  const words = [...new Set(query.split(' ').filter((w) => w.trim()))].sort(
    (a, b) => b.length - a.length
  );
  if (!words.length) return;
  const re = new RegExp(words.map((w) => foldDiacritics(escapeRegExp(w))).join('|'), 'gi');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement.closest('mark, script, style')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.data;
    const parts = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue;
      parts.push(text.slice(last, m.index), h('mark', null, m[0]));
      last = m.index + m[0].length;
    }
    if (!parts.length) continue;
    parts.push(text.slice(last));
    node.replaceWith(...parts.filter((p) => p !== ''));
  }
}
