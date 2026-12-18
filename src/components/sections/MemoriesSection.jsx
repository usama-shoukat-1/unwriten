import { useMemo } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import {
  memoryCoverPhoto,
  memoryExcerpt,
  memoryPhotoCount,
  sortedMemories,
} from '../../model/selectors.js';
import { formatDate, formatCount } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

/** Roman numerals give the grid its editorial plate numbering. */
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];
const roman = (n) => ROMAN[n - 1] || String(n);

/**
 * MEMORIES — an editorial mosaic.
 *
 * Deliberately not a gallery: plates vary in width, height and vertical offset,
 * each one is a composed page (number, date, title, one paragraph, place) and
 * the photographs are cropped to different proportions. The rhythm is fixed per
 * position so the section always looks designed, never tiled.
 */
export function MemoriesSection({ section, content, hideHeader = false }) {
  const { editing, openManager } = useEditor();
  const variant = section.content?.variant || 'editorial';
  const limit = Number(section.content?.limit) || 0;

  const memories = useMemo(() => sortedMemories(content), [content]);
  const shown = limit ? memories.slice(0, limit) : memories;

  return (
    <>
      <MaybeHeader
        show={hideHeader}
        section={section}
        aside={
          !editing ? (
            <Link to={`/s/${section.slug}`} className="text-link">
              All memories →
            </Link>
          ) : null
        }
      />

      {shown.length === 0 ? (
        content.memories.length === 0 ? (
          <SectionEmpty
            eyebrow="Memories"
            title="No memories written yet."
            message="A memory is a story with its own photographs, a date and a place. The first one can be a single afternoon."
            action={
              editing ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => openManager('memories')}>
                  Write your first memory
                </button>
              ) : null
            }
            hint={editing ? 'Each memory can hold as many photographs as the day deserves.' : null}
          />
        ) : (
          <div className="section-empty">Nothing here yet.</div>
        )
      ) : variant === 'list' ? (
        <MemoryIndex memories={shown} />
      ) : (
        <div className="memory-mosaic">
          {shown.map((memory, index) => (
            <MemoryPlate key={memory.id} memory={memory} index={index} />
          ))}
        </div>
      )}

      {limit && memories.length > limit && !editing ? (
        <div className="row-center memory-more">
          <Link className="btn btn-ghost" to={`/s/${section.slug}`}>
            Read all {memories.length} memories
          </Link>
        </div>
      ) : null}
    </>
  );
}

function MemoryPlate({ memory, index }) {
  const cover = memoryCoverPhoto(memory);
  const count = memoryPhotoCount(memory);
  const desc = memoryExcerpt(memory, 200);
  const plate = index % 6;
  const featured = Boolean(memory.featured);

  return (
    <Link
      to={`/memories/${memory.id}`}
      className={`memory-plate ${featured ? 'is-featured' : ''}`}
      data-plate={plate}
      style={{ '--reveal-delay': `${Math.min(index, 8) * 70}ms` }}
    >
      <span className="memory-plate-media">
        {cover ? (
          <Img
            mediaId={cover.mediaId}
            url={cover.url}
            alt={cover.alt || cover.caption || memory.title}
            sizes={plate === 0 || plate === 3 || plate === 5 ? '(max-width: 900px) 100vw, 58vw' : '(max-width: 900px) 100vw, 36vw'}
          />
        ) : (
          <span className="memory-plate-blank">
            <span className="memory-plate-blank-mark">❦</span>
            <span className="eyebrow">No photographs yet</span>
          </span>
        )}
        <span className="memory-plate-wash" aria-hidden="true" />
      </span>

      <span className="memory-plate-copy">
        <span className="memory-plate-kicker">
          <span className="memory-plate-no">{roman(index + 1)}</span>
          <span className="memory-plate-rule" aria-hidden="true" />
          <span className="memory-plate-date">{memory.dateLabel || formatDate(memory.date)}</span>
        </span>

        <span className="memory-plate-title">{memory.title}</span>

        {desc ? <span className="memory-plate-desc">{desc}</span> : null}

        <span className="memory-plate-foot">
          {memory.location ? <span className="memory-plate-place">{memory.location}</span> : null}
          <span className="memory-plate-count">{formatCount(count, 'photograph')}</span>
          <span className="memory-plate-more">
            Read the memory <span aria-hidden="true">→</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

function MemoryIndex({ memories }) {
  return (
    <ol className="memory-index">
      {memories.map((memory, index) => {
        const cover = memoryCoverPhoto(memory);
        return (
          <li key={memory.id}>
            <Link to={`/memories/${memory.id}`} className="memory-index-row">
              <span className="memory-index-no">{String(index + 1).padStart(2, '0')}</span>
              <span className="memory-index-thumb">
                {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="1 / 1" thumb /> : null}
              </span>
              <span className="memory-index-main">
                <span className="memory-index-title">{memory.title}</span>
                <span className="memory-index-desc">{memoryExcerpt(memory, 130)}</span>
              </span>
              <span className="memory-index-side">
                <span>{memory.dateLabel || formatDate(memory.date)}</span>
                {memory.location ? <span className="memory-index-place">{memory.location}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export default MemoriesSection;
