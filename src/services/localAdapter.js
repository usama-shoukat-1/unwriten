/**
 * Local-first adapter. Everything lives on this machine:
 *   content  -> IndexedDB (`unwritten-archive` / content)
 *   mirror   -> localStorage (crash-safe copy of the text document)
 *   media    -> public/images/* on disk (relative paths) when the dev server is
 *               running, plus an IndexedDB cache of the media records/blobs
 *
 * This is a complete, working mode with no account and no cloud service.
 */
import { idbGet, idbPut, STORES } from './db.js';
import { allMedia, deleteMedia, getMediaUrl, ingestFile, mediaStats } from './media.js';

const MIRROR_KEY = 'unwritten:content-mirror';
const MIRROR_META_KEY = 'unwritten:content-mirror:meta';

function writeMirror(content) {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(content));
    localStorage.setItem(MIRROR_META_KEY, new Date().toISOString());
  } catch {
    /* storage full — IndexedDB remains the source of truth */
  }
}

export function readMirror() {
  try {
    const raw = localStorage.getItem(MIRROR_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function createLocalAdapter() {
  let listeners = new Set();

  return {
    mode: 'local',
    label: 'This browser',
    auth: {
      enabled: false,
      async getUser() {
        return null;
      },
      onChange() {
        return () => {};
      },
    },

    async init() {
      return { mode: 'local' };
    },

    async loadContent() {
      const doc = await idbGet(STORES.content, 'site').catch(() => null);
      if (doc?.content) return { content: doc.content, updatedAt: doc.updatedAt || null, source: 'indexeddb' };
      const mirror = readMirror();
      if (mirror) return { content: mirror, updatedAt: null, source: 'mirror' };
      return { content: null, updatedAt: null, source: 'empty' };
    },

    async saveContent(content) {
      const updatedAt = new Date().toISOString();
      await idbPut(STORES.content, { content, updatedAt }, 'site');
      writeMirror(content);
      listeners.forEach((fn) => {
        try {
          fn(content);
        } catch {
          /* ignore */
        }
      });
      return { updatedAt };
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async ingestMedia(file, { onProgress, preferredId, preferredPath, persistToDisk } = {}) {
      onProgress?.(0.2);
      // Writes the compressed photograph into public/images/ when the dev
      // server is running, and always caches the record in IndexedDB.
      const record = await ingestFile(file, { preferredId, preferredPath, persistToDisk });
      onProgress?.(1);
      return record;
    },

    async resolveUrl(mediaId, opts = {}) {
      return getMediaUrl(mediaId, opts);
    },

    async deleteMedia(mediaId) {
      await deleteMedia(mediaId);
    },

    async mediaStats() {
      return mediaStats();
    },

    async listMedia() {
      const records = await allMedia();
      return records.map(({ blob, thumb, ...rest }) => rest).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    },
  };
}
