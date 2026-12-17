import { Modal } from '../../components/common/Modal.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { SECTION_TYPES } from '../../model/schema.js';

const ORDER = ['blocks', 'quote', 'gallery', 'memories', 'journey', 'thoughts', 'someday', 'hero'];

export function AddSectionSheet() {
  const { addTarget, setAddTarget, addSection, draft } = useEditor();
  const open = addTarget !== null && addTarget !== undefined;
  const sections = draft?.sections || [];

  return (
    <Modal
      open={open}
      onClose={() => setAddTarget(null)}
      eyebrow="Add a section"
      title="What would you like to add?"
      description="Every section becomes a page of its own and appears in the navigation."
      size="medium"
    >
      <div className="add-section-grid">
        {ORDER.map((type) => {
          const meta = SECTION_TYPES[type];
          const duplicateHero = type === 'hero' && sections.some((section) => section.type === 'hero');
          return (
            <button
              key={type}
              type="button"
              className="add-section-card"
              disabled={duplicateHero}
              onClick={() => {
                const index = addTarget;
                addSection(type, index === null ? undefined : index);
              }}
            >
              <span className="add-section-icon" aria-hidden="true">
                {type === 'gallery' ? '▦' : type === 'memories' ? '❖' : type === 'thoughts' ? '✎' : type === 'journey' ? '⟶' : type === 'someday' ? '◌' : type === 'quote' ? '“' : type === 'hero' ? '☀' : '▤'}
              </span>
              <span className="add-section-label">{meta.label}</span>
              <span className="add-section-hint">{duplicateHero ? 'Only one hero per site' : meta.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="muted tiny" style={{ marginTop: 18 }}>
        Position: {addTarget === sections.length ? 'end of site' : `after ${sections[Math.max(0, (addTarget || 0) - 1)]?.title || 'start'}`}
      </p>
    </Modal>
  );
}

export default AddSectionSheet;
