import { Editable } from '../common/Editable.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';

/**
 * The masthead of a dedicated page (…/#/s/gallery).
 *
 * A focused page is the section's own page: this header carries the title,
 * intro and stats exactly once. The section body beneath it renders with
 * `hideHeader`, so it starts straight into its content instead of repeating the
 * eyebrow, title and introduction (which is what made the old pages show
 * "COLLECTION / Photographs" twice).
 *
 * `index` is the page's position in the site navigation ("02"), used as a quiet
 * editorial marker that separates a page from the same section on the home page.
 */
export function PageHeader({ section, meta = null, description = null, index = null }) {
  const { editing, patchSection } = useEditor();
  const patch = (key) => (value) => patchSection(section.id, { [key]: value }, { mergeKey: `${section.id}:page-${key}` });

  return (
    <header className="page-header">
      <div className="container">
        <div className="page-header-grid">
          <div className="page-header-copy">
            <div className="page-header-rail">
              {index ? <span className="page-index">{index}</span> : null}
              <Editable as="p" className="eyebrow eyebrow-accent" value={section.eyebrow} onChange={patch('eyebrow')} editing={editing} placeholder="Eyebrow" />
            </div>
            <Editable as="h1" className="page-title" value={section.title} onChange={patch('title')} editing={editing} placeholder="Page title" />
            {description === null && !section.description && !editing ? null : (
              <Editable
                as="p"
                className="page-desc"
                value={description ?? section.description}
                onChange={patch('description')}
                editing={editing}
                multiline
                placeholder="A sentence about this page…"
              />
            )}
          </div>
          {meta ? <div className="page-header-meta">{meta}</div> : null}
        </div>
      </div>
    </header>
  );
}

export default PageHeader;
