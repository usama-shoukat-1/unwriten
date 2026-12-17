import { Editable } from '../common/Editable.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';

export function PageHeader({ section, meta = null, description = null }) {
  const { editing, patchSection } = useEditor();
  const patch = (key) => (value) => patchSection(section.id, { [key]: value }, { mergeKey: `${section.id}:page-${key}` });

  return (
    <header className="page-header">
      <div className="container">
        <div className="page-header-grid">
          <div>
            <Editable as="p" className="eyebrow eyebrow-accent" value={section.eyebrow} onChange={patch('eyebrow')} editing={editing} placeholder="Eyebrow" />
            <Editable as="h1" className="page-title" value={section.title} onChange={patch('title')} editing={editing} placeholder="Page title" />
            <Editable
              as="p"
              className="page-desc"
              value={description ?? section.description}
              onChange={patch('description')}
              editing={editing}
              multiline
              placeholder="A sentence about this page…"
            />
          </div>
          {meta ? <div className="page-header-meta">{meta}</div> : null}
        </div>
      </div>
    </header>
  );
}

export default PageHeader;
