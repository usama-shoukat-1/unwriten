import { Link } from '../../lib/router.jsx';
import { albumFilters } from '../../model/selectors.js';

/**
 * The shortcuts above the album shelf.
 *
 * They are derived from the album records and nothing else: one chip per album,
 * in the owner's order. Creating an album adds its chip, renaming an album
 * renames its chip, deleting an album removes its chip — because there is no
 * second list to keep in step.
 */
export function AlbumShortcuts({ albums = [], activeId = null, allHref = '/', className = '' }) {
  const filters = albumFilters(albums);
  if (!filters.length) return null;

  return (
    <nav className={`album-shortcuts filter-bar ${className}`} aria-label="Albums">
      <Link to={allHref} className={`chip ${activeId ? '' : 'is-active'}`} aria-current={activeId ? undefined : 'page'}>
        All · {filters.length}
      </Link>
      {filters.map((filter) => (
        <Link
          key={filter.id}
          to={`/memories/${filter.id}`}
          className={`chip ${activeId === filter.id ? 'is-active' : ''}`}
          aria-current={activeId === filter.id ? 'page' : undefined}
        >
          {filter.label}
        </Link>
      ))}
    </nav>
  );
}

export default AlbumShortcuts;
