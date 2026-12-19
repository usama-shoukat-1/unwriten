import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { createAlbum } from '../../model/schema.js';
import { albumCoverPhoto, albumExcerpt, sortedAlbums } from '../../model/selectors.js';
import { AlbumEditorModal } from './AlbumEditorModal.jsx';
import { duplicateAlbum } from './albumOps.js';
import { formatDate, formatCount } from '../../lib/format.js';

/**
 * The archive of albums. Rows carry enough of the page to recognise it, and
 * every real operation — open, duplicate, reorder, delete — is one click away.
 */
export function AlbumManager() {
  const { draft, viewContent, update, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const albums = sortedAlbums(content);

  const sortable = useSortable({
    items: albums,
    onReorder: (next) => update((c) => ({ ...c, albums: next })),
  });

  const add = () => {
    const album = createAlbum({ title: 'Untitled album' });
    upsertItem('albums', album);
    setEditing(album.id);
  };

  const duplicate = (album) => {
    const copy = duplicateAlbum(album);
    upsertItem('albums', copy);
    setEditing(copy.id);
  };

  const remove = async (album) => {
    const ok = await confirm({
      title: `Delete “${album.title}”?`,
      message: 'The album and its page are removed. Photographs remain in the media library.',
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
          <p className="muted tiny">
            {formatCount(albums.length, 'album', 'albums')} · each is a page of its own
          </p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>
          + New album
        </Button>
      </div>

      {albums.length === 0 ? (
        <EmptyState
          title="No albums yet"
          message="Write your first album — a title, a date, a place, a story, and as many photographs as the day deserves."
          action={
            <Button variant="outline" onClick={add}>
              Create an album
            </Button>
          }
        />
      ) : (
        <ul className="manager-list album-manager-list">
          {albums.map((album) => {
            const cover = albumCoverPhoto(album);
            const paragraphs = (album.story || []).filter((block) => block.type === 'text' && String(block.text).trim()).length;
            return (
              <li key={album.id} className="manager-row" {...sortable.rowProps(album.id)}>
                <span className="manager-drag" {...sortable.handleProps(album.id)} title="Drag to reorder">
                  ⠿
                </span>
                <span className="manager-thumb is-tall">
                  {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="4 / 5" thumb /> : <span className="manager-thumb-empty" />}
                </span>
                <span className="manager-info">
                  <span className="manager-title">{album.title}</span>
                  <span className="manager-excerpt">{albumExcerpt(album, 110) || 'No words yet.'}</span>
                  <span className="muted tiny">
                    {[album.dateLabel || formatDate(album.date), album.location, formatCount(album.photos.length, 'photograph'), paragraphs ? formatCount(paragraphs, 'paragraph') : '']
                      .filter(Boolean)
                      .join(' · ')}
                    {album.visible === false ? ' · hidden' : ''}
                    {album.featured ? ' · featured' : ''}
                  </span>
                </span>
                <span className="manager-actions">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(album.id)}>
                    Edit
                  </Button>
                  <IconButton label="Duplicate album" onClick={() => duplicate(album)}>
                    ⧉
                  </IconButton>
                  <IconButton label="Delete album" onClick={() => remove(album)}>
                    ×
                  </IconButton>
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
