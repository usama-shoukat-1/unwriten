import { createLocalAdapter } from './localAdapter.js';
import { createSupabaseAdapter, supabaseConfigured } from './supabaseAdapter.js';

export { supabaseConfigured };

let instance = null;

/**
 * The one storage adapter for this session.
 * Cloud (Supabase) when configured, otherwise a fully working local archive.
 */
export function getArchive() {
  if (!instance) {
    instance = supabaseConfigured() ? createSupabaseAdapter() : createLocalAdapter();
  }
  return instance;
}

export const isCloudMode = () => supabaseConfigured();
export const storageLabel = () => (supabaseConfigured() ? 'Supabase' : 'This browser');
