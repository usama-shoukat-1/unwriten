import { Img } from '../common/Img.jsx';
import { formatDate } from '../../lib/format.js';
import { groupStoryBlocks } from '../../model/story.js';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../../lib/sanitize.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Renders the composed page of an album: photographs at their chosen weight,
 * with paragraphs written between them.
 *
 * A `full` photograph escapes the container and runs to both edges of the
 * screen; `half`/`third` photographs sit next to each other; `portrait` shots
 * are narrow and set to one side, alternating with each row. This is the part
 * that makes an album read like a printed page rather than a grid.
 */
export function AlbumFlow({ blocks = [], photos = [], onOpen, layout = 'editorial', className = '' }) {
  const byId = new Map((photos || []).map((photo) => [photo.id, photo]));
  const groups = groupStoryBlocks(blocks);
  let plate = 0;
  let note = 0;
  let row = 0;

  return (
    <div className={`album-flow album-flow--${layout} ${className}`}>
      {groups.map((group) => {
        const head = group.blocks[0];

        if (head.type === 'text') {
          note += 1;
          return (
            <ProseBlock
              key={group.id}
              text={head.text}
              index={note}
              say={(['left', 'right'])[note % 2]}
            />
          );
        }

        const items = group.blocks
          .map((block) => ({ block, photo: byId.get(block.photoId) }))
          .filter((item) => item.photo);
        if (!items.length) return null;

        const size = items.length > 1 ? group.size : head.size || 'wide';
        const rowIndex = row;
        row += 1;
        const side = rowIndex % 2 === 0 ? 'left' : 'right';

        return (
          <div
            key={group.id}
            className={`album-flow-row is-${size} is-count-${items.length}`}
            data-side={side}
          >
            {items.map(({ block, photo }) => {
              plate += 1;
              const number = plate;
              return (
                <Shot
                  key={block.id}
                  photo={photo}
                  size={size}
                  number={number}
                  onOpen={onOpen}
                />
              );
            })}
          </div>
        );
      })}

      {groups.length === 0 ? (
        <p className="album-flow-empty muted">The rest of this album is still unwritten.</p>
      ) : null}
    </div>
  );
}

function Shot({ photo, size, number, onOpen }) {
  const hasCaption = Boolean(photo.caption);
  const meta = [photo.date ? formatDate(photo.date) : '', photo.location].filter(Boolean).join(' · ');

  return (
    <figure className={`album-shot is-${size}`} style={{ '--reveal-delay': `${Math.min(number, 9) * 40}ms` }}>
      <button
        type="button"
        className="album-shot-frame"
        onClick={() => onOpen?.(photo.id)}
        aria-label={photo.caption ? `Open photograph: ${photo.caption}` : `Open photograph ${number}`}
        style={{ cursor: onOpen ? 'zoom-in' : 'default' }}
      >
        <Img
          mediaId={photo.mediaId}
          url={photo.url}
          alt={photo.alt || photo.caption || ''}
          sizes={size === 'full' || size === 'wide' ? '100vw' : '(max-width: 900px) 100vw, 45vw'}
        />
      </button>
      <figcaption className={`album-shot-caption ${hasCaption || meta ? '' : 'is-quiet'}`}>
        <span className="album-shot-no">Plate {pad(number)}</span>
        {hasCaption || meta ? (
          <span className="album-shot-text">
            {photo.caption ? <span className="album-shot-title">{photo.caption}</span> : null}
            {meta ? <span className="album-shot-meta">{meta}</span> : null}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

function ProseBlock({ text, index, say }) {
  if (!String(text || '').trim()) return null;
  const html = isProbablyHtml(text) ? sanitizeHtml(text) : sanitizeHtml(plainToHtml(text));
  return (
    <div className={`album-note is-${say}`} data-note={index}>
      <span className="album-note-mark" aria-hidden="true">
        {pad(index)}
      </span>
      <div className="album-note-text rich" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

export default AlbumFlow;
