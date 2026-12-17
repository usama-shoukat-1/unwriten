import { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import { findThought, sectionSlugFor, sortedThoughts } from '../model/selectors.js';
import { Img } from '../components/common/Img.jsx';
import { formatDate } from '../lib/format.js';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../lib/sanitize.js';
import { NotFoundPage } from './NotFoundPage.jsx';
import { ThoughtEditorModal } from '../features/thoughts/ThoughtEditorModal.jsx';

export function ThoughtPage({ thoughtId }) {
  const { viewContent, editing } = useEditor();
  const thought = findThought(viewContent, thoughtId);
  const [editingThought, setEditingThought] = useState(false);
  const siblings = useMemo(() => sortedThoughts(viewContent), [viewContent]);
  const index = thought ? siblings.findIndex((item) => item.id === thought.id) : -1;
  const next = index >= 0 ? siblings[index + 1] : null;
  const previous = index > 0 ? siblings[index - 1] : null;

  useEffect(() => {
    if (thought) document.title = `${thought.title} — ${viewContent.site.name}`;
  }, [thought, viewContent.site.name]);

  if (!thought) return <NotFoundPage title="Thought not found" message="This entry may have been removed." />;

  const body = isProbablyHtml(thought.body) ? sanitizeHtml(thought.body) : plainToHtml(thought.body || '');

  return (
    <div className="page-enter">
      <article className="container-narrow reading">
        <Link to={sectionSlugFor(viewContent, 'thoughts', '/')} className="detail-back">← All writing</Link>
        <p className="eyebrow eyebrow-accent">{thought.category || 'Thought'}</p>
        <h1 className="reading-title">{thought.title}</h1>
        {thought.subtitle ? <p className="reading-sub">{thought.subtitle}</p> : null}
        <div className="reading-meta">
          <span>{formatDate(thought.date)}</span>
          {thought.tags?.map((tag) => <span key={tag}>{tag}</span>)}
          {editing ? (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setEditingThought(true)}>
              Edit entry
            </button>
          ) : null}
        </div>

        {thought.photoIds?.length ? (
          <div className="reading-cover">
            <Img mediaId={thought.photoIds[0]} alt="" ratio="16 / 9" priority />
          </div>
        ) : null}

        <div className="reading-body rich" dangerouslySetInnerHTML={{ __html: body }} />

        <nav className="reading-nav">
          {previous ? <Link to={`/thoughts/${previous.id}`} className="text-link">← {previous.title}</Link> : <span />}
          {next ? <Link to={`/thoughts/${next.id}`} className="text-link">{next.title} →</Link> : <span />}
        </nav>
      </article>

      {editingThought && editing ? <ThoughtEditorModal thoughtId={thought.id} onClose={() => setEditingThought(false)} /> : null}
    </div>
  );
}

export default ThoughtPage;
