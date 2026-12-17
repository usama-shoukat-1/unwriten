/** Short, sortable-ish unique ids used across content and media. */
let counter = 0;
export function uid(prefix = 'id') {
  counter = (counter + 1) % 1296;
  const time = Date.now().toString(36).slice(-5);
  const rand = Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');
  return `${prefix}_${time}${counter.toString(36)}${rand}`;
}

export const slugify = (value = '') =>
  String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'section';

/** Ensure a slug is unique among `taken` by appending -2, -3 ... */
export function uniqueSlug(base, taken = []) {
  const used = new Set(taken);
  let slug = slugify(base);
  if (!used.has(slug)) return slug;
  let n = 2;
  while (used.has(`${slug}-${n}`)) n += 1;
  return `${slug}-${n}`;
}
