import { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import { findAlbum } from '../model/selectors.js';
import { PhotoCollection } from '../components/media/PhotoCollection.jsx';
import { Lightbox } from '../components/media/Lightbox.jsx';
import { formatCount, formatDate } from '../lib/format.js';
import { EmptyState } from '../components/common/controls.jsx';
import { Img } from '../components/common/Img.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import { AlbumEditorModal } from '../features/gallery/AlbumEditorModal.jsx';

const LAYOUTS = [
  { id: 'editorial', label: 'Editorial' },
  { id: 'masonry', label: 'Masonry' },
  { id: 'grid', label: 'Grid' },
  { id: 'collage', label: 'Collage' },
  { id: 'fullwidth', label: 'Full width' },
];

export function AlbumPage({ albumId }) {
  const { viewContent, editing, updateCollection } = useEditor();
  const album = findAlbum(viewContent, albumId);
  const gallerySection = viewContent.sections.find((section) => section.type === 'gallery');
  const [lightbox, setLightbox] = useState(null);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [editingAlbum, setEditingAlbum] = useState(false);
  const [visibleCount, setVisibleCount] = useState(60);

  const layout = album?.layout || gallerySection?.content.variant || 'editorial';
  const captions = gallerySection?.content.showCaptions !== false;

  const allPhotos = album?.photos || [];
  const photos = useMemo(() => {
    if (!album) return [];
    const q = query.trim().toLowerCase();
    return (album.photos || []).filter((photo) => {
      if (tag && !`${photo.caption} ${photo.location} ${photo.date}`.toLowerCase().includes(tag.toLowerCase())) return false;
      if (!q) return true;
      return `${photo.caption} ${photo.location} ${photo.date} ${photo.alt}`.toLowerCase().includes(q);
    });
  }, [album, query, tag]);

  useEffect(() => {
    setVisibleCount(60);
  }, [query, tag, layout]);

  useEffect(() => {
    if (album) document.title = `${album.title} — ${viewContent.site.name}`;
  }, [album, viewContent.site.name]);

  if (!album) return <NotFoundPage title="Album not found" message="This album may have been removed or renamed." />;

  const setLayout = (next) => {
    updateCollection('albums', (list) => list.map((item) => (item.id === album.id ? { ...item, layout: next } : item)));
  };

  const tags = [...new Set([...(album.categories || []), ...(album.tags || [])])];

  return (
    <div className="page-enter">
      <div className="detail-hero">
        <div className="container">
          <Link to={gallerySection ? `/s/${gallerySection.slug}` : '/'} className="detail-back">
            ← Back to gallery
          </Link>
          <p className="eyebrow eyebrow-accent">Album</p>
          <h1 className="detail-title">{album.title}</h1>
          {album.subtitle ? <p className="detail-sub">{album.subtitle}</p> : null}
          <div className="detail-meta">
            <span><strong>{formatCount(album.photos?.length || 0, 'photograph')}</strong></span>
            {album.createdAt ? <span>{formatDate(album.createdAt)}</span> : null}
            {tags.map((item) => <span key={item}>{item}</span>)}
            {editing ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setEditingAlbum(true)}>
                Edit album
              </button>
            ) : null}
          </div>
          {album.description ? <p className="detail-story" style={{ marginTop: 28 }}>{album.description}</p> : null}
        </div>
      </div>

      {album.coverPhotoId || album.photos[0] ? (
        <div className="container">
          <button
            type="button"
            className="detail-cover album-cover"
            onClick={() => {
              const coverId = album.coverPhotoId || album.photos[0].id;
              const index = photos.findIndex((photo) => photo.id === coverId);
              setLightbox(index < 0 ? 0 : index);
            }}
            aria-label="Open the album cover"
          >
            <Img
              mediaId={(album.photos.find((photo) => photo.id === album.coverPhotoId) || album.photos[0]).mediaId}
              alt={album.title}
              priority
              ratio="16 / 9"
            />
          </button>
        </div>
      ) : null}

      <div className="container" style={{ paddingBottom: 60 }}>
        {album.photos?.length > 0 ? (
          <div className="album-toolbar">
            {editing ? (
              <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                {LAYOUTS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`chip ${layout === option.id ? 'is-active' : ''}`}
                    onClick={() => setLayout(option.id)}
                    title={`Use the ${option.label} layout`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="muted small">{formatCount(photos.length, 'photograph')}{photos.length !== allPhotos.length ? ` of ${allPhotos.length}` : ''}</span>
            )}
            {album.photos.length > 8 ? (
              <label className="search-field">
                <span className="sr-only">Search photographs</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search captions, places, dates" />
              </label>
            ) : null}
          </div>
        ) : null}

        {tag ? <p className="muted small">Filtered by “{tag}” <button type="button" className="text-link" onClick={() => setTag('')}>Clear</button></p> : null}

        {album.photos?.length ? (
          <PhotoCollection
            photos={photos.slice(0, visibleCount)}
            layout={layout}
            columns={album.columns || gallerySection?.layout?.columns || 3}
            aspect={gallerySection?.layout?.aspect || 'portrait'}
            gap={layout === 'fullwidth' ? 36 : 14}
            showCaptions={captions}
            onOpen={(index) => setLightbox(index)}
          />
        ) : (
          <EmptyState
            title="This album is empty"
            message={editing ? 'Use “Edit album” to upload photographs.' : 'Photographs will appear here once they are added.'}
            action={editing ? <button type="button" className="btn btn-primary" onClick={() => setEditingAlbum(true)}>Add photographs</button> : null}
          />
        )}

        {photos.length === 0 && album.photos.length > 0 ? <p className="muted" style={{ marginTop: 24 }}>No photographs match that search.</p> : null}

        {photos.length > visibleCount ? (
          <div className="row-center" style={{ paddingTop: 30 }}>
            <button type="button" className="btn btn-outline" onClick={() => setVisibleCount((count) => count + 60)}>
              Show {Math.min(60, photos.length - visibleCount)} more photographs
            </button>
          </div>
        ) : null}
      </div>

      {lightbox !== null ? (
        <Lightbox items={photos} index={lightbox} onIndexChange={setLightbox} onClose={() => setLightbox(null)} title={album.title} />
      ) : null}

      {editingAlbum && editing ? <AlbumEditorModal albumId={album.id} onClose={() => setEditingAlbum(false)} /> : null}
    </div>
  );
}

export default AlbumPage;
