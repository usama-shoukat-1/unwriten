import { useMemo, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { autoChaptersFromMemories, chapterPhotos, sortedChapters } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

export function JourneySection({ section, content, hideHeader = false }) {
  const { editing, openManager } = useEditor();
  const [orientation, setOrientation] = useState(section.content.orientation || 'vertical');
  const mode = section.content.source || 'manual';

  const entries = useMemo(() => {
    const manual = sortedChapters(content.chapters).map((chapter) => ({
      ...chapter,
      photos: chapterPhotos(chapter, content),
      auto: false,
    }));
    if (mode === 'manual') return manual;
    const auto = autoChaptersFromMemories(content);
    if (mode === 'auto') return auto;
    // both: keep manual chapters, then add auto entries for memories no chapter references
    const linked = new Set(manual.flatMap((chapter) => chapter.memoryIds || []));
    const remaining = auto
      .map((chapter) => ({ ...chapter, memories: chapter.memories.filter((memory) => !linked.has(memory.id)) }))
      .filter((chapter) => chapter.memories.length)
      .map((chapter) => ({
        ...chapter,
        photos: chapter.memories.flatMap((memory) => memory.photos || []).slice(0, 6),
        memoryIds: chapter.memories.map((memory) => memory.id),
      }));
    return [...manual, ...remaining];
  }, [content, mode]);

  const ordered = orientation === 'vertical' ? entries : [...entries].reverse();

  return (
    <>
      {/* On the dedicated page the masthead already carries the title and the
          chapter count; only the view switch is still useful here. */}
      {hideHeader ? (
        <div className="section-tools">
          <button
            type="button"
            className="chip"
            onClick={() => setOrientation(orientation === 'vertical' ? 'horizontal' : 'vertical')}
          >
            {orientation === 'vertical' ? 'Horizontal view' : 'Vertical view'}
          </button>
        </div>
      ) : null}

      <MaybeHeader show={hideHeader}
        section={section}
        aside={
          <div className="row gap-8">
            {orientation === 'vertical' ? (
              <span className="count-pill">{entries.length} chapters</span>
            ) : null}
            <button
              type="button"
              className="chip"
              onClick={() => setOrientation(orientation === 'vertical' ? 'horizontal' : 'vertical')}
            >
              {orientation === 'vertical' ? 'Horizontal view' : 'Vertical view'}
            </button>
          </div>
        }
      />

      {ordered.length === 0 ? (
        <SectionEmpty
          eyebrow="Journey"
          title="The timeline is still unfolding."
          message="Chapters mark turning points in order — a move, a year, a person — each with its own dates, places and photographs."
          action={
            editing ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openManager('chapters')}>
                Add the first chapter
              </button>
            ) : null
          }
          hint={editing ? 'Or switch this section to automatic entries built from your memories.' : null}
        />
      ) : orientation === 'horizontal' ? (
        <div className="timeline-horizontal">
          {ordered.map((chapter) => (
            <article key={chapter.id} className={`timeline-card ${chapter.status === 'future' ? 'is-future' : ''}`}>
              <span className="timeline-date">{chapter.dateLabel || formatDate(chapter.date) || (chapter.auto ? 'Year' : 'Undated')}</span>
              <h3 className="timeline-title" style={{ fontSize: '1.3rem' }}>{chapter.title}</h3>
              {chapter.location ? <span className="timeline-place">{chapter.location}</span> : null}
              {chapter.description ? <p className="timeline-desc">{chapter.description}</p> : null}
              {chapter.photos?.length ? (
                <div className="timeline-photos">
                  {chapter.photos.slice(0, 4).map((photo, index) => (
                    <Img key={photo.id || index} mediaId={photo.mediaId} url={photo.url} alt={photo.caption || chapter.title} />
                  ))}
                </div>
              ) : null}
              {chapter.memoryIds?.[0] ? (
                <Link className="text-link" to={`/memories/${chapter.memoryIds[0]}`}>
                  Read the memory →
                </Link>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <div className="timeline-vertical">
          {ordered.map((chapter) => (
            <article
              key={chapter.id}
              className={`timeline-entry ${chapter.status === 'future' ? 'is-future' : ''} ${chapter.status === 'present' ? 'is-present' : ''}`}
            >
              <span className="timeline-node" aria-hidden="true" />
              <span className="timeline-date">
                {chapter.dateLabel || formatDate(chapter.date) || (chapter.auto ? 'Year' : 'Undated')}
                {chapter.status === 'future' ? ' — ahead' : chapter.status === 'present' ? ' — now' : ''}
              </span>
              <h3 className="timeline-title">{chapter.title}</h3>
              {chapter.subtitle ? <p className="muted small" style={{ marginTop: 6 }}>{chapter.subtitle}</p> : null}
              {chapter.location ? <p className="timeline-place">{chapter.location}</p> : null}
              {chapter.description ? <p className="timeline-desc">{chapter.description}</p> : null}
              {chapter.photos?.length ? (
                <div className="timeline-photos">
                  {chapter.photos.slice(0, 6).map((photo, index) => (
                    <Img key={photo.id || index} mediaId={photo.mediaId} url={photo.url} alt={photo.caption || chapter.title} />
                  ))}
                </div>
              ) : null}
              {chapter.memoryIds?.length ? (
                <div className="row gap-16" style={{ marginTop: 16, flexWrap: 'wrap' }}>
                  {chapter.memoryIds.slice(0, 3).map((memoryId) => {
                    const memory = content.memories.find((item) => item.id === memoryId);
                    if (!memory) return null;
                    return (
                      <Link key={memoryId} className="text-link" to={`/memories/${memoryId}`}>
                        {memory.title} →
                      </Link>
                    );
                  })}
                </div>
              ) : null}
              {editing && chapter.auto ? <p className="muted tiny" style={{ marginTop: 10 }}>Generated from memories · switch to manual in section settings</p> : null}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export default JourneySection;
