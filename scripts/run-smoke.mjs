/**
 * Bundles the smoke test with esbuild (so JSX/imports work) and runs it.
 */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rm } from 'node:fs/promises';

const outfile = resolve('scripts/.smoke.bundle.mjs');

await build({
  entryPoints: ['scripts/smoke-entry.jsx'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
  loader: { '.js': 'jsx', '.jsx': 'jsx', '.css': 'empty' },
  external: ['jsdom', 'fake-indexeddb', '@supabase/supabase-js'],
  logLevel: 'warning',
});

try {
  await import(pathToFileURL(outfile).href);
} finally {
  await rm(outfile, { force: true });
}
