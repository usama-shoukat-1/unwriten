import { useMemo, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { memoryCoverPhoto, sortedMemories } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { truncate } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

export function MemoriesSection({ section, content, hideHeader = false }) {
  const { editing, openManager } = useEditor();
  const [category, setCategory] = useState('');
  const variant = section.content.variant || 'grid';
  const limit = Number(section.content.limit) || 0;

  const memories = useMemo(() => {
    const all = sortedMemories(content);
    return category ? all.filter((memory) => memory.category === category) : all;
  }, [content, category]);

  const categories = useMemo(
    () => [...new Set(content.memories.map((memory) => memory.category).filter(Boolean))],
    [content.memories],
  );

  const shown = limit ? memories.slice(0, limit) : memories;

  return (
    <>
      <MaybeHeader show={hideHeader}
        section={section}
        aside={
          !editing ? (
            <Link to={`/s/${section.slug}`} className="text-link">
              All memories →
            </Link>
          ) : null
        }
      />

      {categories.length > 1 ? (
        <div className="filter-bar">
          <button type="button" className={`chip ${!category ? 'is-active' : ''}`} onClick={() => setCategory('')}>
            All
          </button>
          {categories.map((item) => (
            <button key={item} type="button" className={`chip ${category === item ? 'is-active' : ''}`} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
      ) : null}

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
          <div className="section-empty">
            Nothing in this view.{' '}
            <button type="button" className="text-link" onClick={() => setCategory('')}>
              Show all memories
            </button>
          </div>
        )
      ) : variant === 'list' ? (
        <div className="memory-list">
          {shown.map((memory) => {
            const cover = memoryCoverPhoto(memory);
            return (
              <Link key={memory.id} to={`/memories/${memory.id}`} className="memory-row">
                {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt={memory.title} ratio="1 / 1" /> : <span className="memory-row-noimg" />}
                <span>
                  <span className="memory-row-title">{memory.title}</span>
                  <span className="memory-card-desc" style={{ display: 'block' }}>
                    {truncate(memory.description, 140)}
                  </span>
                </span>
                <span className="memory-row-date">
                  {formatDate(memory.date)}
                  {memory.location ? <>{` · ${memory.location}`}</> : null}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div
          className="memory-grid"
          style={{ '--cols': section.layout.columns || 3, '--grid-gap': `${section.layout.gap || 30}px`, '--aspect': section.layout.aspect || '4 / 3' }}
        >
          {shown.map((memory, index) => {
            const cover = memoryCoverPhoto(memory);
            const featured = section.content.showFeatured !== false && memory.featured;
            return (
              <Link
                key={memory.id}
                to={`/memories/${memory.id}`}
                className={`memory-card ${featured ? 'is-featured' : ''}`}
                style={{ '--reveal-delay': `${Math.min(index, 8) * 55}ms` }}
              >
                {cover ? (
                  <Img mediaId={cover.mediaId} url={cover.url} alt={memory.title} sizes="(max-width: 640px) 100vw, 50vw" />
                ) : (
                  <span className="album-empty-cover">
                    <span className="eyebrow">No photographs yet</span>
                  </span>
                )}
                {memory.category ? <span className="memory-card-badge">{memory.category}</span> : null}
                <span className="memory-card-meta">
                  <span>{formatDate(memory.date)}</span>
                  {memory.location ? (
                    <>
                      <span className="dot" />
                      <span>{memory.location}</span>
                    </>
                  ) : null}
                  {memory.photos?.length ? (
                    <>
                      <span className="dot" />
                      <span>{memory.photos.length} photos</span>
                    </>
                  ) : null}
                </span>
                <span className="memory-card-title">{memory.title}</span>
                <span className="memory-card-desc">{truncate(memory.description, 160)}</span>
              </Link>
            );
          })}
        </div>
      )}

      {limit && memories.length > limit && !editing ? (
        <div className="row-center">
          <Link className="btn btn-ghost" to={`/s/${section.slug}`}>
            View all {memories.length} memories
          </Link>
        </div>
      ) : null}
    </>
  );
}

export default MemoriesSection;
