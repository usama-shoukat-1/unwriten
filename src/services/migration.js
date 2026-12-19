/**
 * Legacy rescue.
 *
 * The original THE UNWRITTEN kept text entries in localStorage and
 * photographs in IndexedDB. The exact key names changed between versions, so
 * this module *discovers* old data by shape instead of trusting a fixed key.
 *
 * Rules:
 *  - Nothing is ever deleted or overwritten.
 *  - Old entries are converted into the new collections and merged by id.
 *  - Every recovered photograph is kept, even orphaned ones (they land in a
 *    "Recovered photographs" album).
 *  - A raw snapshot of everything found is written to localStorage first.
 */
import { createAlbum, createThought, createGoal, createPhoto, normalizeContent } from '../model/schema.js';
import { listDatabases, readForeignDatabase } from './db.js';
import { idbGet, STORES } from './db.js';
import { uid } from '../lib/id.js';

const ENTRY_KEY_HINTS = /moment|memor|thought|goal|journal|diary|entr|archive|unwritten|photo|image/i;
const PHOTO_KEY_HINTS = /photo|image|media|picture|asset/i;
const OWN_DB = 'unwritten-archive';

const asArray = (value) => (Array.isArray(value) ? value : []);
const str = (value) => (value === null || value === undefined ? '' : typeof value === 'string' ? value : String(value));
const pick = (obj, keys) => {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};
const pickArray = (obj, keys) => {
  for (const key of keys) {
    const value = obj?.[key];
    if (Array.isArray(value) && value.length) return value;
    if (typeof value === 'string' && value.trim()) return [value];
  }
  return [];
};

const DATA_URL = /^data:(image|video)\/[-+.\w]+[;,]\s*base64,/i;
const isDataUrl = (value) => typeof value === 'string' && DATA_URL.test(value);
const isBlob = (value) => typeof Blob !== 'undefined' && value instanceof Blob;
const isProbablyMediaId = (value) => typeof value === 'string' && /^(md|ph|lg|img|photo|blob)[_-][\w-]+$/i.test(value);

let hashCounter = 0;
const newLegacyMediaId = () => `lg_${Date.now().toString(36)}${(hashCounter += 1).toString(36)}`;

/* ------------------------------------------------------------------ */
/* Shape detection                                                     */
/* ------------------------------------------------------------------ */

export function looksLikeLegacy(json) {
  if (!json || typeof json !== 'object') return false;
  if (Array.isArray(json)) return json.length > 0 && json.some((item) => item && typeof item === 'object');
  const keys = Object.keys(json).map((k) => k.toLowerCase());
  const hasCollections = ['moments', 'thoughts', 'goals', 'photos', 'entries', 'memories'].some((key) => keys.includes(key));
  const isBackup = json.format === 'unwritten-backup';
  return hasCollections && !isBackup;
}

function classifyEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const keys = Object.keys(entry).map((k) => k.toLowerCase());
  const hasStory = ['story', 'description', 'text', 'body', 'content', 'note', 'notes'].some((k) => keys.includes(k));
  const hasPhoto = ['photo', 'photoId', 'photoIds', 'image', 'images', 'media', 'mediaIds', 'cover'].some((k) => keys.includes(k));
  const hasGoalFlags = ['done', 'completed', 'progress', 'targetdate', 'deadline'].some((k) => keys.includes(k));
  const hasTitle = keys.includes('title') || keys.includes('name') || keys.includes('heading');
  const hasDate = keys.some((k) => k === 'date' || k === 'createdat' || k === 'when' || k === 'day');
  if (hasGoalFlags && (hasTitle || hasStory)) return 'goal';
  if (hasPhoto && (hasTitle || hasStory) && hasDate) return 'moment';
  if (hasPhoto && (hasTitle || hasStory)) return 'moment';
  if (hasStory && hasTitle) return 'thought';
  if (hasStory) return 'thought';
  if (hasTitle && hasDate) return 'moment';
  return null;
}

function photoFromValue(value, bucket, seen) {
  if (!value) return null;
  if (isDataUrl(value)) {
    if (seen.has(value)) return seen.get(value);
    const id = newLegacyMediaId();
    bucket.push({ id, dataUrl: value, name: `${id}.webp` });
    seen.set(value, id);
    return id;
  }
  if (typeof value === 'object') {
    if (isBlob(value)) {
      const id = newLegacyMediaId();
      bucket.push({ id, blob: value, name: `${id}.webp`, type: value.type });
      return id;
    }
    const direct = pick(value, ['dataUrl', 'url', 'src', 'data', 'href', 'source']);
    if (typeof direct === 'string') {
      if (isDataUrl(direct)) return photoFromValue(direct, bucket, seen);
      if (/^https?:\/\//.test(direct) || direct.startsWith('blob:')) return { url: direct };
    }
    if (isBlob(value.blob)) return photoFromValue(value.blob, bucket, seen);
    if (value.id || value.key) return `ref:${str(value.id || value.key)}`;
  }
  if (typeof value === 'string') {
    if (/^https?:\/\//.test(value) || value.startsWith('blob:')) return { url: value };
    if (isProbablyMediaId(value) || value.length < 120) return `ref:${value}`;
  }
  return null;
}

/**
 * Pure conversion of a legacy data object into new content + media list.
 * No browser APIs are touched here, so this is unit-testable.
 */
export function mapLegacyData(raw) {
  const bucket = [];
  const seen = new Map();
  const notes = [];
  const rawObj = Array.isArray(raw) ? { moments: raw } : raw || {};

  // Collections can be under several names.
  const moments = asArray(rawObj.moments || rawObj.memories || rawObj.entries).filter((e) => e && typeof e === 'object');
  const thoughts = asArray(rawObj.thoughts || rawObj.writings || rawObj.journal).filter((e) => e && typeof e === 'object');
  const goals = asArray(rawObj.goals || rawObj.someday || rawObj.dreams).filter((e) => e && typeof e === 'object');
  const loosePhotos = asArray(rawObj.photos || rawObj.images || rawObj.media);

  // Index all known photo records so id references can be resolved.
  const photoIndex = new Map();
  for (const photo of loosePhotos) {
    if (!photo || typeof photo !== 'object') continue;
    const id = photo.id || photo.key || photo.name;
    if (!id) continue;
    const media = photoFromValue(photo, bucket, seen);
    if (media) photoIndex.set(String(id), media);
  }

  const usedMedia = new Set();

  const resolveRefs = (refs) => {
    const out = [];
    for (const ref of refs) {
      if (ref === null || ref === undefined || ref === '') continue;
      if (typeof ref === 'string' && photoIndex.has(ref)) {
        out.push(photoIndex.get(ref));
        continue;
      }
      if (typeof ref === 'object' && (ref.id || ref.key) && photoIndex.has(String(ref.id || ref.key))) {
        out.push(photoIndex.get(String(ref.id || ref.key)));
        continue;
      }
      const media = photoFromValue(ref, bucket, seen);
      if (media) out.push(media);
    }
    return out;
  };

  const toPhoto = (media, caption = '') => {
    if (!media) return null;
    if (typeof media === 'object' && media.url && !media.id) {
      return createPhoto({ mediaId: null, url: media.url, caption });
    }
    if (typeof media === 'string' && media.startsWith('ref:')) {
      const target = photoIndex.get(media.slice(4));
      if (!target) return null;
      if (typeof target === 'object' && target.url && !target.id) return createPhoto({ mediaId: null, url: target.url, caption });
      return createPhoto({ mediaId: target, caption });
    }
    if (typeof media === 'object' && media.url) return createPhoto({ mediaId: null, url: media.url, caption });
    usedMedia.add(media);
    return createPhoto({ mediaId: media, caption });
  };

  // Old "moments" are albums now: the Memories collection. Their ids are kept
  // (namespaced) so chapters and backups that reference them still resolve.
  const migratedAlbums = [];
  for (const entry of moments) {
    const title = str(pick(entry, ['title', 'name', 'caption', 'heading'])) || 'Untitled moment';
    const date = str(pick(entry, ['date', 'when', 'day', 'createdAt', 'created_at', 'timestamp']));
    const location = str(pick(entry, ['location', 'place', 'where', 'city', 'country']));
    const description = str(pick(entry, ['story', 'description', 'text', 'body', 'note', 'notes', 'content', 'caption']));
    const category = str(pick(entry, ['category', 'type', 'kind', 'tag']));
    const tags = asArray(pick(entry, ['tags', 'labels'])).map(str).filter(Boolean);
    const refs = pickArray(entry, ['photos', 'photoIds', 'images', 'imageIds', 'media', 'mediaIds', 'photo', 'photoId', 'image', 'cover']);
    const photos = resolveRefs(refs).map((media) => toPhoto(media)).filter(Boolean);
    migratedAlbums.push(
      createAlbum({
        id: `lg_${entry.id || uid('me')}`,
        title,
        date: date.slice(0, 10) || '',
        location,
        description,
        excerpt: '',
        categories: category ? [category] : [],
        tags,
        photos,
        coverPhotoId: photos[0]?.id || null,
        legacyId: entry.id || null,
      }),
    );
  }

  const newThoughts = [];
  for (const entry of thoughts) {
    const title = str(pick(entry, ['title', 'name', 'heading']));
    const body = str(pick(entry, ['body', 'text', 'content', 'thought', 'note', 'description']));
    const refs = pickArray(entry, ['photos', 'photoIds', 'images', 'imageIds', 'photo', 'photoId', 'image']);
    const photoIds = resolveRefs(refs)
      .map((media) => toPhoto(media))
      .filter(Boolean)
      .map((photo) => photo.mediaId)
      .filter(Boolean);
    newThoughts.push(
      createThought({
        id: `lg_${entry.id || uid('th')}`,
        title: title || body.slice(0, 48) || 'Untitled thought',
        body,
        date: str(pick(entry, ['date', 'createdAt', 'created_at', 'when'])).slice(0, 10),
        category: str(pick(entry, ['category', 'type'])),
        tags: asArray(pick(entry, ['tags', 'labels'])).map(str).filter(Boolean),
        photoIds,
        legacyId: entry.id || null,
      }),
    );
  }

  const newGoals = [];
  for (const entry of goals) {
    const title = str(pick(entry, ['title', 'text', 'name', 'goal', 'label'])) || 'Untitled goal';
    const completed = Boolean(pick(entry, ['completed', 'done', 'finished', 'achieved']));
    newGoals.push(
      createGoal({
        id: `lg_${entry.id || uid('go')}`,
        title,
        description: str(pick(entry, ['description', 'note', 'notes', 'why'])),
        category: str(pick(entry, ['category', 'type'])),
        targetDate: str(pick(entry, ['targetDate', 'target_date', 'deadline', 'date', 'when'])).slice(0, 10),
        completed,
        priority: str(pick(entry, ['priority'])) || 'normal',
        progress: completed ? 100 : Number(pick(entry, ['progress'])) || 0,
        legacyId: entry.id || null,
      }),
    );
  }

  // Photographs that were never attached to an entry are still preserved.
  const unclaimed = bucket.filter((item) => !usedMedia.has(item.id) && item.id);
  const albums = [];
  if (unclaimed.length) {
    const photos = unclaimed.map((item) => createPhoto({ mediaId: item.id, caption: '' }));
    albums.push(
      createAlbum({
        id: `lg_album_${Date.now().toString(36)}`,
        title: 'Recovered photographs',
        subtitle: 'Photographs found in the old archive',
        description: 'These photographs were stored in the previous version of THE UNWRITTEN. Captions can be added in Edit Mode.',
        photos,
        coverPhotoId: photos[0]?.id || null,
      }),
    );
  }

  const content = normalizeContent({
    albums: [...albums, ...migratedAlbums],
    thoughts: newThoughts,
    goals: newGoals,
  });

  if (!moments.length && !thoughts.length && !goals.length && !loosePhotos.length) {
    notes.push('No recognisable entries were found.');
  }

  return {
    content,
    mediaFiles: bucket,
    report: {
      moments: migratedAlbums.length,
      thoughts: newThoughts.length,
      goals: newGoals.length,
      photos: bucket.length,
      media: bucket.length,
      albums: content.albums.length,
      notes,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Discovery (browser APIs)                                            */
/* ------------------------------------------------------------------ */

function collectFromLocalStorage() {
  const found = { entries: [], photos: [], keys: [] };
  let keys = [];
  try {
    keys = Object.keys(localStorage);
  } catch {
    return found;
  }
  for (const key of keys) {
    if (key.startsWith('unwritten:legacy-snapshot')) continue;
    if (!ENTRY_KEY_HINTS.test(key) && !PHOTO_KEY_HINTS.test(key)) continue;
    let value;
    try {
      value = localStorage.getItem(key);
    } catch {
      continue;
    }
    if (!value) continue;
    // Base64 photograph stored directly as a value
    if (isDataUrl(value)) {
      found.photos.push({ id: key, dataUrl: value });
      found.keys.push(key);
      continue;
    }
    if (value.length > 8000 && !value.trim().startsWith('{') && !value.trim().startsWith('[')) continue;
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      continue;
    }
    found.keys.push(key);
    harvest(parsed, found);
  }
  return found;
}

function harvest(value, found, depth = 0) {
  if (!value || depth > 4) return;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (isDataUrl(item)) found.photos.push({ id: newLegacyMediaId(), dataUrl: item });
      else if (item && typeof item === 'object') harvest(item, found, depth + 1);
    }
    return;
  }
  if (typeof value !== 'object') return;
  if (value.format === 'unwritten-backup') return;

  const collections = ['moments', 'memories', 'thoughts', 'goals', 'photos', 'images', 'entries'];
  const hasCollection = collections.some((key) => Array.isArray(value[key]));
  if (hasCollection) {
    for (const key of collections) {
      for (const item of asArray(value[key])) {
        if (isDataUrl(item)) {
          found.photos.push({ id: newLegacyMediaId(), dataUrl: item });
        } else if (key === 'photos' || key === 'images') {
          found.photos.push(item);
        } else if (item && typeof item === 'object') {
          found.entries.push(item);
        }
      }
    }
  } else {
    const kind = classifyEntry(value);
    if (kind) found.entries.push(value);
    for (const nested of Object.values(value)) {
      if (nested && typeof nested === 'object') harvest(nested, found, depth + 1);
    }
  }
}

async function collectFromIndexedDB() {
  const found = { entries: [], photos: [], databases: [] };
  const databases = await listDatabases();
  for (const info of databases) {
    if (!info?.name || info.name === OWN_DB) continue;
    found.databases.push(info.name);
    const records = await readForeignDatabase(info.name);
    if (!records.length) continue;
    for (const { record, store } of records) {
      if (!record) continue;
      const blobs = Object.values(record).filter(isBlob);
      for (const blob of blobs) {
        if (blob.type.startsWith('image/') || blob.type.startsWith('video/')) {
          found.photos.push({
            id: record.id || record.key || newLegacyMediaId(),
            blob,
            name: record.name || `${store}-${record.id || 'file'}`,
            type: blob.type,
          });
        }
      }
      const dataUrls = Object.values(record).filter(isDataUrl);
      for (const dataUrl of dataUrls) {
        found.photos.push({ id: record.id || record.key || newLegacyMediaId(), dataUrl });
      }
      if (!blobs.length && !dataUrls.length) {
        const kind = classifyEntry(record);
        if (kind) found.entries.push(record);
      }
    }
  }
  return found;
}

export async function detectLegacySources() {
  const local = collectFromLocalStorage();
  const indexed = await collectFromIndexedDB().catch(() => ({ entries: [], photos: [], databases: [] }));

  const entries = [...local.entries, ...indexed.entries];
  const photos = [...local.photos, ...indexed.photos];
  const hasOwnContent = Boolean(await idbGet(STORES.content, 'site').catch(() => null));

  return {
    hasOwnContent,
    entries,
    photos,
    keys: local.keys,
    databases: indexed.databases,
    hasAnything: entries.length > 0 || photos.length > 0,
  };
}

/** Convert a discovery result into a plan the UI can preview and import. */
export function buildMigrationPlan(scan) {
  const grouped = { moments: [], thoughts: [], goals: [] };
  const plural = { moment: 'moments', thought: 'thoughts', goal: 'goals' };
  for (const entry of scan.entries || []) {
    const kind = classifyEntry(entry);
    const bucket = plural[kind];
    if (bucket && grouped[bucket]) grouped[bucket].push(entry);
  }
  const plan = mapLegacyData({
    moments: grouped.moments,
    thoughts: grouped.thoughts,
    goals: grouped.goals,
    photos: scan.photos || [],
  });
  return { ...plan, raw: { entries: scan.entries, photos: scan.photos?.map(({ blob, ...rest }) => rest) } };
}

export function writeLegacySnapshot(scan) {
  try {
    const key = `unwritten:legacy-snapshot:${new Date().toISOString()}`;
    const serialisable = {
      keys: scan.keys,
      databases: scan.databases,
      entries: scan.entries,
      photos: (scan.photos || []).map((photo) => ({ id: photo.id, name: photo.name, dataUrl: photo.dataUrl || null, hasBlob: Boolean(photo.blob) })),
    };
    localStorage.setItem(key, JSON.stringify(serialisable));
    return key;
  } catch {
    return null;
  }
}
