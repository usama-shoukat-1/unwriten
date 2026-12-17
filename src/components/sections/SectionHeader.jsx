import { Editable } from '../common/Editable.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';

export function SectionHeader({ section, aside = null, centered = false, showEyebrow = true }) {
  const { editing, patchSection } = useEditor();
  const hasAny = editing || section.eyebrow || section.title || section.description;
  if (!hasAny) return null;

  const patch = (key) => (value) => patchSection(section.id, { [key]: value }, { mergeKey: `${section.id}:${key}` });

  return (
    <div className={`section-head ${aside ? 'has-aside' : ''} ${centered ? 'section-head-center' : ''}`}>
      <div className="section-head-copy">
        {showEyebrow ? (
          <Editable
            as="p"
            className="eyebrow"
            value={section.eyebrow}
            onChange={patch('eyebrow')}
            editing={editing}
            placeholder="Eyebrow label"
          />
        ) : null}
        <Editable
          as="h2"
          className="section-title"
          value={section.title}
          onChange={patch('title')}
          editing={editing}
          placeholder="Section heading"
        />
        <Editable
          as="p"
          className="section-desc"
          value={section.description}
          onChange={patch('description')}
          editing={editing}
          multiline
          placeholder="A short introduction for this section…"
        />
      </div>
      {aside ? <div className="section-aside">{aside}</div> : null}
    </div>
  );
}

/** Renders the header unless the section is being shown as a focused page. */
export function MaybeHeader({ show, ...props }) {
  if (show) return null;
  return <SectionHeader {...props} />;
}

export default SectionHeader;
