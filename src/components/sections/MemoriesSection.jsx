import { useMemo } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { albumCoverPhoto, albumExcerpt, albumPhotoCount, albumFilters, sortedAlbums } from '../../model/selectors.js';
import { formatDate, formatCount } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';
import { AlbumShortcuts } from '../albums/AlbumShortcuts.jsx';

const pad = (n) => String(n).padStart(2, '0');

/**
 * MEMORIES — the owner's own albums.
 *
 * Each album is a card with its cover, its name, its date and place, a line of
 * its writing and how many photographs it holds. The shortcuts above the shelf
 * are generated from the same album records, so they always match.
 *
 * This is deliberately not the Gallery: the Gallery is a wall of individual
 * photographs, whereas Memories is a shelf of albums, each opening onto its own
 * page of photographs and writing.
 */
export function MemoriesSection({ section, content, hideHeader = false }) {
  const { editing, canEdit, openManager } = useEditor();
  const limit = Number(section.content?.limit) || 0;
  const showFilters = section.content?.showFilters !== false;

  const albums = useMemo(() => sortedAlbums(content), [content]);
  const filters = useMemo(() => albumFilters(albums), [albums]);
  const shown = limit ? albums.slice(0, limit) : albums;
  const allHref = `/s/${section.slug}`;

  return (
    <>
      <MaybeHeader
        show={hideHeader}
        section={section}
        aside={
          !editing ? (
            <Link to={allHref} className="text-link">
              All albums →
            </Link>
          ) : null
        }
      />

      {showFilters && filters.length > 1 ? (
        <AlbumShortcuts albums={albums} activeId={null} allHref={allHref} />
      ) : null}

      {shown.length === 0 ? (
        <SectionEmpty
          eyebrow="Memories"
          title="No albums yet."
          message="An album is yours to name: a place, a person, a stretch of time. It holds your photographs and the writing between them."
          action={
            canEdit && editing ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openManager('albums')}>
                Create your first album
              </button>
            ) : null
          }
          hint={editing ? 'Albums are created in the Archive tab — give each one its own cover and as many photographs as it needs.' : null}
        />
      ) : (
        <div className="album-shelf">
          {shown.map((album, index) => (
            <AlbumCard key={album.id} album={album} index={index} showMeta={section.content?.showAlbumMeta !== false} />
          ))}
        </div>
      )}

      {limit && albums.length > limit && !editing ? (
        <div className="row-center album-more">
          <Link className="btn btn-ghost" to={allHref}>
            Open all {formatCount(albums.length, 'album')}
          </Link>
        </div>
      ) : null}
    </>
  );
}

function AlbumCard({ album, index, showMeta }) {
  const cover = albumCoverPhoto(album);
  const count = albumPhotoCount(album);
  const line = albumExcerpt(album, 170);
  const date = album.dateLabel || formatDate(album.date);

  return (
    <Link
      to={`/memories/${album.id}`}
      className={`album-card ${index === 0 ? 'is-leading' : ''} ${album.featured ? 'is-featured' : ''}`}
      style={{ '--reveal-delay': `${Math.min(index, 8) * 60}ms` }}
    >
      <span className="album-card-cover">
        {cover ? (
          <Img
            mediaId={cover.mediaId}
            url={cover.url}
            alt={cover.alt || cover.caption || album.title}
            sizes={index === 0 ? '(max-width: 900px) 100vw, 58vw' : '(max-width: 900px) 100vw, 34vw'}
          />
        ) : (
          <span className="album-card-blank">
            <span className="album-card-blank-mark" aria-hidden="true">❦</span>
            <span className="eyebrow">No photographs yet</span>
          </span>
        )}
        <span className="album-card-wash" aria-hidden="true" />
        {count ? <span className="album-card-count">{formatCount(count, 'photograph')}</span> : null}
      </span>

      <span className="album-card-copy">
        <span className="album-card-kicker">
          <span className="album-card-no">{pad(index + 1)}</span>
          <span className="album-card-rule" aria-hidden="true" />
          <span className="album-card-date">{date || 'Undated'}</span>
        </span>

        <span className="album-card-title">{album.title}</span>

        {line ? <span className="album-card-desc">{line}</span> : null}

        <span className="album-card-foot">
          {showMeta && album.location ? <span className="album-card-place">{album.location}</span> : null}
          <span className="album-card-open">
            Open album <span aria-hidden="true">→</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

export default MemoriesSection;
