/**
 * Media pipeline: compression, thumbnails, files on disk and IndexedDB storage.
 *
 * Photographs are downscaled on import (longest edge 2400px) and a 720px
 * thumbnail is generated too, so albums with thousands of photographs still
 * scroll smoothly. The thumbnail is what grids render; the full-size blob is
 * only loaded by the viewer.
 *
 * Where the bytes end up:
 *   - with the local dev server: written to public/images/ and the record keeps
 *     a relative `path` ("images/photo.webp") plus `thumbPath`. The record is
 *     still cached in IndexedDB so backups and offline work keep working.
 *   - without it (static hosting): IndexedDB blobs only, resolved to object
 *     URLs, exactly as before this change.
 */
import { idbAll, idbDelete, idbGet, idbPut, STORES } from './db.js';
import { uid } from '../lib/id.js';
import { deleteLocalImage, localImageExists, uploadLocalImage } from './localImages.js';

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // per file, before compression
const FULL_MAX = 2400;
const THUMB_MAX = 720;

const recordCache = new Map();
const urlCache = new Map();
const MAX_URLS = 300;

export const isImage = (type = '') => /^image\//.test(type);
export const isVideo = (type = '') => /^video\//.test(type);

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    if (canvas.convertToBlob) {
      canvas.convertToBlob({ type, quality }).then(resolve).catch(() => resolve(null));
      return;
    }
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through to <img> */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be decoded.'));
    };
    image.src = url;
  });
}

async function resize(bitmap, maxEdge) {
  const width = bitmap.width || bitmap.naturalWidth;
  const height = bitmap.height || bitmap.naturalHeight;
  const ratio = Math.min(1, maxEdge / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * ratio));
  const targetH = Math.max(1, Math.round(height * ratio));
  if (typeof OffscreenCanvas === 'function') {
    const canvas = new OffscreenCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const blob = await canvasToBlob(canvas, 'image/webp', 0.86);
    return { blob: blob || (await canvasToBlob(canvas, 'image/jpeg', 0.86)), width: targetW, height: targetH };
  }
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  const blob = (await canvasToBlob(canvas, 'image/webp', 0.86)) || (await canvasToBlob(canvas, 'image/jpeg', 0.86));
  return { blob, width: targetW, height: targetH };
}

async function videoPoster(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    const finish = async (value) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 6000);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = async () => {
      try {
        video.currentTime = Math.min(1, (video.duration || 2) / 3);
      } catch {
        finish(null);
      }
    };
    video.onseeked = async () => {
      try {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * ratio));
        canvas.height = Math.max(1, Math.round(video.videoHeight * ratio));
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.78);
        clearTimeout(timer);
        finish({ blob, width: canvas.width, height: canvas.height });
      } catch {
        clearTimeout(timer);
        finish(null);
      }
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/** Compress one file in memory (no persistence yet). */
export async function prepareFile(file, { preferredId } = {}) {
  if (!file) throw new Error('No file supplied.');
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`${file.name} is larger than 40 MB. Please choose a smaller file.`);
  }
  const id = preferredId || uid('md');
  const base = {
    id,
    name: file.name || 'untitled',
    type: file.type || 'application/octet-stream',
    kind: isVideo(file.type) ? 'video' : 'image',
    originalSize: file.size,
    createdAt: new Date().toISOString(),
  };

  if (isVideo(file.type)) {
    const poster = await videoPoster(file);
    return {
      ...base,
      blob: file,
      thumb: poster?.blob || null,
      width: poster?.width || null,
      height: poster?.height || null,
      size: file.size,
    };
  }

  if (!isImage(file.type)) {
    throw new Error(`${file.name} is not an image or video.`);
  }

  const bitmap = await decode(file);
  const full = await resize(bitmap, FULL_MAX);
  const thumb = await resize(bitmap, THUMB_MAX);
  if (bitmap.close) bitmap.close();

  return {
    ...base,
    blob: full.blob,
    thumb: thumb.blob,
    width: full.width,
    height: full.height,
    size: full.blob?.size || file.size,
  };
}

/**
 * Compress + persist one file.
 *
 * `persistToDisk` (default true) asks the local image endpoint to write the
 * compressed photograph into public/images/. `preferredPath` points the record
 * at a file that already sits in public/ (samples, restored backups) without
 * copying it. Whatever happens, the record is cached in IndexedDB too.
 */
export async function ingestFile(file, { preferredId, preferredPath = null, persistToDisk = true } = {}) {
  const record = await prepareFile(file, { preferredId });

  if (preferredPath) {
    // Already on disk (sample photographs, a restored backup): reference it.
    if (await localImageExists(preferredPath)) record.path = preferredPath;
  } else if (persistToDisk) {
    const saved = await uploadLocalImage(record.blob, { name: record.name });
    if (saved) {
      record.path = saved.url;
      if (record.thumb) {
        const thumbName = `${String(record.name || 'photograph').replace(/\.[^.]+$/, '')}-thumb`;
        const thumb = await uploadLocalImage(record.thumb, { name: thumbName });
        if (thumb) record.thumbPath = thumb.url;
      }
    }
  }

  await idbPut(STORES.media, record);
  recordCache.set(record.id, record);
  return publicRecord(record);
}

function publicRecord(record) {
  if (!record) return null;
  const { blob, thumb, ...rest } = record;
  return rest;
}

export async function getMediaRecord(id) {
  if (!id) return null;
  if (recordCache.has(id)) return recordCache.get(id);
  const record = await idbGet(STORES.media, id);
  if (record) recordCache.set(id, record);
  return record || null;
}

function trimUrls() {
  while (urlCache.size > MAX_URLS) {
    const [key, url] = urlCache.entries().next().value;
    urlCache.delete(key);
    // `path` records cache plain relative strings; only revoke real object URLs.
    if (typeof url === 'string' && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
  }
}

/** Local object URL for a media id. Returns null when the blob is missing. */
export async function getMediaUrl(id, { thumb = false, kindHint = 'image' } = {}) {
  if (!id) return null;
  const key = `${id}:${thumb ? 'thumb' : 'full'}`;
  if (urlCache.has(key)) return urlCache.get(key);
  const record = await getMediaRecord(id);
  if (!record) return null;
  // A file in public/images/ is addressed by its relative path — no blob needed,
  // and the picture survives a refresh, a restart and a rebuild.
  if (record.path) {
    const url = thumb && record.thumbPath ? record.thumbPath : record.path;
    urlCache.set(key, url);
    return url;
  }
  const blob = thumb ? record.thumb || (record.kind === 'image' ? record.blob : null) : record.blob;
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  trimUrls();
  return url;
}

export async function deleteMedia(id) {
  if (!id) return;
  const existing = recordCache.get(id) || (await idbGet(STORES.media, id).catch(() => null));
  recordCache.delete(id);
  for (const key of [...urlCache.keys()]) {
    if (key.startsWith(`${id}:`)) {
      try {
        URL.revokeObjectURL(urlCache.get(key));
      } catch {
        /* ignore */
      }
      urlCache.delete(key);
    }
  }
  await idbDelete(STORES.media, id);
  // Remove the files this record introduced, so public/images/ never keeps
  // photographs the archive no longer references.
  if (existing?.path) await deleteLocalImage(existing.path);
  if (existing?.thumbPath) await deleteLocalImage(existing.thumbPath);
}

export async function allMedia() {
  return idbAll(STORES.media).catch(() => []);
}

export async function mediaStats() {
  const records = await allMedia();
  const bytes = records.reduce((sum, r) => sum + (r.size || 0), 0);
  return { count: records.length, bytes, images: records.filter((r) => r.kind === 'image').length, videos: records.filter((r) => r.kind === 'video').length };
}

/** Remove media records that are no longer referenced anywhere in content. */
export async function collectOrphans(content) {
  const referenced = new Set();
  const add = (id) => id && referenced.add(id);
  for (const album of content.albums || []) {
    add(album.coverPhotoId ? album.photos.find((p) => p.id === album.coverPhotoId)?.mediaId : null);
    album.photos.forEach((p) => add(p.mediaId));
  }
  for (const memory of content.memories || []) {
    add(memory.photos.find((p) => p.id === memory.coverPhotoId)?.mediaId);
    add(memory.coverMediaId);
    memory.photos.forEach((p) => add(p.mediaId));
    (memory.videos || []).forEach((v) => add(v.mediaId));
  }
  for (const thought of content.thoughts || []) (thought.photoIds || []).forEach(add);
  for (const section of content.sections || []) {
    add(section.background?.imageId);
    const c = section.content || {};
    add(c.imageId);
    add(c.secondaryImageId);
    (c.blocks || []).forEach((block) => {
      add(block.mediaId);
      (block.mediaIds || []).forEach(add);
      (block.items || []).forEach((item) => add(item.mediaId));
    });
  }
  for (const chapter of content.chapters || []) (chapter.photoIds || []).forEach(add);
  const records = await allMedia();
  return records.filter((r) => !referenced.has(r.id));
}

export async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}
