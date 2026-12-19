import { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import {
  adjacentAlbums,
  albumCoverPhoto,
  albumExcerpt,
  albumFlowStory,
  albumPhotoCount,
  findAlbum,
  sectionSlugFor,
  sortedAlbums,
} from '../model/selectors.js';
import { storyPhotoBlocks } from '../model/story.js';
import { AlbumFlow } from '../components/albums/AlbumFlow.jsx';
import { Lightbox } from '../components/media/Lightbox.jsx';
import { Img } from '../components/common/Img.jsx';
import { formatDate, formatCount } from '../lib/format.js';
import { albumWordCount } from '../features/albums/albumOps.js';
import { NotFoundPage } from './NotFoundPage.jsx';
import { AlbumEditorModal } from '../features/albums/AlbumEditorModal.jsx';
import { AlbumShortcuts } from '../components/albums/AlbumShortcuts.jsx';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../lib/sanitize.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * A single album, opened as a page: the cover photograph, the title and facts,
 * the writing, and the composed flow of photographs with paragraphs between
 * them. Every photograph in the album appears here, in the owner's order.
 */
export function AlbumPage({ albumId }) {
  const { viewContent, editing, commitLive } = useEditor();
  const album = findAlbum(viewContent, albumId);
  const [lightbox, setLightbox] = useState(null);
  const [editingAlbum, setEditingAlbum] = useState(false);

  const { index, total, previous, next } = useMemo(() => adjacentAlbums(viewContent, albumId), [viewContent, albumId]);

  useEffect(() => {
    if (album) document.title = `${album.title} — ${viewContent.site.name}`;
  }, [album, viewContent.site.name]);

  if (!album) return <NotFoundPage title="Album not found" message="This album may have been removed or renamed." />;

  const cover = albumCoverPhoto(album);
  const flow = albumFlowStory(album);
  const flowPhotos = storyPhotoBlocks(flow)
    .map((block) => (album.photos || []).find((photo) => photo.id === block.photoId))
    .filter(Boolean);
  const lightboxPhotos = cover ? [cover, ...flowPhotos.filter((photo) => photo.id !== cover.id)] : flowPhotos;
  const coverMeta = [cover?.date ? formatDate(cover.date) : '', cover?.location].filter(Boolean).join(' · ');
  const lede = albumExcerpt(album, 240);
  const words = albumWordCount(album);
  const canEdit = editing || Boolean(commitLive);

  const bodyHtml = isProbablyHtml(album.description)
    ? sanitizeHtml(album.description)
    : sanitizeHtml(plainToHtml(album.description || ''));

  const openPhoto = (photoId) => {
    const at = lightboxPhotos.findIndex((photo) => photo.id === photoId);
    setLightbox(at >= 0 ? at : 0);
  };

  return (
    <article className="album-page page-enter">
      <figure className={`album-cover-hero ${cover ? '' : 'is-empty'}`}>
        {cover ? (
          <button type="button" className="album-cover-frame" onClick={() => openPhoto(cover.id)} aria-label="Open the cover photograph">
            <Img mediaId={cover.mediaId} url={cover.url} alt={cover.alt || cover.caption || album.title} priority sizes="100vw" fit="cover" />
          </button>
        ) : (
          <div className="album-cover-frame album-cover-blank">
            <span className="album-cover-blank-mark" aria-hidden="true">❦</span>
          </div>
        )}

        <span className="album-cover-scrim" aria-hidden="true" />

        <div className="album-cover-bar">
          <div className="container">
            <div className="album-cover-bar-inner">
              <Link to={sectionSlugFor(viewContent, 'memories', '/')} className="album-back">
                <span aria-hidden="true">←</span> All albums
              </Link>
              <span className="album-serial">
                {index >= 0 ? `No. ${pad(index + 1)}` : 'No. —'} <span className="album-serial-sep">of</span> {pad(total)}
              </span>
            </div>
          </div>
        </div>

        {cover?.caption || coverMeta ? (
          <figcaption className="album-cover-caption">
            <div className="container">
              {cover.caption ? <span className="album-cover-caption-text">{cover.caption}</span> : null}
              {coverMeta ? <span className="album-cover-caption-meta">{coverMeta}</span> : null}
            </div>
          </figcaption>
        ) : null}
      </figure>

      <header className="album-masthead">
        <div className="container">
          <AlbumShortcuts albums={sortedAlbums(viewContent)} activeId={album.id} className="album-shortcuts--page" />
          <div className="album-masthead-grid">
            <div className="album-masthead-copy">
              <p className="eyebrow eyebrow-accent">{album.dateLabel || formatDate(album.date) || 'Undated'}</p>
              <h1 className="album-title">{album.title}</h1>
              {lede && album.description ? <p className="album-lede">{lede}</p> : null}
            </div>

            <aside className="album-facts" aria-label="About this album">
              <dl>
                {album.location ? (
                  <div>
                    <dt>Place</dt>
                    <dd>{album.location}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Photographs</dt>
                  <dd>{albumPhotoCount(album)}</dd>
                </div>
                {words ? (
                  <div>
                    <dt>Words</dt>
                    <dd>{words}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Album</dt>
                  <dd>{index >= 0 ? `${pad(index + 1)} / ${pad(total)}` : '—'}</dd>
                </div>
              </dl>
              {canEdit ? (
                <button type="button" className="btn btn-sm btn-outline album-edit" onClick={() => setEditingAlbum(true)}>
                  Edit this album
                </button>
              ) : null}
            </aside>
          </div>
        </div>
      </header>

      <div className="album-body">
        {album.description ? (
          <div className="container">
            <div className="album-prose rich" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
          </div>
        ) : null}

        {flow.length ? (
          <div className="container">
            <AlbumFlow blocks={flow} photos={album.photos || []} layout={album.storyLayout || 'editorial'} onOpen={openPhoto} />
          </div>
        ) : null}

        {album.videos?.length ? (
          <div className="container">
            <section className="album-aside">
              <h2 className="album-aside-title">Moving pictures</h2>
              <div className="album-videos">
                {album.videos.map((video) => (
                  <AlbumVideo key={video.id} video={video} />
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {album.tags?.length ? (
          <div className="container">
            <div className="album-tags">
              {album.tags.map((tag) => (
                <span className="album-tag" key={tag}>{tag}</span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <nav className="album-turns" aria-label="Other albums">
        <div className="container">
          <div className="album-turns-grid">
            {previous ? <Turn album={previous} direction="previous" /> : <span className="album-turn is-empty" />}
            {next ? <Turn album={next} direction="next" /> : <span className="album-turn is-empty" />}
          </div>
          {!previous && !next ? (
            <div className="row-center">
              <Link to={sectionSlugFor(viewContent, 'memories', '/')} className="text-link">Back to all albums →</Link>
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
          title={album.title}
        />
      ) : null}

      {editingAlbum ? <AlbumEditorModal albumId={album.id} onClose={() => setEditingAlbum(false)} /> : null}
    </article>
  );
}

function Turn({ album, direction }) {
  const cover = albumCoverPhoto(album);
  return (
    <Link to={`/memories/${album.id}`} className={`album-turn is-${direction}`}>
      <span className="album-turn-label">
        <span aria-hidden="true">{direction === 'previous' ? '←' : '→'}</span>{' '}
        {direction === 'previous' ? 'Earlier' : 'Later'} album
      </span>
      <span className="album-turn-inner">
        {cover ? (
          <span className="album-turn-thumb">
            <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="1 / 1" thumb />
          </span>
        ) : null}
        <span className="album-turn-copy">
          <span className="album-turn-title">{album.title}</span>
          <span className="album-turn-date">{album.dateLabel || formatDate(album.date)}</span>
        </span>
      </span>
    </Link>
  );
}

function AlbumVideo({ video }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>
        ▶ {video.caption || 'Play video'}
      </button>
      {open ? (
        <Lightbox items={[{ id: video.id, mediaId: video.mediaId, kind: 'video', caption: video.caption }]} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  );
}

export default AlbumPage;
