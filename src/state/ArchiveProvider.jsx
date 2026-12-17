import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getArchive } from '../services/archive.js';
import { normalizeContent } from '../model/schema.js';
import { applyTheme } from './theme.js';

const ArchiveContext = createContext(null);

export function ArchiveProvider({ children }) {
  const adapter = useMemo(() => getArchive(), []);
  const [content, setContent] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!adapter.auth?.enabled);
  const contentRef = useRef(null);

  contentRef.current = content;

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      await adapter.init?.();
      const result = await adapter.loadContent();
      if (result?.content) {
        const normalized = normalizeContent(result.content);
        setContent(normalized);
        setUpdatedAt(result.updatedAt || normalized.meta?.updatedAt || null);
      } else {
        setContent(null);
      }
      setStatus('ready');
      return result;
    } catch (err) {
      setError(err.message || 'Could not open the archive.');
      setStatus('error');
      return null;
    }
  }, [adapter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!adapter.auth?.enabled) return undefined;
    let mounted = true;
    adapter.auth
      .getUser()
      .then((current) => mounted && setUser(current))
      .catch(() => {})
      .finally(() => mounted && setAuthReady(true));
    const unsubscribe = adapter.auth.onChange((nextUser) => {
      setUser(nextUser);
      // Re-read published content when the editor signs in or out.
      load();
    });
    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [adapter, load]);

  const save = useCallback(
    async (next) => {
      setSaving(true);
      setError(null);
      try {
        const stamped = { ...next, meta: { ...next.meta, updatedAt: new Date().toISOString() } };
        const result = await adapter.saveContent(stamped);
        setContent(stamped);
        setUpdatedAt(result?.updatedAt || stamped.meta.updatedAt);
        return stamped;
      } catch (err) {
        setError(err.message || 'Saving failed.');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [adapter],
  );

  /** Replace the whole document (used by imports, resets and migration). */
  const replaceContent = useCallback(
    async (next, { persist = true } = {}) => {
      const normalized = normalizeContent(next);
      setContent(normalized);
      if (persist) await save(normalized);
      return normalized;
    },
    [save],
  );

  useEffect(() => {
    if (content?.site?.theme) applyTheme(content.site.theme);
  }, [content?.site?.theme]);

  const value = useMemo(
    () => ({
      adapter,
      content,
      status,
      error,
      updatedAt,
      saving,
      user,
      authReady,
      isCloud: adapter.mode === 'cloud',
      storageLabel: adapter.mode === 'cloud' ? 'Supabase' : 'This browser',
      reload: load,
      save,
      replaceContent,
      setContent,
      canEdit: adapter.mode !== 'cloud' || Boolean(user),
    }),
    [adapter, content, status, error, updatedAt, saving, user, authReady, load, save, replaceContent],
  );

  return <ArchiveContext.Provider value={value}>{children}</ArchiveContext.Provider>;
}

export function useArchive() {
  const context = useContext(ArchiveContext);
  if (!context) throw new Error('useArchive must be used inside ArchiveProvider');
  return context;
}
