// Russian date formatting (replaces date-fns, same output).

// date-fns ru abbreviations (Intl would give "февр."): fixed, so no browser locale-data variance
const MONTHS = [
  'янв.',
  'фев.',
  'мар.',
  'апр.',
  'мая',
  'июн.',
  'июл.',
  'авг.',
  'сент.',
  'окт.',
  'нояб.',
  'дек.',
];
const pad = (n) => String(n).padStart(2, '0');

// "01 дек. 2026"
export function formatDate(date) {
  return `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

// "01 дек. 2026, 14:05"
export function formatDateTime(date) {
  return `${formatDate(date)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const relative = new Intl.RelativeTimeFormat('ru', { numeric: 'always' });
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// "5 минут назад" / "через 2 часа": one unit, rounded, like date-fns formatDistanceToNowStrict
export function timeAgo(date, now = Date.now()) {
  const ms = date.getTime() - now;
  const abs = Math.abs(ms);
  let value;
  let unit;
  if (abs < MINUTE) [value, unit] = [Math.round(abs / 1000), 'second'];
  else if (abs < HOUR) [value, unit] = [Math.round(abs / MINUTE), 'minute'];
  else if (abs < DAY) [value, unit] = [Math.round(abs / HOUR), 'hour'];
  else if (abs < 30 * DAY) [value, unit] = [Math.round(abs / DAY), 'day'];
  else if (abs < 365 * DAY) [value, unit] = [Math.round(abs / (30 * DAY)), 'month'];
  else [value, unit] = [Math.round(abs / (365 * DAY)), 'year'];
  if (unit === 'month' && value === 12) [value, unit] = [1, 'year'];
  return relative.format(ms > 0 ? value : -value, unit); // -0: "0 секунд назад"
}
