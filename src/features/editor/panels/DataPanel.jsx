import { useEffect, useState } from 'react';
import { Button } from '../../../components/common/controls.jsx';
import { useArchive } from '../../../state/ArchiveProvider.jsx';
import { useEditor } from '../../../state/EditorProvider.jsx';
import { useToast } from '../../../state/ToastProvider.jsx';
import { useConfirm } from '../../../components/common/ConfirmProvider.jsx';
import { ManagerModal } from '../ManagerModal.jsx';
import { DataToolsModal } from '../../backup/DataToolsModal.jsx';
import { collectOrphans } from '../../../services/media.js';
import { formatBytes, formatCount } from '../../../lib/format.js';
import { createSampleCollections, hasSampleContent, withoutSampleItems } from '../../../model/sample.js';

export function DataPanel() {
  const { adapter, isCloud, storageLabel, content } = useArchive();
  const editor = useEditor();
  const { draft } = editor;
  const toast = useToast();
  const confirm = useConfirm();
  const [manager, setManager] = useState(null);
  const [tools, setTools] = useState(false);
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    adapter.mediaStats?.().then(setStats).catch(() => {});
  }, [adapter, draft.albums.length, draft.memories.length]);

  const hasSample = hasSampleContent(draft);

  const cleanOrphans = async () => {
    const orphans = await collectOrphans(draft);
    if (!orphans.length) {
      toast.info('No unused files found — everything is referenced.');
      return;
    }
    const ok = await confirm({
      title: `Delete ${formatCount(orphans.length, 'unused file')}?`,
      message: `This frees ${formatBytes(orphans.reduce((sum, item) => sum + (item.size || 0), 0))}. Files still used by any section are never touched.`,
      confirmLabel: 'Delete unused files',
    });
    if (!ok) return;
    setBusy('clean');
    for (const item of orphans) {
      await adapter.deleteMedia(item.id).catch(() => {});
    }
    setBusy(null);
    toast.success('Unused files removed.');
  };

  return (
    <div className="panel-stack">
      <section className="panel-block">
        <h3 className="panel-title">Content</h3>
        <div className="manager-launch">
          {[
            { kind: 'albums', label: 'Albums & photographs', meta: formatCount(draft.albums.length, 'album') },
            { kind: 'memories', label: 'Memories', meta: formatCount(draft.memories.length, 'memory', 'memories') },
            { kind: 'thoughts', label: 'Thoughts', meta: formatCount(draft.thoughts.length, 'entry', 'entries') },
            { kind: 'goals', label: 'Someday goals', meta: formatCount(draft.goals.length, 'goal') },
            { kind: 'chapters', label: 'Journey chapters', meta: formatCount(draft.chapters.length, 'chapter') },
          ].map((item) => (
            <button key={item.kind} type="button" className="manager-launch-row" onClick={() => setManager(item.kind)}>
              <span>{item.label}</span>
              <span className="muted tiny">{item.meta} →</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel-block">
        <h3 className="panel-title">Backup & recovery</h3>
        <p className="muted tiny">
          Export a full copy (entries + photographs), import an old JSON backup, or recover data from the previous version of THE UNWRITTEN.
        </p>
        <Button variant="outline" onClick={() => setTools(true)}>Open backup tools</Button>
      </section>

      <section className="panel-block">
        <h3 className="panel-title">Storage</h3>
        <div className="storage-facts mono tiny">
          <span>Mode</span>
          <span>{storageLabel}</span>
          <span>Files</span>
          <span>{stats ? `${formatCount(stats.count, 'file')} · ${formatBytes(stats.bytes)}` : '—'}</span>
          <span>Saved</span>
          <span>{content?.meta?.updatedAt ? new Date(content.meta.updatedAt).toLocaleDateString() : 'not yet'}</span>
        </div>
        <Button variant="ghost" size="sm" onClick={cleanOrphans} disabled={busy === 'clean'}>
          Remove unused files
        </Button>
        {!isCloud ? <p className="muted tiny">Local mode — export regularly. Storage is limited by this browser's IndexedDB quota (often several GB, but browser-dependent).</p> : null}
      </section>

      <section className="panel-block">
        <h3 className="panel-title">Sample content</h3>
        <p className="muted tiny">
          A small set of example albums, memories and writing to see the design at work. It is added alongside your own content and can be removed in one
          click — it never touches anything you created.
        </p>
        <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
          {!hasSample ? (
            <Button
              variant="outline"
              onClick={async () => {
                setBusy('sample');
                try {
                  const sample = await createSampleCollections(adapter, (label) => toast.info(label, { timeout: 1600 }));
                  editor.update((c) => ({
                    ...c,
                    albums: [...c.albums, ...sample.albums],
                    memories: [...c.memories, ...sample.memories],
                    thoughts: [...c.thoughts, ...sample.thoughts],
                    goals: [...c.goals, ...sample.goals],
                    chapters: [...c.chapters, ...sample.chapters],
                    sections: c.sections.map((section) =>
                      section.type === 'hero' && !section.content.imageId
                        ? { ...section, content: { ...section.content, imageId: sample.heroImageId } }
                        : section,
                    ),
                  }));
                  toast.success('Sample content added. Remove it any time.');
                } catch (error) {
                  toast.error(error.message || 'Could not load sample content.');
                } finally {
                  setBusy(null);
                }
              }}
              disabled={busy === 'sample'}
            >
              {busy === 'sample' ? 'Loading…' : 'Add sample content'}
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={async () => {
                const ok = await confirm({ title: 'Remove sample content?', message: 'Only the sample albums, memories and entries are removed. Your own content stays.', confirmLabel: 'Remove samples' });
                if (!ok) return;
                editor.update((c) => withoutSampleItems(c));
                toast.success('Sample content removed.');
              }}
            >
              Remove sample content
            </Button>
          )}
        </div>
      </section>

      {manager ? <ManagerModal kind={manager} onClose={() => setManager(null)} /> : null}
      <DataToolsModal open={tools} onClose={() => setTools(false)} />
    </div>
  );
}

export default DataPanel;
