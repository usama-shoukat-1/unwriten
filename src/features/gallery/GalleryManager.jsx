import { EmptyState } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { formatCount } from '../../lib/format.js';
import { PhotoManager } from '../media/PhotoManager.jsx';

/**
 * The gallery's archive panel: one flat list of photographs. Upload, caption,
 * reorder, replace or remove — the same operations as on the page, in a list
 * that stays readable when there are hundreds of photographs.
 */
export function GalleryManager() {
  const { draft, viewContent, update } = useEditor();
  const content = draft || viewContent;
  const photos = content.gallery?.photos || [];

  const setPhotos = (next) =>
    update((c) => ({ ...c, gallery: { ...(c.gallery || {}), photos: typeof next === 'function' ? next(c.gallery?.photos || []) : next } }));

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Photographs</h3>
          <p className="muted tiny">
            {formatCount(photos.length, 'photograph')} · one flat collection, drag to reorder
          </p>
        </div>
      </div>

      {photos.length === 0 ? (
        <EmptyState
          title="No photographs yet"
          message="Upload photographs here or straight onto the Gallery page. Every photograph appears on its own — albums are created in Memories."
        />
      ) : null}

      <PhotoManager
        photos={photos}
        onChange={(next) => setPhotos(next)}
        showCover={false}
        emptyHint="Drag photographs here, or use the buttons — they keep their own proportions."
      />
    </div>
  );
}

export default GalleryManager;
