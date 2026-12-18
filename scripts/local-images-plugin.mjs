/**
 * Local image store for THE UNWRITTEN.
 *
 * The site is a static React app, so a browser can never create a file on disk
 * by itself — an upload only ever reaches IndexedDB. This Vite plugin adds the
 * one missing piece while you work locally: a tiny endpoint that receives the
 * already-compressed photographs and writes them into public/images/.
 *
 *   GET    /api/images          -> { ok, dir, count }  (capability probe)
 *   POST   /api/images          -> writes public/images/<name>.webp
 *   DELETE /api/images/<file>   -> removes that file again
 *
 * It also serves GET /images/<file> straight from disk. Vite's static handler
 * caches the public directory when the server starts, so a photograph written
 * a moment ago would answer with index.html (and show as a broken image) until
 * the next restart. Serving uploads ourselves removes that gap.
 *
 * Files live in the repository (`public/images/`), so they survive a refresh, a
 * dev-server restart, `npm run build` (Vite copies public/ into dist/) and a
 * push to GitHub. When the app is deployed to a static host there is no
 * endpoint, the client falls back to keeping pictures in IndexedDB, and the
 * upload tells the owner so.
 *
 * Deliberately dependency-free: node:fs, node:path, node:crypto only.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const IMAGE_ROUTE = '/api/images';
export const DEFAULT_TARGETS = ['public/images'];
export const MAX_IMAGE_BYTES = 60 * 1024 * 1024;

const EXT_BY_TYPE = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

const SAFE_EXT = /^(webp|jpe?g|png|gif|avif|svg|mp4|webm)$/i;

const CONTENT_TYPES = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

/** "My Holiday (2).JPG" -> "my-holiday-2" */
export function safeBaseName(name = '') {
  // Only the last path segment is kept, so "../../etc/passwd" is just "passwd".
  const base = String(name).split(/[\\/]/).pop() || '';
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return slug || 'photograph';
}

export function extensionFor(contentType = '', name = '') {
  const type = String(contentType).split(';')[0].trim().toLowerCase();
  if (EXT_BY_TYPE[type]) return EXT_BY_TYPE[type];
  const fromName = String(name).split('.').pop().toLowerCase();
  return SAFE_EXT.test(fromName) ? fromName.replace(/^jpeg$/, 'jpg') : '';
}

/** Refuse anything that is not a real picture/video, whatever it claims to be. */
export function sniffKind(buffer) {
  if (!buffer || buffer.length < 12) return null;
  const at = (offset, bytes) => bytes.every((byte, index) => buffer[offset + index] === byte);
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (buffer.slice(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (buffer.slice(0, 4).toString('latin1') === 'RIFF' && buffer.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buffer.slice(4, 12).toString('latin1').match(/^ftyp(avif|avis|heic|heix|mif1|msf1)$/)) return 'image/avif';
  if (buffer.slice(4, 8).toString('latin1') === 'ftyp') return 'video/mp4';
  if (at(0, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
  if (/^\s*<svg[\s>]/i.test(buffer.slice(0, 200).toString('utf8'))) return 'image/svg+xml';
  return null;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('File is too large.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

function resolveTargets(targets) {
  return targets.map((target) => ({ label: target, dir: path.resolve(process.cwd(), target) }));
}

async function countImages(dir) {
  try {
    const files = await readdir(dir);
    return files.filter((file) => SAFE_EXT.test(file.split('.').pop() || '')).length;
  } catch {
    return 0;
  }
}

/**
 * Serves uploaded files from the image directories, ahead of Vite's static
 * handler, so a photograph written seconds ago is never answered with the SPA
 * shell. Only flat, known-extension file names are served.
 */
export function createImageFileServer({ targets = DEFAULT_TARGETS, mount = '/images' } = {}) {
  const resolved = resolveTargets(Array.isArray(targets) ? targets : [targets]);
  const prefix = mount.endsWith('/') ? mount : `${mount}/`;

  return async function imageFileServer(req, res, next) {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      if (typeof next === 'function') next();
      return;
    }
    const url = (req.url || '/').split('?')[0];
    if (!url.startsWith(prefix)) {
      if (typeof next === 'function') next();
      return;
    }
    const file = decodeURIComponent(url.slice(prefix.length));
    if (!file || file.includes('/') || file.includes('\\') || file.includes('..') || !SAFE_EXT.test(file.split('.').pop() || '')) {
      if (typeof next === 'function') next();
      else sendJson(res, 400, { ok: false, error: 'Invalid file name.' });
      return;
    }

    for (const target of resolved) {
      const full = path.join(target.dir, file);
      if (!full.startsWith(target.dir)) continue;
      let info;
      try {
        info = await stat(full);
      } catch {
        continue;
      }
      if (!info.isFile()) continue;
      const ext = (file.split('.').pop() || '').toLowerCase().replace(/^jpeg$/, 'jpg');
      res.statusCode = 200;
      res.setHeader('content-type', CONTENT_TYPES[ext] || 'application/octet-stream');
      res.setHeader('content-length', String(info.size));
      res.setHeader('cache-control', 'no-cache');
      if (method === 'HEAD') {
        res.end();
        return;
      }
      createReadStream(full).on('error', () => res.destroy()).pipe(res);
      return;
    }

    if (typeof next === 'function') next();
    else sendJson(res, 404, { ok: false, error: 'Not found.' });
  };
}

/**
 * Builds the request handler. Exported on its own so the test suite can drive
 * it over a throwaway http server and a temp directory.
 */
export function createImageHandler({ targets = DEFAULT_TARGETS, maxBytes = MAX_IMAGE_BYTES } = {}) {
  const resolved = resolveTargets(Array.isArray(targets) ? targets : [targets]);

  return async function imageHandler(req, res, next) {
    const url = (req.url || '/').split('?')[0];
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'GET' && (url === '/' || url === '' || url === '/index')) {
      const count = await countImages(resolved[0].dir);
      sendJson(res, 200, {
        ok: true,
        storage: 'filesystem',
        dir: resolved[0].label,
        dirs: resolved.map((item) => item.label),
        count,
      });
      return;
    }

    if (method === 'POST' && (url === '/' || url === '' || url === '/index')) {
      let buffer;
      try {
        buffer = await readBody(req, maxBytes);
      } catch (error) {
        sendJson(res, error.statusCode || 400, { ok: false, error: error.message });
        return;
      }
      if (!buffer?.length) {
        sendJson(res, 400, { ok: false, error: 'Empty upload.' });
        return;
      }
      const declared = String(req.headers['content-type'] || '');
      const sniffed = sniffKind(buffer);
      if (!sniffed) {
        sendJson(res, 415, { ok: false, error: 'That file is not a readable image or video.' });
        return;
      }
      const requestedName = decodeURIComponent(String(req.headers['x-file-name'] || 'photograph'));
      const ext = extensionFor(declared || sniffed, requestedName) || extensionFor(sniffed) || 'webp';
      const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 6);
      const stamp = Date.now().toString(36);
      const files = [];
      let name = `${safeBaseName(requestedName)}-${stamp}-${hash}.${ext}`;

      for (const target of resolved) {
        await mkdir(target.dir, { recursive: true });
        let attempt = 0;
        for (;;) {
          const candidate = attempt === 0 ? name : `${name.replace(/\.[^.]+$/, '')}-${attempt}.${ext}`;
          try {
            await writeFile(path.join(target.dir, candidate), buffer, { flag: 'wx' });
            files.push({ dir: target.label, file: path.join(target.label, candidate) });
            if (attempt > 0) name = candidate;
            break;
          } catch (error) {
            if (error.code === 'EEXIST' && attempt < 20) {
              attempt += 1;
              continue;
            }
            sendJson(res, 500, { ok: false, error: `Could not write the file: ${error.message}` });
            return;
          }
        }
      }

      sendJson(res, 201, {
        ok: true,
        url: `images/${name}`,
        name,
        bytes: buffer.length,
        type: sniffed,
        files: files.map((item) => item.file),
      });
      return;
    }

    if (method === 'DELETE' && url.length > 1) {
      const file = decodeURIComponent(url.replace(/^\//, ''));
      if (file.includes('/') || file.includes('\\') || file.includes('..') || !SAFE_EXT.test(file.split('.').pop() || '')) {
        sendJson(res, 400, { ok: false, error: 'Invalid file name.' });
        return;
      }
      const deleted = [];
      for (const target of resolved) {
        const full = path.join(target.dir, file);
        if (!full.startsWith(target.dir)) {
          sendJson(res, 400, { ok: false, error: 'Invalid path.' });
          return;
        }
        try {
          await unlink(full);
          deleted.push(path.join(target.label, file));
        } catch (error) {
          if (error.code !== 'ENOENT') {
            sendJson(res, 500, { ok: false, error: error.message });
            return;
          }
        }
      }
      sendJson(res, 200, { ok: true, deleted });
      return;
    }

    if (typeof next === 'function') next();
    else sendJson(res, 404, { ok: false, error: 'Not found.' });
  };
}

/**
 * Vite plugin. In dev the files go to public/images/ (served at /images/...).
 * In `vite preview` they are also mirrored into dist/images/ when a build is
 * present, so a preview keeps working exactly like the dev server.
 */
export function localImages({ route = IMAGE_ROUTE, targets = DEFAULT_TARGETS } = {}) {
  return {
    name: 'unwritten:local-images',
    configureServer(server) {
      // Registered before Vite's static middleware: uploads must be readable the
      // instant they are written.
      server.middlewares.use(createImageFileServer({ targets }));
      server.middlewares.use(route, createImageHandler({ targets }));
    },
    configurePreviewServer(server) {
      const previewTargets = existsSync(path.resolve(process.cwd(), 'dist'))
        ? [...targets, 'dist/images']
        : targets;
      server.middlewares.use(createImageFileServer({ targets: previewTargets }));
      server.middlewares.use(route, createImageHandler({ targets: previewTargets }));
    },
  };
}

export default localImages;
