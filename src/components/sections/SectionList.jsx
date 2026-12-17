import { SectionShell } from './SectionShell.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useSortable } from '../../lib/hooks.js';

export function SectionList({ sections, content, pageMode = false }) {
  const { editing, preview, reorderSections, setAddTarget } = useEditor();
  const sortable = useSortable({ items: sections, onReorder: reorderSections });

  if (!sections.length) {
    return (
      <div className="container" style={{ paddingBlock: 'calc(var(--section-pad) + 40px)' }}>
        <div className="empty-state">
          <h3 className="empty-title">This page has no sections yet</h3>
          <p className="empty-message">Enter Edit Mode and add a section to begin.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {sections.map((section) => (
        <SectionShell
          key={section.id}
          section={section}
          content={content}
          pageMode={pageMode}
          sortable={{ handle: sortable.handleProps(section.id), row: sortable.rowProps(section.id) }}
        />
      ))}
      {editing && !preview ? (
        <div className="container">
          <button type="button" className="section-add-tail" onClick={() => setAddTarget(sections.length)}>
            <span aria-hidden="true">+</span> Add a section
          </button>
        </div>
      ) : null}
    </>
  );
}

export default SectionList;
