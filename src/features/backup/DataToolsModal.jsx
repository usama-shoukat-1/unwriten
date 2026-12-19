import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, ProgressBar, Spinner, TextArea } from '../../components/common/controls.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import {
  backupFileName,
  backupToBlob,
  buildBackup,
  downloadBlob,
  interpretBackup,
  mergeContent,
  parseBackupFile,
  restoreMedia,
} from '../../services/backup.js';
import { buildMigrationPlan, detectLegacySources, writeLegacySnapshot } from '../../services/migration.js';
import { formatBytes, formatCount } from '../../lib/format.js';
import { normalizeContent } from '../../model/schema.js';

export function DataToolsModal({ open, onClose }) {
  const { content, adapter, isCloud, storageLabel, replaceContent, reload } = useArchive();
  const editor = useEditor();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef(null);

  const [busy, setBusy] = useState(null);
  const [progress, setProgress] = useState({ value: 0, label: '' });
  const [stats, setStats] = useState(null);
  const [scan, setScan] = useState(null);
  const [plan, setPlan] = useState(null);
  const [pending, setPending] = useState(null);
  const [mode, setMode] = useState('merge');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    adapter
      .mediaStats?.()
      .then(setStats)
      .catch(() => setStats(null));
    setScan(null);
    setPlan(null);
    setPending(null);
    setError(null);
  }, [open, adapter]);

  const applyContent = async (next, { persistAlways = false } = {}) => {
    const normalized = normalizeContent(next);
    if (editor.editing) {
      editor.update(() => normalized);
      if (persistAlways) await editor.save();
    } else {
      await replaceContent(normalized, { persist: true });
    }
  };

  const exportArchive = async (includeMedia) => {
    setBusy(includeMedia ? 'export-full' : 'export-text');
    setProgress({ value: 0, label: 'Preparing backup…' });
    try {
      const payload = await buildBackup(content, {
        includeMedia,
        onProgress: (value, label) => setProgress({ value, label }),
      });
      downloadBlob(backupToBlob(payload), backupFileName());
      toast.success(includeMedia ? 'Full archive exported.' : 'Entries exported.');
    } catch (error) {
      toast.error(error.message || 'Export failed.');
    } finally {
      setBusy(null);
      setProgress({ value: 0, label: '' });
    }
  };

  const readBackup = async (file) => {
    setError(null);
    setPending(null);
    try {
      const json = await parseBackupFile(file);
      const interpreted = await interpretBackup(json);
      setPending(interpreted);
    } catch (err) {
      setError(err.message || 'Could not read that file.');
    }
  };

  const applyImport = async () => {
    if (!pending) return;
    if (mode === 'replace') {
      const ok = await confirm({
        title: 'Replace the whole archive?',
        message: 'Everything currently on this site will be replaced by the imported file. Export a backup first if you are unsure.',
        confirmLabel: 'Replace everything',
      });
      if (!ok) return;
    }
    setBusy('import');
    try {
      let failures = [];
      if (pending.mediaFiles?.length) {
        failures = await restoreMedia(pending.mediaFiles, adapter, (value, label) => setProgress({ value, label }));
      }
      const base = content || normalizeContent({});
      const next = mode === 'replace' ? pending.content : mergeContent(base, pending.content);
      await applyContent(next);
      toast.success(`Imported ${formatCount(pending.report.albums || 0, 'album')}, ${formatCount(pending.report.photos || pending.report.media || 0, 'photograph')} and ${formatCount(pending.report.goals || 0, 'task')}.`);
      if (failures.length) {
        toast.error(`${formatCount(failures.length, 'file')} could not be restored. The entries are safe; re-add those photographs in Edit Mode.`);
      }
      setPending(null);
      if (!editor.editing) await reload();
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally {
      setBusy(null);
      setProgress({ value: 0, label: '' });
    }
  };

  const scanLegacy = async () => {
    setBusy('scan');
    setError(null);
    try {
      const found = await detectLegacySources();
      setScan(found);
      if (found.hasAnything) setPlan(buildMigrationPlan(found));
    } catch (err) {
      setError(err.message || 'Scan failed.');
    } finally {
      setBusy(null);
    }
  };

  const applyMigration = async () => {
    if (!plan) return;
    const ok = await confirm({
      title: 'Recover the old archive?',
      message: 'Entries and photographs found in the previous version will be added alongside your current content. Nothing is deleted.',
      confirmLabel: 'Recover data',
    });
    if (!ok) return;
    setBusy('migrate');
    try {
      if (scan) writeLegacySnapshot(scan);
      let failures = [];
      if (plan.mediaFiles?.length) {
        failures = await restoreMedia(plan.mediaFiles, adapter, (value, label) => setProgress({ value, label }));
      }
      await applyContent(mergeContent(content || normalizeContent({}), plan.content));
      toast.success('Old archive recovered. Check the Gallery and Memories sections.');
      if (failures.length) toast.error(`${formatCount(failures.length, 'photograph')} could not be copied out of the old database.`);
      setPlan(null);
      setScan(null);
      if (!editor.editing) await reload();
    } catch (err) {
      setError(err.message || 'Recovery failed.');
    } finally {
      setBusy(null);
      setProgress({ value: 0, label: '' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="large"
      eyebrow="Archive data"
      title="Backup, import and recovery"
      description="Your archive never leaves your control. Export a full copy before large changes; old versions of THE UNWRITTEN can be recovered here."
    >
      <div className="datatools">
        <section className="datatools-block">
          <div className="datatools-head">
            <h3>Export</h3>
            <span className="muted small">{isCloud ? storageLabel : storageLabel}</span>
          </div>
          <p className="muted small">
            A full export contains every entry <em>and</em> every photograph, so it can be restored on another computer.
            {stats ? ` ${formatCount(stats.count, 'file')} · ${formatBytes(stats.bytes)} currently stored.` : ''}
          </p>
          <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => exportArchive(true)} disabled={Boolean(busy)}>
              {busy === 'export-full' ? <Spinner /> : null} Full archive (.json)
            </Button>
            <Button variant="outline" onClick={() => exportArchive(false)} disabled={Boolean(busy)}>
              {busy === 'export-text' ? <Spinner /> : null} Entries only
            </Button>
          </div>
          {busy === 'export-full' ? <ProgressBar value={progress.value} label={progress.label} /> : null}
        </section>

        <section className="datatools-block">
          <div className="datatools-head">
            <h3>Import a backup</h3>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) readBackup(file);
              event.target.value = '';
            }}
          />
          <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              Choose a JSON backup
            </Button>
            <div className="segmented segmented-sm">
              <button type="button" className={`segment ${mode === 'merge' ? 'is-active' : ''}`} onClick={() => setMode('merge')}>
                Add to archive
              </button>
              <button type="button" className={`segment ${mode === 'replace' ? 'is-active' : ''}`} onClick={() => setMode('replace')}>
                Replace archive
              </button>
            </div>
          </div>

          {pending ? (
            <div className="import-preview">
              <p className="small">
                <strong>{pending.type === 'legacy' ? 'Old backup detected' : 'THE UNWRITTEN backup'}</strong> —{' '}
                {formatCount(pending.report.albums || pending.report.memories || 0, 'album')},{' '}
                {formatCount(pending.report.thoughts || 0, 'thought')}, {formatCount(pending.report.goals || 0, 'task')},{' '}
                {formatCount(pending.report.photos ?? pending.report.media ?? 0, 'photograph')}.
              </p>
              <div className="row gap-8">
                <Button variant="primary" onClick={applyImport} disabled={Boolean(busy)}>
                  {busy === 'import' ? <Spinner /> : null} {mode === 'replace' ? 'Replace archive' : 'Add to archive'}
                </Button>
                <Button variant="ghost" onClick={() => setPending(null)}>
                  Cancel
                </Button>
              </div>
              {busy === 'import' ? <ProgressBar value={progress.value} label={progress.label} /> : null}
            </div>
          ) : null}
        </section>

        <section className="datatools-block">
          <div className="datatools-head">
            <h3>Recover the previous version</h3>
          </div>
          <p className="muted small">
            Scans this browser for the old LocalStorage entries and IndexedDB photographs, converts moments into memories (keeping every photograph),
            and adds them without touching your current archive. A snapshot of what was found is saved first.
          </p>
          <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
            <Button variant="outline" onClick={scanLegacy} disabled={Boolean(busy)}>
              {busy === 'scan' ? <Spinner /> : null} Scan for old data
            </Button>
            {plan ? (
              <Button variant="primary" onClick={applyMigration} disabled={Boolean(busy)}>
                {busy === 'migrate' ? <Spinner /> : null} Recover {plan.report.moments} moments · {plan.report.photos} photographs
              </Button>
            ) : null}
          </div>

          {scan && !scan.hasAnything ? (
            <p className="muted small">Nothing from an older version was found in this browser. Nothing has been changed.</p>
          ) : null}

          {plan ? (
            <div className="import-preview">
              <p className="small">
                Found: {plan.report.moments} moments, {plan.report.thoughts} thoughts, {plan.report.goals} goals, {plan.report.photos} photographs
                {scan?.keys?.length ? ` in ${scan.keys.length} storage keys` : ''}
                {scan?.databases?.length ? ` and ${scan.databases.length} IndexedDB database(s)` : ''}.
              </p>
              {plan.report.albums ? <p className="muted small">Unattached photographs will be kept in a “Recovered photographs” album.</p> : null}
            </div>
          ) : null}
          {busy === 'migrate' ? <ProgressBar value={progress.value} label={progress.label} /> : null}
        </section>

        <section className="datatools-block">
          <div className="datatools-head">
            <h3>Storage</h3>
          </div>
          <div className="storage-facts mono small">
            <span>Mode</span>
            <span>{isCloud ? 'Supabase (cloud, multi-device)' : 'Local browser archive'}</span>
            <span>Text content</span>
            <span>{isCloud ? 'Supabase table unwritten_content' : 'IndexedDB + localStorage mirror'}</span>
            <span>Photographs</span>
            <span>{isCloud ? 'Supabase Storage bucket' : 'IndexedDB, compressed to WebP'}</span>
            <span>Saved</span>
            <span>{content?.meta?.updatedAt ? new Date(content.meta.updatedAt).toLocaleString() : 'not yet'}</span>
          </div>
          {!isCloud ? (
            <p className="muted small">
              Local mode keeps everything on this computer. Clearing browser data would remove it — export a full archive regularly, or configure
              Supabase to sync across devices.
            </p>
          ) : null}
        </section>

        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  );
}

export default DataToolsModal;
