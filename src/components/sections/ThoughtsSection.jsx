import { useMemo, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { sortedThoughts, thoughtExcerpt } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';

export function ThoughtsSection({ section, content, hideHeader = false }) {
  const { editing } = useEditor();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const limit = Number(section.content.limit) || 0;
  const variant = section.content.variant || 'editorial';

  const thoughts = useMemo(() => {
    let list = sortedThoughts(content);
    if (tag) list = list.filter((thought) => (thought.tags || []).includes(tag) || thought.category === tag);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((thought) =>
        [thought.title, thought.subtitle, thought.body, thought.category, ...(thought.tags || [])].join(' ').toLowerCase().includes(q),
      );
    }
    return limit ? list.slice(0, limit) : list;
  }, [content, query, tag, limit]);

  const tags = useMemo(() => {
    const set = new Set();
    content.thoughts.forEach((thought) => {
      (thought.tags || []).forEach((item) => set.add(item));
      if (thought.category) set.add(thought.category);
    });
    return [...set].slice(0, 10);
  }, [content.thoughts]);

  return (
    <>
      <MaybeHeader show={hideHeader}
        section={section}
        aside={
          !editing ? (
            <Link to={`/s/${section.slug}`} className="text-link">
              All writing →
            </Link>
          ) : null
        }
      />

      {tags.length || content.thoughts.length > 6 ? (
        <div className="filter-bar">
          <button type="button" className={`chip ${!tag ? 'is-active' : ''}`} onClick={() => setTag('')}>
            All
          </button>
          {tags.map((item) => (
            <button key={item} type="button" className={`chip ${tag === item ? 'is-active' : ''}`} onClick={() => setTag(item)}>
              {item}
            </button>
          ))}
          <label className="search-field">
            <span className="sr-only">Search thoughts</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search writing" />
          </label>
        </div>
      ) : null}

      {thoughts.length === 0 ? (
        <div className="section-empty">
          {content.thoughts.length === 0
            ? editing
              ? 'Nothing written yet. Open “Manage writing” to add the first entry.'
              : 'Nothing written here yet.'
            : 'No entries match this filter.'}
        </div>
      ) : variant === 'list' ? (
        <div className="memory-list">
          {thoughts.map((thought) => (
            <Link key={thought.id} to={`/thoughts/${thought.id}`} className="memory-row">
              <span />
              <span>
                <span className="memory-row-title">{thought.title}</span>
                <span className="memory-card-desc" style={{ display: 'block' }}>
                  {thoughtExcerpt(thought, 150)}
                </span>
              </span>
              <span className="memory-row-date">{formatDate(thought.date)}</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="thought-list">
          {thoughts.map((thought, index) => (
            <Link key={thought.id} to={`/thoughts/${thought.id}`} className="thought-item">
              <span className="thought-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="thought-main">
                <span className="thought-date">
                  {formatDate(thought.date)}
                  {thought.category ? ` — ${thought.category}` : ''}
                </span>
                <span className="thought-title">{thought.title}</span>
                {thought.body ? <span className="thought-excerpt">{thoughtExcerpt(thought, 240)}</span> : null}
              </span>
              <span className="thought-side">
                {thought.photoIds?.length ? (
                  <span className="thought-thumb">
                    <Img mediaId={thought.photoIds[0]} alt="" ratio="1 / 1" />
                  </span>
                ) : null}
                <span>Read →</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export default ThoughtsSection;
