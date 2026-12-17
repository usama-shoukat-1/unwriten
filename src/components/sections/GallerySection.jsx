import { useMemo, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { albumCoverPhoto, albumCategories, filterAlbums } from '../../model/selectors.js';
import { formatCount } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

export function GallerySection({ section, content, hideHeader = false }) {
  const { editing, openManager } = useEditor();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const showFilters = section.content.showFilters !== false;

  const albums = useMemo(() => {
    const visible = (content.albums || []).filter((album) => album.visible !== false);
    const selected = section.content.albumIds || [];
    const scoped = selected.length ? visible.filter((album) => selected.includes(album.id)) : visible;
    return filterAlbums(scoped, { category, query });
  }, [content.albums, section.content.albumIds, category, query]);

  const allScoped = useMemo(() => {
    const visible = (content.albums || []).filter((album) => album.visible !== false);
    const selected = section.content.albumIds || [];
    return selected.length ? visible.filter((album) => selected.includes(album.id)) : visible;
  }, [content.albums, section.content.albumIds]);

  const categories = useMemo(() => albumCategories(allScoped), [allScoped]);

  const totalPhotos = albums.reduce((sum, album) => sum + (album.photos?.length || 0), 0);

  return (
    <>
      <MaybeHeader show={hideHeader}
        section={section}
        aside={
          <>
            <span className="count-pill">{formatCount(albums.length, 'album')}</span>
            {!editing ? (
              <Link to={`/s/${section.slug}`} className="text-link">
                Open gallery →
              </Link>
            ) : null}
          </>
        }
      />

      {showFilters && allScoped.length > 1 ? (
        <div className="filter-bar">
          <button type="button" className={`chip ${!category ? 'is-active' : ''}`} onClick={() => setCategory('')}>
            All · {allScoped.length}
          </button>
          {categories.map((item) => (
            <button key={item} type="button" className={`chip ${category === item ? 'is-active' : ''}`} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
          {allScoped.length > 4 ? (
            <label className="search-field">
              <span className="sr-only">Search albums</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search albums" />
            </label>
          ) : null}
        </div>
      ) : null}

      {albums.length === 0 ? (
        allScoped.length === 0 ? (
          <SectionEmpty
            eyebrow="Gallery"
            title="An empty wall, waiting."
            message="Albums gather photographs around a place, a person or a stretch of time. One album with ten pictures is enough to begin."
            action={
              editing ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => openManager('albums')}>
                  Add your first album
                </button>
              ) : null
            }
            hint={editing ? 'Photographs are added in the album editor — drag a whole folder in at once.' : null}
          />
        ) : (
          <div className="section-empty">
            No albums match this filter.{' '}
            <button type="button" className="text-link" onClick={() => { setCategory(''); setQuery(''); }}>
              Clear filter
            </button>
          </div>
        )
      ) : (
        <div className="album-grid" style={{ '--cols': section.layout.columns || 3, '--grid-gap': `${section.layout.gap || 28}px`, '--aspect': section.layout.aspect || '4 / 5' }}>
          {albums.map((album, index) => {
            const cover = albumCoverPhoto(album);
            return (
              <Link key={album.id} to={`/gallery/${album.id}`} className="album-card" style={{ '--reveal-delay': `${Math.min(index, 8) * 50}ms` }}>
                <span className="album-card-cover">
                  {cover ? (
                    <Img mediaId={cover.mediaId} url={cover.url} alt={album.title} sizes="(max-width: 640px) 100vw, 33vw" />
                  ) : (
                    <span className="album-empty-cover">
                      <span className="eyebrow">Empty album</span>
                    </span>
                  )}
                  {album.photos?.length ? <span className="album-card-count">{formatCount(album.photos.length, 'photo')}</span> : null}
                </span>
                <span className="album-card-title">{album.title}</span>
                {section.content.showAlbumMeta !== false && (album.subtitle || album.categories?.length) ? (
                  <span className="album-card-meta">
                    {album.subtitle ? <span>{album.subtitle}</span> : null}
                    {album.categories?.slice(0, 2).map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </span>
                ) : null}
                {album.description ? <span className="album-card-desc">{album.description}</span> : null}
              </Link>
            );
          })}
        </div>
      )}

      {!editing && totalPhotos > 0 ? (
        <p className="gallery-footnote muted small">
          {formatCount(totalPhotos, 'photograph')} across {formatCount(albums.length, 'album')} — click any album to open the full collection.
        </p>
      ) : null}
    </>
  );
}

export default GallerySection;
