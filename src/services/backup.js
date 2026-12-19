/**
 * Backup + restore.
 *
 * New format (v3) embeds photographs so a backup is genuinely portable.
 * The importer also accepts the old local backup JSON (moments/thoughts/goals
 * arrays, photo blobs or data URLs) and converts it through migration.js.
 */
import { allMedia, blobToDataUrl, dataUrlToBlob, getMediaRecord } from './media.js';
import { normalizeContent, SCHEMA_VERSION } from '../model/schema.js';
import { mapLegacyData, looksLikeLegacy } from './migration.js';

export const BACKUP_FORMAT = 'unwritten-backup';

export function backupFileName(ext = 'json') {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `the-unwritten-backup-${stamp}.${ext}`;
}

export async function buildBackup(content, { includeMedia = true, onProgress } = {}) {
  const payload = {
    app: 'THE UNWRITTEN',
    format: BACKUP_FORMAT,
    schema: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    includesMedia: includeMedia,
    content,
    media: [],
  };
  if (includeMedia) {
    const records = await allMedia();
    let done = 0;
    for (const record of records) {
      try {
        const dataUrl = record.blob ? await blobToDataUrl(record.blob) : null;
        const thumbDataUrl = record.thumb ? await blobToDataUrl(record.thumb) : null;
        payload.media.push({
          id: record.id,
          name: record.name,
          type: record.type,
          kind: record.kind,
          width: record.width,
          height: record.height,
          // Relative file paths (public/images/...): restored as-is when the
          // file still exists, so a backup never duplicates photographs.
          path: record.path || null,
          thumbPath: record.thumbPath || null,
          dataUrl,
          thumbDataUrl,
        });
      } catch {
        /* skip unreadable records, never abort the whole backup */
      }
      done += 1;
      onProgress?.(done / records.length, `Packing ${done} of ${records.length} files`);
    }
  }
  return payload;
}

export function backupToBlob(payload) {
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function parseBackupFile(file) {
  const text = await file.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  return json;
}

/**
 * Turn any supported JSON (new backup, or legacy export) into a
 * { content, mediaFiles, report } bundle ready to import.
 */
export async function interpretBackup(json) {
  if (!json || typeof json !== 'object') throw new Error('This backup appears to be empty.');

  // New format
  if (json.format === BACKUP_FORMAT && json.content) {
    const content = normalizeContent(json.content);
    const mediaFiles = (json.media || [])
      .filter((m) => m.dataUrl || m.blob)
      .map((m) => ({ id: m.id, name: m.name || `${m.id}.webp`, dataUrl: m.dataUrl, blob: m.blob, type: m.type, path: m.path || null, thumbPath: m.thumbPath || null }));
    return {
      type: 'unwritten',
      content,
      mediaFiles,
      report: {
        albums: content.albums.length,
        photos: (content.gallery?.photos || []).length,
        thoughts: content.thoughts.length,
        goals: content.goals.length,
        media: mediaFiles.length,
      },
    };
  }

  // A raw content document (someone exported just the data)
  if (json.sections && (json.site || json.albums)) {
    return {
      type: 'unwritten',
      content: normalizeContent(json),
      mediaFiles: [],
      report: { ...summarise(normalizeContent(json)), media: 0 },
    };
  }

  // Legacy
  if (looksLikeLegacy(json)) {
    const mapped = mapLegacyData(json);
    return {
      type: 'legacy',
      content: mapped.content,
      mediaFiles: mapped.mediaFiles,
      report: mapped.report,
    };
  }

  throw new Error('Unrecognised backup file. It does not look like a THE UNWRITTEN backup.');
}

const summarise = (content) => ({
  albums: content.albums.length,
  photos: (content.gallery?.photos || []).length,
  thoughts: content.thoughts.length,
  goals: content.goals.length,
});

/** Restore media blobs into the active storage adapter, preserving ids. */
export async function restoreMedia(mediaFiles, adapter, onProgress) {
  let done = 0;
  const failures = [];
  for (const item of mediaFiles) {
    try {
      const existing = await getMediaRecord(item.id).catch(() => null);
      if (existing) {
        done += 1;
        onProgress?.(done / mediaFiles.length, 'Already present');
        continue;
      }
      let blob = item.blob;
      if (!blob && item.dataUrl) blob = await dataUrlToBlob(item.dataUrl);
      if (!blob) throw new Error('No image data in this record.');
      const file = new File([blob], item.name || `${item.id}.webp`, { type: item.type || blob.type || 'image/webp' });
      // Keep the original relative path when that file is already in public/images/.
      await adapter.ingestMedia(file, { preferredId: item.id, preferredPath: item.path || null });
    } catch (error) {
      failures.push({ id: item.id, message: error.message });
    }
    done += 1;
    onProgress?.(done / mediaFiles.length, `Restoring ${done} of ${mediaFiles.length}`);
  }
  return failures;
}

/**
 * Merge an imported document into the current one.
 * `replace` is explicit and always confirmed in the UI first.
 */
export function mergeContent(current, incoming, { replace = false } = {}) {
  if (replace) return incoming;
  const byId = (list) => new Map(list.map((item) => [item.id, item]));
  const mergeList = (a = [], b = []) => {
    const map = byId(a);
    for (const item of b) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return [...map.values()];
  };
  return normalizeContent({
    ...current,
    gallery: {
      ...(current.gallery || {}),
      photos: mergeList(current.gallery?.photos, incoming.gallery?.photos),
    },
    albums: mergeList(current.albums, incoming.albums),
    thoughts: mergeList(current.thoughts, incoming.thoughts),
    goals: mergeList(current.goals, incoming.goals),
    chapters: mergeList(current.chapters, incoming.chapters),
    // Sections and design stay exactly as they are unless replacing.
    site: current.site,
    sections: current.sections,
  });
}
