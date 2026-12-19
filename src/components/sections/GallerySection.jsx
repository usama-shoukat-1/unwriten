import { useMemo, useRef, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Button, IconButton } from '../common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { useMediaUpload } from '../../features/media/useMediaUpload.js';
import { createPhoto } from '../../model/schema.js';
import { galleryPhotos, galleryPhotoRatio, toLightboxItem } from '../../model/selectors.js';
import { formatCount, formatDate } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';
import { Lightbox } from '../media/Lightbox.jsx';
import { GalleryPhotoModal } from '../gallery/GalleryPhotoModal.jsx';

/**
 * GALLERY — the photography collection.
 *
 * Every photograph lives here on its own: no albums, no categories, no chips.
 * A responsive masonry wall preserves each photograph's own proportions, and
 * the lightbox opens the full sequence. In Edit Mode photographs can be
 * uploaded, captioned, reordered and deleted in place.
 */
export function GallerySection({ section, content, hideHeader = false }) {
  const { editing, update, openManager } = useEditor();
  const toast = useToast();
  const confirm = useConfirm();
  const photos = useMemo(() => galleryPhotos(content), [content]);
  const [lightbox, setLightbox] = useState(null);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);
  const { items: uploads, busy, upload } = useMediaUpload();

  const setPhotos = (updater) =>
    update((c) => ({ ...c, gallery: { ...(c.gallery || {}), photos: typeof updater === 'function' ? updater(c.gallery?.photos || []) : updater } }));

  const sortable = useSortable({ items: photos, onReorder: (next) => setPhotos(next) });

  const addRecords = (records) => {
    if (!records?.length) return;
    const created = records.map((record) =>
      createPhoto({
        mediaId: record.id,
        width: record.width || null,
        height: record.height || null,
        alt: record.name ? String(record.name).replace(/\.[^.]+$/, '') : '',
      }),
    );
    setPhotos((list) => [...list, ...created]);
    toast.success(`${formatCount(created.length, 'photograph')} added to the gallery.`);
  };

  const appendFiles = (fileList) => {
    const files = [...(fileList || [])];
    if (!files.length) return;
    upload(files).then(({ records }) => addRecords(records));
  };

  const remove = async (photo) => {
    const ok = await confirm({
      title: 'Remove this photograph?',
      message: 'It is removed from the gallery. The image file stays in your media library, and you can put it back with Undo before saving.',
      confirmLabel: 'Remove photograph',
    });
    if (!ok) return;
    const index = photos.findIndex((item) => item.id === photo.id);
    setPhotos((list) => list.filter((item) => item.id !== photo.id));
    toast.info('Photograph removed from the gallery.', {
      action: {
        label: 'Undo',
        onClick: () =>
          setPhotos((list) => {
            const next = [...list];
            next.splice(Math.min(index < 0 ? next.length : index, next.length), 0, photo);
            return next;
          }),
      },
    });
  };

  const columns = Math.max(1, Math.min(5, Number(section.content?.columns) || 3));
  const showCaptions = section.content?.showCaptions !== false;
  const activeUploads = uploads.filter((item) => item.status === 'uploading' || item.status === 'queued');
  const editingPhotoItem = editingPhoto ? photos.find((photo) => photo.id === editingPhoto) : null;

  return (
    <>
      <MaybeHeader
        show={hideHeader}
        section={section}
        aside={
          <div className="row gap-12 gallery-head-aside">
            <span className="count-pill">{formatCount(photos.length, 'photograph')}</span>
            {editing ? (
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
                {busy ? 'Uploading…' : '+ Add photographs'}
              </Button>
            ) : null}
          </div>
        }
      />

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(event) => {
          if (event.target.files?.length) appendFiles(event.target.files);
          event.target.value = '';
        }}
      />

      {photos.length === 0 ? (
        <SectionEmpty
          eyebrow="Gallery"
          title="An empty wall, waiting."
          message="Every photograph you upload appears here on its own, whatever its shape and whatever the order. Albums — a place, a day, a memory — live in Memories."
          action={
            editing ? (
              <div className="row gap-8" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button variant="primary" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
                  Upload photographs
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openManager('gallery')}>
                  Manage the gallery
                </Button>
              </div>
            ) : null
          }
          hint={editing ? 'Portrait, landscape, square — each keeps its own proportions.' : null}
        />
      ) : (
        <div
          className={`photo-wall ${dragging ? 'is-dragging' : ''} ${editing ? 'is-editable' : ''}`}
          style={{ '--wall-cols': columns }}
          onDragOver={(event) => {
            if (event.dataTransfer?.types?.includes('Files')) {
              event.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            if (!event.dataTransfer?.files?.length) return;
            event.preventDefault();
            setDragging(false);
            appendFiles(event.dataTransfer.files);
          }}
        >
          {photos.map((photo, index) => {
            const ratio = galleryPhotoRatio(photo);
            const meta = [photo.date ? formatDate(photo.date) : '', photo.location].filter(Boolean).join(' · ');
            return (
              <figure
                key={photo.id}
                className={`wall-item ${sortable.dragId === photo.id ? 'is-dragging' : ''} ${sortable.overId === photo.id ? 'is-over' : ''}`}
                style={{ '--reveal-delay': `${Math.min(index, 10) * 40}ms` }}
                {...(editing ? sortable.rowProps(photo.id) : {})}
              >
                <button
                  type="button"
                  className="wall-frame"
                  onClick={() => setLightbox(index)}
                  aria-label={photo.caption ? `Open photograph: ${photo.caption}` : `Open photograph ${index + 1}`}
                >
                  <Img
                    mediaId={photo.mediaId}
                    url={photo.url}
                    alt={photo.alt || photo.caption || ''}
                    ratio={ratio || undefined}
                    sizes="(max-width: 640px) 92vw, (max-width: 1100px) 45vw, 30vw"
                  />
                </button>

                {showCaptions && (photo.caption || meta) ? (
                  <figcaption className="wall-caption">
                    {photo.caption ? <span className="wall-caption-text">{photo.caption}</span> : null}
                    {meta ? <span className="wall-caption-meta">{meta}</span> : null}
                  </figcaption>
                ) : null}

                {editing ? (
                  <div className="wall-tools">
                    <span className="wall-grip" {...sortable.handleProps(photo.id)} title="Drag to reorder" role="button" tabIndex={0} aria-label="Drag to reorder">
                      ⠿
                    </span>
                    <span className="wall-tools-right">
                      <IconButton label="Edit this photograph" onClick={() => setEditingPhoto(photo.id)}>✎</IconButton>
                      <IconButton label="Remove this photograph" onClick={() => remove(photo)}>×</IconButton>
                    </span>
                  </div>
                ) : null}
              </figure>
            );
          })}

          {editing ? (
            <button
              type="button"
              className="wall-add"
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              disabled={busy}
            >
              <span className="wall-add-mark" aria-hidden="true">+</span>
              <span className="wall-add-copy">
                <strong>{busy ? 'Uploading…' : 'Add photographs'}</strong>
                <span className="muted tiny">Drop files anywhere on the wall</span>
              </span>
            </button>
          ) : null}
        </div>
      )}

      {activeUploads.length ? (
        <div className="upload-queue compact">
          {activeUploads.slice(-5).map((item) => (
            <div key={item.key} className="upload-row">
              <span className="upload-name">{item.name}</span>
              <span className="muted tiny">{Math.round((item.progress || 0) * 100)}%</span>
            </div>
          ))}
        </div>
      ) : null}

      {photos.length && !editing ? (
        <p className="gallery-footnote muted small">
          {formatCount(photos.length, 'photograph')} — click any photograph to open it full screen. Albums live in Memories.
        </p>
      ) : null}

      {lightbox !== null ? (
        <Lightbox
          items={photos.map((photo) => toLightboxItem(photo))}
          index={lightbox}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
          title="Gallery"
        />
      ) : null}

      {editingPhotoItem ? <GalleryPhotoModal photo={editingPhotoItem} onClose={() => setEditingPhoto(null)} /> : null}
    </>
  );
}

export default GallerySection;
