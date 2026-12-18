import { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import {
  adjacentMemories,
  findMemory,
  memoryCoverPhoto,
  memoryExcerpt,
  memoryFlowStory,
  memoryPhotoCount,
  sectionSlugFor,
} from '../model/selectors.js';
import { storyPhotoBlocks } from '../model/story.js';
import { MemoryFlow } from '../components/memories/MemoryFlow.jsx';
import { Lightbox } from '../components/media/Lightbox.jsx';
import { Img } from '../components/common/Img.jsx';
import { formatDate, formatCount } from '../lib/format.js';
import { memoryWordCount } from '../features/memories/memoryOps.js';
import { NotFoundPage } from './NotFoundPage.jsx';
import { MemoryEditorModal } from '../features/memories/MemoryEditorModal.jsx';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../lib/sanitize.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * A single memory, told as a page: the cover photograph opens it, the title and
 * facts follow, the story runs in a narrow measure, and the composed flow of
 * photographs and paragraphs carries it to the end.
 */
export function MemoryPage({ memoryId }) {
  const { viewContent, editing } = useEditor();
  const memory = findMemory(viewContent, memoryId);
  const [lightbox, setLightbox] = useState(null);
  const [editingMemory, setEditingMemory] = useState(false);

  const { index, total, previous, next } = useMemo(
    () => adjacentMemories(viewContent, memoryId),
    [viewContent, memoryId],
  );

  useEffect(() => {
    if (memory) document.title = `${memory.title} — ${viewContent.site.name}`;
  }, [memory, viewContent.site.name]);

  if (!memory) return <NotFoundPage title="Memory not found" message="This memory may have been removed." />;

  const cover = memoryCoverPhoto(memory);
  const flow = memoryFlowStory(memory);
  const flowPhotos = storyPhotoBlocks(flow)
    .map((block) => (memory.photos || []).find((photo) => photo.id === block.photoId))
    .filter(Boolean);
  const lightboxPhotos = cover ? [cover, ...flowPhotos.filter((photo) => photo.id !== cover.id)] : flowPhotos;

  const bodyHtml = isProbablyHtml(memory.description)
    ? sanitizeHtml(memory.description)
    : sanitizeHtml(plainToHtml(memory.description || ''));

  const lede = memoryExcerpt(memory, 240);
  const coverMeta = [cover?.date ? formatDate(cover.date) : '', cover?.location].filter(Boolean).join(' · ');
  const words = memoryWordCount(memory);

  const openPhoto = (photoId) => {
    const at = lightboxPhotos.findIndex((photo) => photo.id === photoId);
    setLightbox(at >= 0 ? at : 0);
  };

  return (
    <article className="memory-page page-enter">
      <figure className={`memory-cover ${cover ? '' : 'is-empty'}`}>
        {cover ? (
          <button type="button" className="memory-cover-frame" onClick={() => openPhoto(cover.id)} aria-label="Open the cover photograph">
            <Img mediaId={cover.mediaId} url={cover.url} alt={cover.alt || cover.caption || memory.title} priority sizes="100vw" fit="cover" />
          </button>
        ) : (
          <div className="memory-cover-frame memory-cover-blank">
            <span className="memory-cover-blank-mark" aria-hidden="true">
              ❦
            </span>
          </div>
        )}

        <span className="memory-cover-scrim" aria-hidden="true" />

        <div className="memory-cover-bar">
          <div className="container">
            <div className="memory-cover-bar-inner">
              <Link to={sectionSlugFor(viewContent, 'memories', '/')} className="memory-back">
                <span aria-hidden="true">←</span> All memories
              </Link>
              <span className="memory-serial">
                {index >= 0 ? `No. ${pad(index + 1)}` : 'No. —'} <span className="memory-serial-sep">of</span> {pad(total)}
              </span>
            </div>
          </div>
        </div>

        {cover?.caption || coverMeta ? (
          <figcaption className="memory-cover-caption">
            <div className="container">
              {cover.caption ? <span className="memory-cover-caption-text">{cover.caption}</span> : null}
              {coverMeta ? <span className="memory-cover-caption-meta">{coverMeta}</span> : null}
            </div>
          </figcaption>
        ) : null}
      </figure>

      <header className="memory-masthead">
        <div className="container">
          <div className="memory-masthead-grid">
            <div className="memory-masthead-copy">
              <p className="eyebrow eyebrow-accent">
                {memory.dateLabel || formatDate(memory.date) || 'Undated'}
              </p>
              <h1 className="memory-title">{memory.title}</h1>
              {lede && memory.description ? <p className="memory-lede">{lede}</p> : null}
            </div>

            <aside className="memory-facts" aria-label="About this memory">
              <dl>
                {memory.location ? (
                  <div>
                    <dt>Place</dt>
                    <dd>{memory.location}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Photographs</dt>
                  <dd>{memoryPhotoCount(memory)}</dd>
                </div>
                {words ? (
                  <div>
                    <dt>Words</dt>
                    <dd>{words}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Page</dt>
                  <dd>
                    {index >= 0 ? `${pad(index + 1)} / ${pad(total)}` : '—'}
                  </dd>
                </div>
              </dl>
              {editing ? (
                <button type="button" className="btn btn-sm btn-outline memory-edit" onClick={() => setEditingMemory(true)}>
                  Edit this memory
                </button>
              ) : null}
            </aside>
          </div>
        </div>
      </header>

      <div className="memory-body">
        {memory.description ? (
          <div className="container">
            <div className="memory-prose rich" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
          </div>
        ) : null}

        {flow.length ? (
          <div className="container">
            <MemoryFlow blocks={flow} photos={memory.photos || []} layout={memory.storyLayout || 'editorial'} onOpen={openPhoto} />
          </div>
        ) : null}

        {memory.videos?.length ? (
          <div className="container">
            <section className="memory-aside">
              <h2 className="memory-aside-title">Moving pictures</h2>
              <div className="memory-videos">
                {memory.videos.map((video) => (
                  <MemoryVideo key={video.id} video={video} />
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {memory.tags?.length ? (
          <div className="container">
            <div className="memory-tags">
              {memory.tags.map((tag) => (
                <span className="memory-tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <nav className="memory-turns" aria-label="Other memories">
        <div className="container">
          <div className="memory-turns-grid">
            {previous ? <Turn memory={previous} direction="previous" /> : <span className="memory-turn is-empty" />}
            {next ? <Turn memory={next} direction="next" /> : <span className="memory-turn is-empty" />}
          </div>
          {!previous && !next ? (
            <div className="row-center">
              <Link to={sectionSlugFor(viewContent, 'memories', '/')} className="text-link">
                Back to all memories →
              </Link>
            </div>
          ) : null}
        </div>
      </nav>

      {lightbox !== null ? (
        <Lightbox
          items={lightboxPhotos.map((photo) => ({ ...photo, alt: photo.alt || photo.caption }))}
          index={lightbox}
          onIndexChange={setLightbox}
          onClose={() => setLightbox(null)}
          title={memory.title}
        />
      ) : null}

      {editingMemory && editing ? <MemoryEditorModal memoryId={memory.id} onClose={() => setEditingMemory(false)} /> : null}
    </article>
  );
}

function Turn({ memory, direction }) {
  const cover = memoryCoverPhoto(memory);
  return (
    <Link to={`/memories/${memory.id}`} className={`memory-turn is-${direction}`}>
      <span className="memory-turn-label">
        <span aria-hidden="true">{direction === 'previous' ? '←' : '→'}</span>{' '}
        {direction === 'previous' ? 'Earlier' : 'Later'} memory
      </span>
      <span className="memory-turn-inner">
        {cover ? (
          <span className="memory-turn-thumb">
            <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="1 / 1" thumb />
          </span>
        ) : null}
        <span className="memory-turn-copy">
          <span className="memory-turn-title">{memory.title}</span>
          <span className="memory-turn-date">{memory.dateLabel || formatDate(memory.date)}</span>
        </span>
      </span>
    </Link>
  );
}

function MemoryVideo({ video }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>
        ▶ {video.caption || 'Play video'}
      </button>
      {open ? (
        <Lightbox
          items={[{ id: video.id, mediaId: video.mediaId, kind: 'video', caption: video.caption }]}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

export default MemoryPage;
