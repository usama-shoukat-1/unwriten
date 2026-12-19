import { useRef, useState } from 'react';
import { Img } from '../../components/common/Img.jsx';
import { Button, IconButton, ProgressBar } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useMediaUpload } from './useMediaUpload.js';
import { createPhoto } from '../../model/schema.js';
import { useSortable } from '../../lib/hooks.js';
import { formatCount } from '../../lib/format.js';

/**
 * Photograph manager for albums and memories: upload (click or drag),
 * reorder by dragging, captions/date/location, cover selection, bulk delete.
 */
export function PhotoManager({ photos = [], onChange, coverPhotoId, onCoverChange, emptyHint, showCover = true }) {
  const { pickMedia } = useEditor();
  const confirm = useConfirm();
  const inputRef = useRef(null);
  const [selected, setSelected] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [dragging, setDragging] = useState(false);
  const { items, busy, upload } = useMediaUpload();

  const sortable = useSortable({ items: photos, onReorder: (next) => onChange(next) });

  const appendFiles = (fileList) => {
    upload(fileList).then(({ records }) => {
      if (!records?.length) return;
      onChange([
        ...photos,
        ...records.map((record) =>
          createPhoto({ mediaId: record.id, width: record.width || null, height: record.height || null, alt: record.name ? String(record.name).replace(/\.[^.]+$/, '') : '' }),
        ),
      ]);
    });
  };

  const addFromLibrary = async () => {
    const picked = await pickMedia({ multiple: true, title: 'Add photographs' });
    if (!picked?.length) return;
    onChange([
      ...photos,
      ...picked.map((item) => createPhoto({ mediaId: item.id, width: item.width || null, height: item.height || null })),
    ]);
  };

  const patchPhoto = (id, patch) => onChange(photos.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)));

  const movePhoto = (id, direction) => {
    const index = photos.findIndex((photo) => photo.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const removeSelected = async () => {
    if (!selected.length) return;
    const ok = await confirm({
      title: `Remove ${formatCount(selected.length, 'photograph')}?`,
      message: 'They are removed from this collection. The original files stay in the media library and can be added again.',
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    onChange(photos.filter((photo) => !selected.includes(photo.id)));
    setSelected([]);
  };

  const activeUploads = items.filter((item) => item.status === 'uploading' || item.status === 'queued');

  return (
    <div className="photo-manager">
      <div
        className={`photo-drop ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer?.files?.length) appendFiles(event.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files?.length) appendFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <div>
          <strong className="small">Drag photographs here</strong>
          <p className="muted tiny">or use the buttons — files are compressed automatically</p>
        </div>
        <div className="row gap-8">
          <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
            Upload
          </Button>
          <Button size="sm" variant="ghost" onClick={addFromLibrary}>
            From library
          </Button>
        </div>
      </div>

      {activeUploads.length ? (
        <div className="upload-queue compact">
          {items.slice(-4).map((item) => (
            <div key={item.key} className="upload-row">
              <span className="upload-name">{item.name}</span>
              <span className="upload-progress"><ProgressBar value={item.progress} /></span>
            </div>
          ))}
        </div>
      ) : null}

      {selected.length ? (
        <div className="bulk-bar">
          <span className="small">{selected.length} selected</span>
          <div className="row gap-8">
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
            <Button size="sm" variant="danger" onClick={removeSelected}>Remove selected</Button>
          </div>
        </div>
      ) : null}

      {photos.length === 0 ? (
        <p className="muted small" style={{ padding: '18px 0' }}>{emptyHint || 'No photographs yet.'}</p>
      ) : (
        <ul className="photo-manager-grid">
          {photos.map((photo) => {
            const isSelected = selected.includes(photo.id);
            const isCover = coverPhotoId === photo.id;
            return (
              <li key={photo.id} className={`pm-tile ${isSelected ? 'is-selected' : ''}`} {...sortable.rowProps(photo.id)}>
                <div className="pm-thumb">
                  <Img mediaId={photo.mediaId} url={photo.url} alt={photo.caption || ''} ratio="1 / 1" />
                  <button
                    type="button"
                    className="pm-select"
                    aria-label={isSelected ? 'Deselect photograph' : 'Select photograph'}
                    aria-pressed={isSelected}
                    onClick={() => setSelected((list) => (isSelected ? list.filter((id) => id !== photo.id) : [...list, photo.id]))}
                  >
                    {isSelected ? '✓' : ''}
                  </button>
                  <span className="pm-drag" {...sortable.handleProps(photo.id)} title="Drag to reorder">⠿</span>
                  {isCover ? <span className="pm-cover-badge">Cover</span> : null}
                </div>
                <div className="pm-actions">
                  <IconButton label="Edit caption" onClick={() => setExpanded(expanded === photo.id ? null : photo.id)}>
                    ✎
                  </IconButton>
                  <IconButton
                    label="Replace photograph"
                    onClick={async () => {
                      const picked = await pickMedia({ multiple: false, title: 'Replace photograph' });
                      if (picked?.[0]) patchPhoto(photo.id, { mediaId: picked[0].id });
                    }}
                  >
                    ⇄
                  </IconButton>
                  {showCover ? (
                    <IconButton label="Set as cover" onClick={() => onCoverChange?.(photo.id)}>
                      {isCover ? '★' : '☆'}
                    </IconButton>
                  ) : null}
                  <IconButton
                    label="Remove photograph"
                    onClick={() => {
                      onChange(photos.filter((item) => item.id !== photo.id));
                      setSelected((list) => list.filter((id) => id !== photo.id));
                    }}
                  >
                    ×
                  </IconButton>
                </div>
                {expanded === photo.id ? (
                  <div className="pm-caption">
                    <div className="row gap-8">
                      <Button size="sm" variant="ghost" onClick={() => movePhoto(photo.id, -1)}>← Earlier</Button>
                      <Button size="sm" variant="ghost" onClick={() => movePhoto(photo.id, 1)}>Later →</Button>
                    </div>
                    <input
                      className="input"
                      placeholder="Caption"
                      value={photo.caption || ''}
                      onChange={(event) => patchPhoto(photo.id, { caption: event.target.value })}
                    />
                    <input
                      className="input"
                      type="date"
                      value={(photo.date || '').slice(0, 10)}
                      onChange={(event) => patchPhoto(photo.id, { date: event.target.value })}
                    />
                    <input
                      className="input"
                      placeholder="Location"
                      value={photo.location || ''}
                      onChange={(event) => patchPhoto(photo.id, { location: event.target.value })}
                    />
                    <input
                      className="input"
                      placeholder="Alt text (accessibility)"
                      value={photo.alt || ''}
                      onChange={(event) => patchPhoto(photo.id, { alt: event.target.value })}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default PhotoManager;
