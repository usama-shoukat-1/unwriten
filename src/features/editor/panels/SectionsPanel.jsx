import { useState } from 'react';
import { Button, IconButton, Toggle } from '../../../components/common/controls.jsx';
import { useEditor } from '../../../state/EditorProvider.jsx';
import { useSortable } from '../../../lib/hooks.js';
import { SECTION_TYPES } from '../../../model/schema.js';
import { slugify } from '../../../lib/id.js';

export function SectionsPanel() {
  const { draft, reorderSections, shiftSection, duplicateSection, deleteSection, toggleSectionVisible, setSelectedSectionId, patchSection, setAddTarget } = useEditor();
  const sections = draft.sections;
  const sortable = useSortable({ items: sections, onReorder: reorderSections });
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="panel-stack">
      <section className="panel-block">
        <div className="row-between">
          <div>
            <h3 className="panel-title" style={{ margin: 0 }}>Sections</h3>
            <p className="muted tiny">Drag ⠿ to reorder. Each section is also a page.</p>
          </div>
          <Button size="sm" variant="primary" onClick={() => setAddTarget(sections.length)}>+ Add</Button>
        </div>

        <ul className="section-list">
          {sections.map((section) => (
            <li key={section.id} className={`section-list-item ${section.visible === false ? 'is-hidden' : ''}`} {...sortable.rowProps(section.id)}>
              <div className="section-list-row">
                <span className="manager-drag" {...sortable.handleProps(section.id)} title="Drag to reorder">⠿</span>
                <span className="section-list-copy">
                  <span className="section-list-title">{section.navLabel || section.title}</span>
                  <span className="muted tiny">{SECTION_TYPES[section.type]?.label}</span>
                </span>
                <span className="section-list-actions">
                  <IconButton label="Edit section" onClick={() => setSelectedSectionId(section.id)}>✎</IconButton>
                  <IconButton label="More options" onClick={() => setExpanded(expanded === section.id ? null : section.id)}>⋯</IconButton>
                </span>
              </div>

              {expanded === section.id ? (
                <div className="section-list-advanced">
                  <label className="tiny muted">Navigation label</label>
                  <input
                    className="input"
                    value={section.navLabel}
                    onChange={(event) => patchSection(section.id, { navLabel: event.target.value }, { mergeKey: `${section.id}-navlabel` })}
                  />
                  <label className="tiny muted">Page address (slug)</label>
                  <input
                    className="input mono"
                    value={section.slug}
                    onChange={(event) => patchSection(section.id, { slug: slugify(event.target.value) }, { mergeKey: `${section.id}-slug` })}
                  />
                  <Toggle label="Show in navigation" checked={section.showInNav} onChange={(showInNav) => patchSection(section.id, { showInNav })} />
                  <Toggle label="Show on home page" checked={section.showOnHome !== false} onChange={(showOnHome) => patchSection(section.id, { showOnHome })} />
                  <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                    <Button size="sm" variant="ghost" onClick={() => shiftSection(section.id, -1)}>Move up</Button>
                    <Button size="sm" variant="ghost" onClick={() => shiftSection(section.id, 1)}>Move down</Button>
                    <Button size="sm" variant="ghost" onClick={() => duplicateSection(section.id)}>Duplicate</Button>
                    <Button size="sm" variant="danger" onClick={() => deleteSection(section.id)}>Delete</Button>
                    <Button size="sm" variant="outline" onClick={() => setAddTarget(draft.sections.findIndex((item) => item.id === section.id) + 1)}>Add below</Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel-block">
        <h3 className="panel-title">Footer</h3>
        <p className="muted tiny">Edit the footer from the Footer tab.</p>
      </section>
    </div>
  );
}

export default SectionsPanel;
