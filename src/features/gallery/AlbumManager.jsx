import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { createAlbum } from '../../model/schema.js';
import { albumCoverPhoto } from '../../model/selectors.js';
import { AlbumEditorModal } from './AlbumEditorModal.jsx';
import { formatCount } from '../../lib/format.js';

export function AlbumManager() {
  const { draft, viewContent, update, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const albums = content.albums || [];
  const sortable = useSortable({ items: albums, onReorder: (next) => update((c) => ({ ...c, albums: next })) });

  const addAlbum = () => {
    const album = createAlbum({ title: `Album ${albums.length + 1}` });
    upsertItem('albums', album);
    setEditing(album.id);
  };

  const duplicate = (album) => {
    const copy = createAlbum({
      ...album,
      id: undefined,
      title: `${album.title} (copy)`,
      photos: album.photos.map((photo) => ({ ...photo, id: undefined })),
    });
    copy.photos = album.photos.map((photo) => ({ ...photo }));
    copy.coverPhotoId = copy.photos[0]?.id || null;
    upsertItem('albums', copy);
  };

  const remove = async (album) => {
    const ok = await confirm({
      title: `Delete “${album.title}”?`,
      message: `${formatCount(album.photos.length, 'photograph')} will be removed from this album. The image files stay in the media library.`,
      confirmLabel: 'Delete album',
    });
    if (!ok) return;
    removeItem('albums', album.id);
  };

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Albums</h3>
          <p className="muted tiny">{formatCount(albums.length, 'album')} · drag to reorder</p>
        </div>
        <Button size="sm" variant="primary" onClick={addAlbum}>+ New album</Button>
      </div>

      {albums.length === 0 ? (
        <EmptyState
          title="No albums yet"
          message="Create an album, then upload photographs. Albums can hold hundreds of images."
          action={<Button variant="outline" onClick={addAlbum}>Create the first album</Button>}
        />
      ) : (
        <ul className="manager-list">
          {albums.map((album) => {
            const cover = albumCoverPhoto(album);
            return (
              <li key={album.id} className="manager-row" {...sortable.rowProps(album.id)}>
                <span className="manager-drag" {...sortable.handleProps(album.id)} title="Drag to reorder">⠿</span>
                <span className="manager-thumb">
                  {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="1 / 1" thumb /> : <span className="manager-thumb-empty" />}
                </span>
                <span className="manager-info">
                  <span className="manager-title">{album.title}</span>
                  <span className="muted tiny">
                    {formatCount(album.photos.length, 'photograph')}
                    {album.categories?.length ? ` · ${album.categories.join(', ')}` : ''}
                    {album.visible === false ? ' · hidden' : ''}
                  </span>
                </span>
                <span className="manager-actions">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(album.id)}>Edit</Button>
                  <IconButton label="Duplicate album" onClick={() => duplicate(album)}>⧉</IconButton>
                  <IconButton label="Delete album" onClick={() => remove(album)}>×</IconButton>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? <AlbumEditorModal albumId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export default AlbumManager;
