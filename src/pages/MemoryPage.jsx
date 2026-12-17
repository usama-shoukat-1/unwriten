import { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import { findMemory, memoryCoverPhoto, sectionSlugFor, sortedMemories } from '../model/selectors.js';
import { PhotoCollection } from '../components/media/PhotoCollection.jsx';
import { Lightbox } from '../components/media/Lightbox.jsx';
import { Img } from '../components/common/Img.jsx';
import { formatDate, formatCount } from '../lib/format.js';
import { NotFoundPage } from './NotFoundPage.jsx';
import { MemoryEditorModal } from '../features/memories/MemoryEditorModal.jsx';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../lib/sanitize.js';

export function MemoryPage({ memoryId }) {
  const { viewContent, editing } = useEditor();
  const memory = findMemory(viewContent, memoryId);
  const [lightbox, setLightbox] = useState(null);
  const [editingMemory, setEditingMemory] = useState(false);

  const siblings = useMemo(() => sortedMemories(viewContent), [viewContent]);
  const index = memory ? siblings.findIndex((item) => item.id === memory.id) : -1;
  const next = index >= 0 ? siblings[index + 1] : null;
  const previous = index > 0 ? siblings[index - 1] : null;

  useEffect(() => {
    if (memory) document.title = `${memory.title} — ${viewContent.site.name}`;
  }, [memory, viewContent.site.name]);

  if (!memory) return <NotFoundPage title="Memory not found" message="This memory may have been removed." />;

  const cover = memoryCoverPhoto(memory);
  const extraPhotos = (memory.photos || []).filter((photo) => photo.id !== cover?.id);
  const bodyHtml = isProbablyHtml(memory.description) ? sanitizeHtml(memory.description) : plainToHtml(memory.description || '');

  return (
    <div className="page-enter">
      <div className="detail-hero">
        <div className="container">
          <Link to={sectionSlugFor(viewContent, 'memories', '/')} className="detail-back">← All memories</Link>
          <p className="eyebrow eyebrow-accent">{memory.category || 'Memory'}</p>
          <h1 className="detail-title">{memory.title}</h1>
          <div className="detail-meta">
            {memory.date ? <span>{formatDate(memory.date)}</span> : null}
            {memory.location ? <span>{memory.location}</span> : null}
            <span>{formatCount(memory.photos?.length || 0, 'photograph')}</span>
            {editing ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setEditingMemory(true)}>
                Edit memory
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {cover ? (
        <div className="container">
          <button type="button" className="detail-cover" onClick={() => setLightbox(0)} aria-label="Open cover photograph">
            <Img mediaId={cover.mediaId} url={cover.url} alt={cover.alt || memory.title} priority fit="cover" ratio="16 / 9" />
          </button>
        </div>
      ) : null}

      <div className="container">
        <div className="detail-body">
          {memory.description ? <div className="detail-story rich" dangerouslySetInnerHTML={{ __html: bodyHtml }} /> : null}

          {extraPhotos.length ? (
            <section>
              <div className="detail-section-title">
                <h2>The collection</h2>
                <span className="muted small">{formatCount(extraPhotos.length, 'photograph')}</span>
              </div>
              <PhotoCollection
                photos={extraPhotos}
                layout="masonry"
                columns={3}
                aspect="auto"
                onOpen={(photoIndex) => setLightbox((cover ? 1 : 0) + photoIndex)}
              />
            </section>
          ) : null}

          {memory.videos?.length ? (
            <section>
              <div className="detail-section-title">
                <h2>Video</h2>
              </div>
              <div className="memory-videos">
                {memory.videos.map((video) => (
                  <MemoryVideo key={video.id} video={video} />
                ))}
              </div>
            </section>
          ) : null}

          {memory.tags?.length ? (
            <div className="detail-tags">
              {memory.tags.map((tag) => (
                <span className="tag" key={tag}>{tag}</span>
              ))}
            </div>
          ) : null}

          {next || previous ? (
            <nav className="reading-nav">
              {previous ? (
                <Link to={`/memories/${previous.id}`} className="text-link">← {previous.title}</Link>
              ) : <span />}
              {next ? <Link to={`/memories/${next.id}`} className="text-link">{next.title} →</Link> : <span />}
            </nav>
          ) : null}
        </div>
      </div>

      {lightbox !== null ? (
        <Lightbox
          items={(memory.photos || []).map((photo) => ({ ...photo, alt: photo.alt || photo.caption }))}
          index={lightbox}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
          title={memory.title}
        />
      ) : null}

      {editingMemory && editing ? <MemoryEditorModal memoryId={memory.id} onClose={() => setEditingMemory(false)} /> : null}
    </div>
  );
}

function MemoryVideo({ video }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>
        ▶ {video.caption || 'Play video'}
      </button>
      {open ? <Lightbox items={[{ id: video.id, mediaId: video.mediaId, kind: 'video', caption: video.caption }]} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export default MemoryPage;
