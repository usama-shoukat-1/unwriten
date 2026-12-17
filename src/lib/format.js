const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Tolerant date formatting: accepts 2024, 2024-03, 2024-03-12, ISO strings. */
export function formatDate(value, { long = true, fallback = '' } = {}) {
  if (!value) return fallback;
  const text = String(value).trim();
  const yearOnly = /^\d{4}$/.exec(text);
  if (yearOnly) return text;
  const yearMonth = /^(\d{4})-(\d{2})$/.exec(text);
  if (yearMonth) {
    const month = MONTHS[Number(yearMonth[2]) - 1] || '';
    return long ? `${month} ${yearMonth[1]}`.trim() : `${yearMonth[2]}/${yearMonth[1]}`;
  }
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (dayMatch) {
    const [, y, m, d] = dayMatch;
    return long ? `${Number(d)} ${MONTHS[Number(m) - 1] || ''} ${y}`.trim() : text.slice(0, 10);
  }
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return long ? `${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}` : parsed.toISOString().slice(0, 10);
  }
  return text || fallback;
}

export function year(value) {
  const text = String(value || '');
  const match = /(\d{4})/.exec(text);
  return match ? match[1] : '';
}

export function formatBytes(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

const IRREGULAR_PLURALS = { memory: 'memories', entry: 'entries', story: 'stories', day: 'days' };

/** "1 album", "2 albums", "2 memories" — never "2 memorys". */
export function formatCount(n, singular, plural) {
  const word = plural
    || IRREGULAR_PLURALS[singular]
    || (/[^aeiou]y$/.test(singular) ? `${singular.slice(0, -1)}ies` : `${singular}s`);
  return `${n} ${n === 1 ? singular : word}`;
}

export function relativeTime(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso, { long: false });
}

export const parseList = (value) =>
  (Array.isArray(value) ? value : String(value || '').split(','))
    .map((item) => String(item).trim())
    .filter(Boolean);

export const truncate = (value = '', length = 180) => {
  const text = String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
};
