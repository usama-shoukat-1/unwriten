/**
 * Minimal IndexedDB helper (no dependencies).
 * Stores: `content` (one site document), `media` (image/video blobs), `meta`.
 */
const DB_NAME = 'unwritten-archive';
const DB_VERSION = 1;

export const STORES = { content: 'content', media: 'media', meta: 'meta' };

let dbPromise = null;
let memoryFallback = null;

function supported() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function openDB() {
  if (!supported()) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.content)) db.createObjectStore(STORES.content);
      if (!db.objectStoreNames.contains(STORES.media)) db.createObjectStore(STORES.media, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORES.meta)) db.createObjectStore(STORES.meta);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the archive database.'));
    request.onblocked = () => reject(new Error('The archive database is blocked by another tab.'));
  });
  return dbPromise;
}

async function withStore(storeName, mode, run) {
  if (!supported()) {
    const request = run(memoryStore(storeName));
    return request?.__request ? request.__request.result : request;
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let transaction;
    let request;
    try {
      transaction = db.transaction(storeName, mode);
      request = run(transaction.objectStore(storeName));
    } catch (error) {
      reject(error);
      return;
    }

    // Reads and writes through an IDBRequest resolve with request.result —
    // the value the caller actually wants (a record, an array, a key).
    if (request && typeof request === 'object' && 'onsuccess' in request) {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Database request failed.'));
    }

    transaction.oncomplete = () => {
      if (!request) resolve(undefined);
    };
    transaction.onerror = () => reject(transaction.error || new Error('Database transaction failed.'));
    transaction.onabort = () => reject(transaction.error || new Error('Database transaction aborted.'));
  });
}

function memoryStore(storeName) {
  if (!memoryFallback) memoryFallback = { content: new Map(), media: new Map(), meta: new Map() };
  const map = memoryFallback[storeName] || (memoryFallback[storeName] = new Map());
  return {
    get: (key) => ({ __request: { result: map.get(key) } }),
    put: (value, key) => {
      map.set(key === undefined ? value.id : key, value);
      return { __request: { result: value } };
    },
    delete: (key) => {
      map.delete(key);
      return { __request: { result: undefined } };
    },
    getAll: () => ({ __request: { result: [...map.values()] } }),
    clear: () => {
      map.clear();
      return { __request: { result: undefined } };
    },
  };
}

export const idbGet = (store, key) => withStore(store, 'readonly', (s) => s.get(key));
export const idbPut = (store, value, key) => withStore(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key)));
export const idbDelete = (store, key) => withStore(store, 'readwrite', (s) => s.delete(key));
export const idbAll = (store) => withStore(store, 'readonly', (s) => s.getAll());
export const idbClear = (store) => withStore(store, 'readwrite', (s) => s.clear());

export async function idbCount(store) {
  const all = await idbAll(store).catch(() => []);
  return all.length;
}

/** Enumerate every IndexedDB database the browser exposes (used by migration). */
export async function listDatabases() {
  try {
    if (typeof indexedDB.databases === 'function') {
      return await indexedDB.databases();
    }
  } catch {
    /* some browsers refuse without a user gesture */
  }
  return [];
}

/** Read every record of every object store in an arbitrary (legacy) database. */
export async function readForeignDatabase(name) {
  if (!supported()) return [];
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(name);
    } catch {
      resolve([]);
      return;
    }
    request.onupgradeneeded = () => {
      // A brand-new db should not be created by us; close immediately.
      request.result.close();
    };
    request.onerror = () => resolve([]);
    request.onsuccess = async () => {
      const db = request.result;
      if (request.result.version === 1 && !db.objectStoreNames.length) {
        db.close();
        resolve([]);
        return;
      }
      const storeNames = [...db.objectStoreNames];
      if (!storeNames.length) {
        db.close();
        resolve([]);
        return;
      }
      const out = [];
      let pending = storeNames.length;
      const done = () => {
        pending -= 1;
        if (pending === 0) {
          db.close();
          resolve(out);
        }
      };
      for (const storeName of storeNames) {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => {
            for (const record of req.result || []) out.push({ store: storeName, db: name, record });
            done();
          };
          req.onerror = () => done();
        } catch {
          done();
        }
      }
    };
  });
}
