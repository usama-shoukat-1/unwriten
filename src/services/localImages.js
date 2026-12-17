/**
 * Browser side of the local image store.
 *
 * The site is static: without help, an upload can only live in IndexedDB. The
 * Vite plugin (scripts/local-images-plugin.mjs) exposes /api/images while the
 * dev server (or `vite preview`) runs, and this module writes photographs to
 * public/images/ through it. Every function degrades to `null` when the
 * endpoint is absent, so the same build keeps working on GitHub Pages, Netlify
 * or anywhere else — those pictures simply stay in the browser and the upload
 * UI says so.
 *
 * Paths returned by the server are relative ("images/photo.webp"), which is
 * what the site stores in its data and renders. Relative paths keep working
 * under a sub-path deployment such as https://user.github.io/repo/.
 */
export const LOCAL_IMAGE_ENDPOINT = '/api/images';

const UPLOAD_TIMEOUT = 30000;

let serverProbe = null;

/** Is a local image endpoint listening? Cached for the session. */
export function hasLocalImageServer() {
  if (!serverProbe) {
    serverProbe = (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const response = await fetch(LOCAL_IMAGE_ENDPOINT, {
          headers: { accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!response.ok) return null;
        const json = await response.json();
        return json?.ok ? json : null;
      } catch {
        return null;
      }
    })();
  }
  return serverProbe;
}

/** Strip "images/" (and any leading slash) so the API receives a bare name. */
export function fileNameFromPath(path = '') {
  return String(path).split('?')[0].split('/').pop() || '';
}

/**
 * Write one compressed blob into public/images/.
 * Returns { url, file, name } or null when no local server is available.
 */
export async function uploadLocalImage(blob, { name = 'photograph' } = {}) {
  if (!blob) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT);
  try {
    const response = await fetch(LOCAL_IMAGE_ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': blob.type || 'application/octet-stream',
        'x-file-name': encodeURIComponent(name),
      },
      body: blob,
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const json = await response.json().catch(() => null);
    if (!json?.ok || !json.url) return null;
    return { url: json.url, file: json.file || json.files?.[0] || null, name: json.name };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Is this stored relative path actually on disk right now? */
export async function localImageExists(url) {
  if (!url || /^(https?:|blob:|data:)/i.test(url)) return false;
  if (!/^[\w.-]+\//.test(url)) return false;
  try {
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

/** Remove a file that was written earlier (used when media is deleted). */
export async function deleteLocalImage(url) {
  if (!url || !/^images\//.test(url)) return false;
  const file = fileNameFromPath(url);
  if (!file) return false;
  try {
    const response = await fetch(`${LOCAL_IMAGE_ENDPOINT}/${encodeURIComponent(file)}`, { method: 'DELETE' });
    if (!response.ok) return false;
    const json = await response.json().catch(() => null);
    return Boolean(json?.ok);
  } catch {
    return false;
  }
}
