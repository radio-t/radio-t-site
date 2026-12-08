// Dev-only namespaced logging, enabled like the `debug` package:
// localStorage.debug = 'hugo:*' (comma-separated patterns, `*` wildcard).
const noop = () => () => {};

function enabled(namespace) {
  let patterns = '';
  try {
    patterns = localStorage.getItem('debug') || '';
  } catch (e) {
    return false;
  }
  return patterns
    .split(/[\s,]+/)
    .filter(Boolean)
    .some((p) =>
      new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*?')}$`).test(
        namespace
      )
    );
}

const create = import.meta.env.DEV
  ? (namespace) =>
      (...args) =>
        enabled(namespace) && console.debug(namespace, ...args)
  : noop;

const pool = {};

export default function (component, ...args) {
  pool[component] = pool[component] || create(`hugo:${component}`);
  if (args.length) return pool[component](...args);
  return pool[component];
}
