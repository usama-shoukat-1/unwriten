/**
 * Supabase adapter — used only when VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY are present. The anon key is public by design;
 * Row Level Security (see supabase/schema.sql) protects writes.
 * Never place a service-role key in this file or in .env files that ship.
 */
import { createClient } from '@supabase/supabase-js';
import { prepareFile } from './media.js';
import { idbGet, idbPut, STORES } from './db.js';

const URL = import.meta.env.VITE_SUPABASE_URL || '';
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const MEDIA_BUCKET = import.meta.env.VITE_SUPABASE_BUCKET || 'unwritten-media';
export const CONTENT_TABLE = import.meta.env.VITE_SUPABASE_CONTENT_TABLE || 'unwritten_content';
export const MEDIA_TABLE = import.meta.env.VITE_SUPABASE_MEDIA_TABLE || 'unwritten_media';

export const supabaseConfigured = () => Boolean(URL && ANON_KEY);

let client = null;
export function getClient() {
  if (!client) {
    client = createClient(URL, ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

export function createSupabaseAdapter() {
  const mediaIndex = new Map();
  let listeners = new Set();

  const urlFor = (path) => getClient().storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;

  return {
    mode: 'cloud',
    label: new URL(URL).hostname,
    auth: {
      enabled: true,
      async getUser() {
        const { data } = await getClient().auth.getUser();
        return data?.user || null;
      },
      async signIn(email, password) {
        const { data, error } = await getClient().auth.signInWithPassword({ email, password });
        if (error) throw error;
        return data.user;
      },
      async signOut() {
        await getClient().auth.signOut();
      },
      onChange(cb) {
        const { data } = getClient().auth.onAuthStateChange((_event, session) => cb(session?.user || null));
        return () => data?.subscription?.unsubscribe?.();
      },
    },

    async init() {
      const { data, error } = await getClient().from(MEDIA_TABLE).select('*').limit(5000);
      if (!error && data) {
        data.forEach((row) => mediaIndex.set(row.id, row));
      }
      return { mode: 'cloud', mediaRows: mediaIndex.size };
    },

    async loadContent() {
      const { data, error } = await getClient()
        .from(CONTENT_TABLE)
        .select('data, updated_at')
        .eq('id', 'site')
        .maybeSingle();
      if (error) throw new Error(`Could not read the published archive: ${error.message}`);
      if (!data) return { content: null, updatedAt: null, source: 'empty' };
      return { content: data.data, updatedAt: data.updated_at, source: 'supabase' };
    },

    async saveContent(content) {
      const updatedAt = new Date().toISOString();
      const { error } = await getClient()
        .from(CONTENT_TABLE)
        .upsert({ id: 'site', data: content, updated_at: updatedAt }, { onConflict: 'id' });
      if (error) throw new Error(`Save failed: ${error.message}`);
      listeners.forEach((fn) => fn(content));
      return { updatedAt };
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    async ingestMedia(file, { onProgress, preferredId } = {}) {
      const record = await prepareFile(file, { preferredId });
      onProgress?.(0.45);
      const ext = record.kind === 'video' ? (record.name.split('.').pop() || 'mp4') : 'webp';
      const path = `${record.id}.${ext}`;
      const thumbPath = record.thumb ? `${record.id}_thumb.webp` : null;
      const uploads = [
        getClient()
          .storage.from(MEDIA_BUCKET)
          .upload(path, record.blob, { cacheControl: '31536000', upsert: false, contentType: record.kind === 'video' ? record.type : 'image/webp' }),
      ];
      if (thumbPath && record.thumb) {
        uploads.push(
          getClient()
            .storage.from(MEDIA_BUCKET)
            .upload(thumbPath, record.thumb, { cacheControl: '31536000', upsert: false, contentType: 'image/webp' }),
        );
      }
      const results = await Promise.all(uploads);
      const failed = results.find((r) => {
        if (!r.error) return false;
        const message = String(r.error.message || '').toLowerCase();
        // Re-importing a backup on a second device targets the same paths;
        // an existing identical file is not an error.
        return !(message.includes('already exists') || message.includes('duplicate') || r.error.statusCode === '409');
      });
      if (failed) throw new Error(`Upload failed: ${failed.error.message}`);
      onProgress?.(0.85);

      const row = {
        id: record.id,
        path,
        thumb_path: thumbPath,
        kind: record.kind,
        width: record.width,
        height: record.height,
        size: record.size,
        name: record.name,
        created_at: new Date().toISOString(),
      };
      const { error } = await getClient().from(MEDIA_TABLE).insert(row);
      if (error) throw new Error(`Could not register the upload: ${error.message}`);
      mediaIndex.set(row.id, row);

      // Keep a small local copy so the editor stays fast on this device.
      await idbPut(STORES.media, { ...record, remote: true }).catch(() => {});
      onProgress?.(1);
      return { id: row.id, kind: row.kind, width: row.width, height: row.height, name: row.name, uri: urlFor(path), thumbUri: thumbPath ? urlFor(thumbPath) : null };
    },

    async resolveUrl(mediaId, { thumb = false } = {}) {
      if (!mediaId) return null;
      const row = mediaIndex.get(mediaId);
      if (row) {
        if (row.kind === 'video') return urlFor(row.path);
        return urlFor(thumb && row.thumb_path ? row.thumb_path : row.path);
      }
      const local = await idbGet(STORES.media, mediaId).catch(() => null);
      if (local) {
        const blob = thumb ? local.thumb || local.blob : local.blob;
        if (blob) return URL.createObjectURL(blob);
      }
      // Fall back to a conventional path so legacy/exported ids still resolve.
      return urlFor(`${mediaId}.webp`);
    },

    async mediaMeta(mediaId) {
      return mediaIndex.get(mediaId) || null;
    },

    async deleteMedia(mediaId) {
      const row = mediaIndex.get(mediaId);
      const paths = row ? [row.path, row.thumb_path].filter(Boolean) : [];
      if (paths.length) await getClient().storage.from(MEDIA_BUCKET).remove(paths);
      const { error } = await getClient().from(MEDIA_TABLE).delete().eq('id', mediaId);
      if (error) throw new Error(`Could not delete media: ${error.message}`);
      mediaIndex.delete(mediaId);
    },

    async listMedia() {
      return [...mediaIndex.values()]
        .map((row) => ({ id: row.id, name: row.name || row.id, kind: row.kind, width: row.width, height: row.height, size: row.size, createdAt: row.created_at }))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    },

    async mediaStats() {
      const rows = [...mediaIndex.values()];
      return {
        count: rows.length,
        bytes: rows.reduce((sum, r) => sum + (Number(r.size) || 0), 0),
        images: rows.filter((r) => r.kind === 'image').length,
        videos: rows.filter((r) => r.kind === 'video').length,
      };
    },
  };
}
