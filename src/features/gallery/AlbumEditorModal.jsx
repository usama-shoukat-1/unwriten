import { useMemo } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, Select, Slider, TagInput, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { PhotoManager } from '../media/PhotoManager.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { createAlbum, createPhoto } from '../../model/schema.js';
import { albumCoverPhoto } from '../../model/selectors.js';

export function AlbumEditorModal({ albumId, onClose }) {
  const { draft, viewContent, upsertItem, updateCollection, removeItem, pickMedia } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const album = content.albums.find((item) => item.id === albumId);

  const patch = (changes) =>
    updateCollection('albums', (list) => list.map((item) => (item.id === albumId ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item)));

  if (!album) return null;
  const cover = albumCoverPhoto(album);

  const duplicate = () => {
    const copy = createAlbum({ ...album, id: undefined, title: `${album.title} (copy)` });
    copy.photos = album.photos.map((photo) => ({ ...photo }));
    copy.coverPhotoId = album.photos.find((photo) => photo.id === album.coverPhotoId)?.id || copy.photos[0]?.id || null;
    upsertItem('albums', copy);
    onClose?.();
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${album.title}”?`,
      message: `${album.photos.length} photographs will be removed from this album. Photograph files stay in the media library.`,
      confirmLabel: 'Delete album',
    });
    if (!ok) return;
    removeItem('albums', album.id);
    onClose?.();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="large"
      eyebrow="Album"
      title={album.title || 'Untitled album'}
      description="Albums can hold as many photographs as you need. Drag to reorder, click ✎ to add captions."
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button variant="danger" size="sm" onClick={remove}>Delete album</Button>
          <div className="row gap-8">
            <Button variant="ghost" onClick={duplicate}>Duplicate</Button>
            <Button variant="primary" onClick={onClose}>Done</Button>
          </div>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput label="Title" value={album.title} onChange={(value) => patch({ title: value })} placeholder="Album title" />
        <TextInput label="Subtitle" value={album.subtitle} onChange={(value) => patch({ subtitle: value })} placeholder="A short line under the title" />
        <TextArea label="Description" value={album.description} onChange={(value) => patch({ description: value })} rows={3} placeholder="What is this collection about?" />
        <div className="form-grid-2">
          <TagInput label="Categories" tags={album.categories || []} onChange={(categories) => patch({ categories })} />
          <TagInput label="Tags" tags={album.tags || []} onChange={(tags) => patch({ tags })} />
        </div>
        <div className="form-grid-2">
          <Select
            label="Layout"
            value={album.layout || ''}
            onChange={(value) => patch({ layout: value || null })}
            options={[
              { value: '', label: 'Use the gallery section layout' },
              { value: 'editorial', label: 'Editorial grid' },
              { value: 'masonry', label: 'Masonry' },
              { value: 'grid', label: 'Classic grid' },
              { value: 'collage', label: 'Asymmetric collage' },
              { value: 'fullwidth', label: 'Full-width photography' },
            ]}
          />
          <Slider label="Columns" value={album.columns || 3} min={1} max={6} onChange={(columns) => patch({ columns })} />
        </div>
        <Toggle label="Visible on the website" hint="Hidden albums stay in your archive but are not shown publicly." checked={album.visible !== false} onChange={(visible) => patch({ visible })} />
      </div>

      <div className="editor-divider" />

      <div className="row-between" style={{ marginBottom: 12 }}>
        <h3 className="editor-subtitle">Photographs ({album.photos.length})</h3>
        {cover ? <span className="muted tiny">Cover: {cover.caption || 'first photograph'}</span> : null}
      </div>

      <PhotoManager
        photos={album.photos}
        onChange={(photos) => patch({ photos, coverPhotoId: photos.some((photo) => photo.id === album.coverPhotoId) ? album.coverPhotoId : photos[0]?.id || null })}
        coverPhotoId={album.coverPhotoId}
        onCoverChange={(id) => patch({ coverPhotoId: id })}
        emptyHint="Drag photographs into the box above, or add them from the library."
      />

      <div className="editor-divider" />
      <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const picked = await pickMedia({ multiple: false, title: 'Set album cover' });
            if (!picked?.length) return;
            const existing = album.photos.find((photo) => photo.mediaId === picked[0].id);
            if (existing) {
              patch({ coverPhotoId: existing.id });
            } else {
              const photo = createPhoto({ mediaId: picked[0].id });
              patch({ photos: [...album.photos, photo], coverPhotoId: photo.id });
            }
          }}
        >
          Choose a cover from the library
        </Button>
        <span className="muted tiny">Cover photographs look best in portrait (4:5) orientation.</span>
      </div>
    </Modal>
  );
}

export default AlbumEditorModal;
