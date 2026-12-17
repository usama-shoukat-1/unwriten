import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, EmptyState, ProgressBar, Spinner } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useMediaUpload } from './useMediaUpload.js';
import { formatBytes } from '../../lib/format.js';
import { hasLocalImageServer } from '../../services/localImages.js';

const PAGE = 48;

export function MediaPickerModal() {
  const { mediaRequest, resolveMediaRequest } = useEditor();
  const { adapter } = useArchive();
  const options = mediaRequest?.options || {};
  const open = Boolean(mediaRequest);

  const [library, setLibrary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [diskStore, setDiskStore] = useState(undefined); // undefined = still probing
  const inputRef = useRef(null);
  const { items, busy, upload } = useMediaUpload();

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adapter.listMedia?.();
      setLibrary(list || []);
    } catch (err) {
      setError(err.message || 'Could not read the media library.');
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    if (!open) return;
    setSelected(options.initialSelection || []);
    setQuery('');
    setKindFilter('all');
    setVisibleCount(PAGE);
    setError(null);
    loadLibrary();
    // Tells the owner where the bytes will actually go, before uploading.
    hasLocalImageServer().then((info) => setDiskStore(info ? info.dir || 'public/images' : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const accepted = options.kind === 'video' ? 'video/*' : options.kind === 'any' ? 'image/*,video/*' : 'image/*';
  const multiple = options.multiple !== false;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return library.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return String(item.name || '').toLowerCase().includes(q);
    });
  }, [library, query, kindFilter]);

  const toggle = (item) => {
    if (!multiple) {
      resolveMediaRequest([{ id: item.id, record: item }]);
      return;
    }
    setSelected((list) => (list.includes(item.id) ? list.filter((id) => id !== item.id) : [...list, item.id]));
  };

  const handleFiles = async (fileList) => {
    setError(null);
    const result = await upload(fileList);
    const records = result?.records || [];
    await loadLibrary();
    if (!records.length) return;
    const ids = records.map((record) => record.id);
    if (!multiple) resolveMediaRequest([{ id: ids[0], record: records[0] }]);
    else setSelected((list) => [...new Set([...list, ...ids])]);
  };

  const confirmSelection = () => {
    const chosen = selected.map((id) => ({ id, record: library.find((item) => item.id === id) || null }));
    resolveMediaRequest(chosen);
  };

  const activeUploads = items.filter((item) => item.status === 'uploading' || item.status === 'queued');

  return (
    <Modal
      open={open}
      onClose={() => resolveMediaRequest(null)}
      eyebrow="Media library"
      title={options.title || (multiple ? 'Choose photographs' : 'Choose a photograph')}
      description={options.description}
      size="large"
      className="media-picker"
      footer={
        <div className="media-picker-foot">
          <span className="muted small">
            {multiple ? `${selected.length} selected` : 'Tap a photograph to use it'}
            {library.length ? ` · ${library.length} in library` : ''}
            {diskStore === undefined ? '' : diskStore ? ` · written to ${diskStore}/` : ' · kept in this browser'}
          </span>
          <div className="row gap-8">
            <Button variant="ghost" onClick={() => resolveMediaRequest(null)}>
              Cancel
            </Button>
            {multiple ? (
              <Button variant="primary" onClick={confirmSelection} disabled={!selected.length}>
                Use {selected.length || ''} {selected.length === 1 ? 'photograph' : 'photographs'}
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div
        className={`upload-zone ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer?.files?.length) handleFiles(event.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accepted}
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files?.length) handleFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <div className="upload-zone-copy">
          <strong>Drop photographs here</strong>
          <span className="muted small">JPG, PNG, WEBP or video · up to 40 MB each · compressed automatically</span>
        </div>
        <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? <Spinner label="Uploading" /> : null} Choose files
        </Button>
      </div>

      {activeUploads.length || items.some((item) => item.status === 'error') ? (
        <div className="upload-queue">
          {items.slice(-6).map((item) => (
            <div key={item.key} className={`upload-row upload-${item.status}`}>
              <span className="upload-name">{item.name}</span>
              <span className="upload-size muted small">{formatBytes(item.size)}</span>
              {item.status === 'error' ? (
                <span className="upload-error">{item.error}</span>
              ) : (
                <span className="upload-progress">
                  <ProgressBar value={item.progress} />
                </span>
              )}
            </div>
          ))}
        </div>
      ) : null}

      <div className="media-picker-toolbar">
        <input
          className="input"
          placeholder="Search by file name"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="segmented segmented-sm">
          {[
            { value: 'all', label: 'All' },
            { value: 'image', label: 'Photos' },
            { value: 'video', label: 'Video' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`segment ${kindFilter === tab.value ? 'is-active' : ''}`}
              onClick={() => setKindFilter(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      {loading ? (
        <div className="media-loading">
          <Spinner label="Loading library" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No photographs yet"
          message="Upload your first photographs — they are compressed and stored in your archive automatically."
        />
      ) : (
        <>
          <div className="media-grid">
            {filtered.slice(0, visibleCount).map((item) => {
              const isSelected = selected.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`media-tile ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => toggle(item)}
                  aria-pressed={isSelected}
                >
                  <Img mediaId={item.id} alt={item.name} ratio="1/1" priority />
                  {item.kind === 'video' ? <span className="media-badge">Video</span> : null}
                  {isSelected ? <span className="media-check" aria-hidden="true">✓</span> : null}
                </button>
              );
            })}
          </div>
          {visibleCount < filtered.length ? (
            <div className="row-center">
              <Button variant="ghost" onClick={() => setVisibleCount((count) => count + PAGE)}>
                Load more ({filtered.length - visibleCount} remaining)
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Modal>
  );
}
