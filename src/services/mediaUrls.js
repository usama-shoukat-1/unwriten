/**
 * One place that turns a mediaId into something an <img> can use, whichever
 * storage mode is active. Results are memoised so grids do not re-resolve on
 * every render.
 */
import { getArchive } from './archive.js';

const cache = new Map(); // key -> { promise, url }
const MAX = 500;

export function resolveMediaUrl(mediaId, { thumb = false } = {}) {
  if (!mediaId) return Promise.resolve(null);
  const key = `${mediaId}:${thumb ? 't' : 'f'}`;
  if (cache.has(key)) return cache.get(key);
  const promise = getArchive()
    .resolveUrl(mediaId, { thumb })
    .catch(() => null);
  cache.set(key, promise);
  if (cache.size > MAX) {
    const first = cache.keys().next().value;
    cache.delete(first);
  }
  return promise;
}

export function forgetMediaUrl(mediaId) {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${mediaId}:`)) cache.delete(key);
  }
}

export function clearMediaUrlCache() {
  cache.clear();
}
