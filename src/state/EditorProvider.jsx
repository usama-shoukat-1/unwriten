import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useArchive } from './ArchiveProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirm } from '../components/common/ConfirmProvider.jsx';
import { createSection, defaultContent, deepMerge, normalizeContent } from '../model/schema.js';
import { uniqueSlug, uid } from '../lib/id.js';

const EditorContext = createContext(null);

const clone = (value) => (typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)));

/** Deep-clone a section while giving every nested object a fresh id. */
function cloneSection(section) {
  const next = clone(section);
  next.id = uid('sec');
  next.slug = `${section.slug}-copy`;
  const refresh = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(refresh);
      return;
    }
    if (node.id) node.id = uid(node.id.split('_')[0] || 'id');
    Object.values(node).forEach(refresh);
  };
  refresh(next);
  next.id = uid('sec');
  return next;
}

export function EditorProvider({ children }) {
  const { content, save: persist, setContent, canEdit, adapter, status } = useArchive();
  const toast = useToast();
  const confirm = useConfirm();

  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [draft, setDraftState] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [addTarget, setAddTarget] = useState(null); // index where a new section will go
  const [panelTab, setPanelTab] = useState('design');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [manager, setManager] = useState(null); // content manager opened from the canvas
  const [mediaRequest, setMediaRequest] = useState(null);

  const draftRef = useRef(null);
  const lastHistory = useRef({ key: null, time: 0 });
  // The document that a live (non-editing) change is applied to. Kept in a ref
  // so two quick clicks cannot both read the same stale version.
  const liveRef = useRef(content);
  useEffect(() => {
    liveRef.current = content;
  }, [content]);

  draftRef.current = draft;

  const update = useCallback((updater, { mergeKey = null, history = true } = {}) => {
    const prev = draftRef.current;
    if (!prev) return;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    if (!next || next === prev) return;
    if (history) {
      const now = Date.now();
      const coalesce = mergeKey && lastHistory.current.key === mergeKey && now - lastHistory.current.time < 800;
      if (!coalesce) {
        setPast((list) => [...list.slice(-59), prev]);
        setFuture([]);
      }
      lastHistory.current = { key: mergeKey, time: now };
    }
    draftRef.current = next;
    setDraftState(next);
    setDirty(true);
  }, []);

  const startEditing = useCallback(() => {
    if (!canEdit) {
      toast.error('Sign in as the archive owner to edit this site.');
      return;
    }
    const base = content || (status === 'ready' ? defaultContent() : null);
    if (!base) {
      toast.error('The archive is still loading. Try again in a moment.');
      return;
    }
    draftRef.current = normalizeContent(clone(base));
    setDraftState(draftRef.current);
    setPast([]);
    setFuture([]);
    setDirty(false);
    setEditing(true);
    setPreview(false);
    setSidebarOpen(true);
    setPanelTab('design');
    document.documentElement.dataset.editing = 'true';
  }, [canEdit, content, status, toast]);

  const closeEditing = useCallback(
    async ({ force = false } = {}) => {
      if (dirty && !force) {
        const shouldDiscard = await confirm({
          title: 'Leave without saving?',
          message: 'Your recent changes will be discarded. Save first if you want to keep them.',
          confirmLabel: 'Discard changes',
          cancelLabel: 'Keep editing',
        });
        if (!shouldDiscard) return false;
      }
      setEditing(false);
      setPreview(false);
      setManager(null);
      setDraftState(null);
      draftRef.current = null;
      setDirty(false);
      setPast([]);
      setFuture([]);
      setSelectedSectionId(null);
      setSidebarOpen(false);
      document.documentElement.dataset.editing = 'false';
      return true;
    },
    [confirm, dirty],
  );

  const save = useCallback(async () => {
    const current = draftRef.current;
    if (!current) return false;
    setSaving(true);
    try {
      const saved = await persist(current);
      draftRef.current = saved;
      setDraftState(saved);
      setContent(saved);
      setDirty(false);
      toast.success('Archive saved.');
      return true;
    } catch (error) {
      toast.error(error.message || 'Could not save. Your changes are still here — try again.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [persist, setContent, toast]);

  const discard = useCallback(async () => {
    const ok = await confirm({
      title: 'Discard all changes?',
      message: 'Everything since you entered Edit Mode will be reverted to the last saved version.',
      confirmLabel: 'Discard',
    });
    if (!ok) return;
    const base = normalizeContent(content || defaultContent());
    draftRef.current = base;
    setDraftState(base);
    setPast([]);
    setFuture([]);
    setDirty(false);
    toast.info('Changes discarded.');
  }, [confirm, content, toast]);

  const undo = useCallback(() => {
    setPast((list) => {
      if (!list.length) return list;
      const prev = list[list.length - 1];
      setFuture((f) => {
        const current = draftRef.current;
        return current ? [current, ...f].slice(0, 60) : f;
      });
      draftRef.current = prev;
      setDraftState(prev);
      setDirty(true);
      lastHistory.current = { key: null, time: 0 };
      return list.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((list) => {
      if (!list.length) return list;
      const next = list[0];
      setPast((p) => {
        const current = draftRef.current;
        return current ? [...p.slice(-59), current] : p;
      });
      draftRef.current = next;
      setDraftState(next);
      setDirty(true);
      lastHistory.current = { key: null, time: 0 };
      return list.slice(1);
    });
  }, []);

  /* ---------------- sections ---------------- */

  const patchSite = useCallback((updater, options) => update((c) => ({ ...c, site: typeof updater === 'function' ? updater(c.site) : deepMerge(c.site, updater) }), options), [update]);

  const setTheme = useCallback((patch, options) => patchSite((site) => ({ ...site, theme: deepMerge(site.theme, patch) }), options), [patchSite]);

  const patchSection = useCallback(
    (id, patch, options) =>
      update(
        (c) => ({
          ...c,
          sections: c.sections.map((section) => (section.id === id ? deepMerge(section, typeof patch === 'function' ? patch(section) : patch) : section)),
        }),
        options,
      ),
    [update],
  );

  const patchSectionContent = useCallback(
    (id, patch, options) => patchSection(id, (section) => ({ content: deepMerge(section.content, typeof patch === 'function' ? patch(section.content) : patch) }), options),
    [patchSection],
  );

  const addSection = useCallback(
    (type, index = null) => {
      const current = draftRef.current;
      if (!current) return null;
      const section = createSection(type);
      section.slug = uniqueSlug(section.slug, current.sections.map((s) => s.slug));
      section.navLabel = section.navLabel || 'Section';
      update((c) => {
        const sections = [...c.sections];
        const at = index === null || index === undefined ? sections.length : Math.max(0, Math.min(index, sections.length));
        sections.splice(at, 0, section);
        return { ...c, sections };
      });
      setSelectedSectionId(section.id);
      setAddTarget(null);
      toast.success(`“${section.navLabel}” section added.`);
      return section;
    },
    [toast, update],
  );

  const duplicateSection = useCallback(
    (id) => {
      update((c) => {
        const index = c.sections.findIndex((s) => s.id === id);
        if (index < 0) return c;
        const copy = cloneSection(c.sections[index]);
        copy.slug = uniqueSlug(copy.slug, c.sections.map((s) => s.slug));
        const sections = [...c.sections];
        sections.splice(index + 1, 0, copy);
        return { ...c, sections };
      });
      toast.success('Section duplicated.');
    },
    [toast, update],
  );

  const deleteSection = useCallback(
    async (id) => {
      const section = draftRef.current?.sections.find((s) => s.id === id);
      const ok = await confirm({
        title: `Delete “${section?.title || 'this section'}”?`,
        message: 'The section is removed from the site. Its content is not deleted from your archive — undo is available until you save.',
        confirmLabel: 'Delete section',
      });
      if (!ok) return;
      update((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== id) }));
      setSelectedSectionId((current) => (current === id ? null : current));
      toast.info('Section deleted. Undo if that was a mistake.');
    },
    [confirm, toast, update],
  );

  const moveSection = useCallback(
    (fromId, toId) =>
      update((c) => {
        const from = c.sections.findIndex((s) => s.id === fromId);
        const to = c.sections.findIndex((s) => s.id === toId);
        if (from < 0 || to < 0 || from === to) return c;
        const sections = [...c.sections];
        const [moved] = sections.splice(from, 1);
        sections.splice(to, 0, moved);
        return { ...c, sections };
      }),
    [update],
  );

  const reorderSections = useCallback((sections) => update((c) => ({ ...c, sections })), [update]);

  const shiftSection = useCallback(
    (id, direction) =>
      update((c) => {
        const index = c.sections.findIndex((s) => s.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= c.sections.length) return c;
        const sections = [...c.sections];
        const [moved] = sections.splice(index, 1);
        sections.splice(target, 0, moved);
        return { ...c, sections };
      }),
    [update],
  );

  const toggleSectionVisible = useCallback(
    (id) => patchSection(id, (section) => ({ visible: section.visible === false })),
    [patchSection],
  );

  /* ---------------- collections ---------------- */

  const updateCollection = useCallback(
    (key, updater, options) => update((c) => ({ ...c, [key]: updater(c[key] || []) }), options),
    [update],
  );

  const upsertItem = useCallback(
    (key, item) =>
      update((c) => {
        const list = c[key] || [];
        const index = list.findIndex((entry) => entry.id === item.id);
        const next = index >= 0 ? list.map((entry) => (entry.id === item.id ? item : entry)) : [item, ...list];
        return { ...c, [key]: next };
      }),
    [update],
  );

  const removeItem = useCallback(
    (key, id) =>
      update((c) => ({
        ...c,
        [key]: (c[key] || []).filter((entry) => entry.id !== id),
        ...(key === 'albums'
          ? { chapters: (c.chapters || []).map((chapter) => ({ ...chapter, albumIds: (chapter.albumIds || []).filter((albumId) => albumId !== id) })) }
          : {}),
      })),
    [update],
  );

  /**
   * Write a change straight to the saved archive — no Edit Mode required.
   *
   * Used by the Someday task manager, whose whole point is that ticking a task
   * is one click. While Edit Mode is open the change belongs to the draft like
   * every other edit (and is saved with the editor's Save button); otherwise it
   * is persisted immediately and the published view updates in place.
   */
  const commitLive = useCallback(
    async (updater) => {
      if (editing) {
        update(updater);
        return true;
      }
      if (!canEdit) {
        toast.error('Only the archive owner can change this.');
        return false;
      }
      const base = liveRef.current;
      if (!base) return false;
      const next = typeof updater === 'function' ? updater(base) : updater;
      if (!next || next === base) return true;
      liveRef.current = next;
      try {
        await persist(next);
        return true;
      } catch (error) {
        liveRef.current = content;
        toast.error(error.message || 'That change could not be saved.');
        return false;
      }
    },
    [canEdit, content, editing, persist, toast, update],
  );

  /* ---------------- media picker ---------------- */

  const pickMedia = useCallback(
    (options = {}) =>
      new Promise((resolve) => {
        setMediaRequest({ options: { multiple: false, kind: 'image', ...options }, resolve });
      }),
    [],
  );

  const resolveMediaRequest = useCallback((result) => {
    mediaRequest?.resolve?.(result);
    setMediaRequest(null);
  }, [mediaRequest]);

  const pickImage = useCallback(
    async (options = {}) => {
      const picked = await pickMedia({ ...options, multiple: false });
      return picked?.[0]?.id || null;
    },
    [pickMedia],
  );

  /* ---------------- misc ---------------- */

  const openManager = useCallback((kind) => {
    setManager(kind);
  }, []);

  const closeManager = useCallback(() => setManager(null), []);

  const viewContent = editing || preview ? draft : content;

  const setDraft = useCallback((next, options) => update(() => next, options), [update]);

  useEffect(() => {
    if (!editing) return undefined;
    const onBeforeUnload = (event) => {
      if (!dirty) return undefined;
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    const onKey = (event) => {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta) return;
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      } else if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('keydown', onKey);
    };
  }, [editing, dirty, save, undo, redo]);

  useEffect(() => {
    if (editing) return;
    document.documentElement.dataset.editing = 'false';
  }, [editing]);

  useEffect(() => {
    if (!editing || !preview) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, preview]);

  const value = useMemo(
    () => ({
      editing,
      preview,
      draft,
      viewContent,
      canEdit,
      dirty,
      saving,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      selectedSectionId,
      panelTab,
      sidebarOpen,
      addTarget,
      mediaRequest,
      adapter,
      setPreview,
      setSelectedSectionId,
      setPanelTab,
      setSidebarOpen,
      setAddTarget,
      startEditing,
      closeEditing,
      save,
      discard,
      undo,
      redo,
      update,
      setDraft,
      patchSite,
      setTheme,
      patchSection,
      patchSectionContent,
      addSection,
      duplicateSection,
      deleteSection,
      moveSection,
      reorderSections,
      shiftSection,
      toggleSectionVisible,
      updateCollection,
      upsertItem,
      removeItem,
      commitLive,
      pickMedia,
      pickImage,
      resolveMediaRequest,
      manager,
      openManager,
      closeManager,
    }),
    [
      editing, preview, draft, viewContent, dirty, saving, past.length, future.length, selectedSectionId, panelTab,
      sidebarOpen, addTarget, mediaRequest, adapter, startEditing, closeEditing, save, discard, undo, redo,
      update, setDraft, patchSite, setTheme, patchSection, patchSectionContent, addSection, duplicateSection,
      deleteSection, moveSection, reorderSections, shiftSection, toggleSectionVisible, updateCollection,
      upsertItem, removeItem, commitLive, canEdit, pickMedia, pickImage, resolveMediaRequest, manager, openManager, closeManager,
    ],
  );

  return (
    <EditorContext.Provider value={value}>
      {children}
    </EditorContext.Provider>
  );
}

export function useEditor() {
  const context = useContext(EditorContext);
  if (!context) throw new Error('useEditor must be used inside EditorProvider');
  return context;
}
