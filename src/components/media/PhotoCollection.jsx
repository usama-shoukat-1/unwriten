import { Img } from '../common/Img.jsx';
import { formatDate } from '../../lib/format.js';

const RATIOS = { portrait: '4 / 5', square: '1 / 1', landscape: '4 / 3', wide: '16 / 9', auto: null };

/**
 * Photograph grid used by album pages, memory pages and journey chapters.
 * `layout` controls the visual arrangement; images open in the Lightbox via
 * `onOpen(index)`.
 */
export function PhotoCollection({
  photos = [],
  layout = 'grid',
  columns = 3,
  aspect = 'portrait',
  gap = 14,
  onOpen,
  showCaptions = true,
  className = '',
}) {
  const ratio = RATIOS[aspect] ?? aspect;
  return (
    <div className={`photo-layout ${layout} ${className}`}>
      <div
        className="photo-grid"
        style={{
          '--cols': columns,
          '--grid-gap': `${gap}px`,
          ...(ratio ? { '--aspect': ratio } : {}),
        }}
      >
        {photos.map((photo, index) => (
          <button
            key={photo.id || photo.mediaId || index}
            type="button"
            className="photo"
            onClick={() => onOpen?.(index)}
            aria-label={photo.caption || photo.alt || `Open photograph ${index + 1}`}
            style={{ cursor: onOpen ? 'zoom-in' : 'default', '--reveal-delay': `${Math.min(index, 9) * 45}ms` }}
          >
            <Img
              mediaId={photo.mediaId}
              url={photo.url}
              alt={photo.alt || photo.caption || ''}
              ratio={ratio || undefined}
              sizes="(max-width: 640px) 50vw, 33vw"
            />
            {hasCaption(photo, showCaptions) ? (
              <span className="photo-caption">
                {photo.caption}
                {photo.date || photo.location ? (
                  <span className="muted small" style={{ display: 'block', marginTop: 4 }}>
                    {[photo.date ? formatDate(photo.date) : '', photo.location].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function hasCaption(photo, showCaptions) {
  return Boolean(showCaptions && (photo.caption || photo.date || photo.location));
}

export default PhotoCollection;
