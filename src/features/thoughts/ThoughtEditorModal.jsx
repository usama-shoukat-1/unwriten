import { Modal } from '../../components/common/Modal.jsx';
import { Button, TagInput, TextInput, Toggle } from '../../components/common/controls.jsx';
import { RichTextEditor } from '../editor/RichTextEditor.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { createThought } from '../../model/schema.js';
import { Img } from '../../components/common/Img.jsx';

export function ThoughtEditorModal({ thoughtId, onClose }) {
  const { draft, viewContent, updateCollection, upsertItem, removeItem, pickMedia } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const thought = content.thoughts.find((item) => item.id === thoughtId);
  if (!thought) return null;

  const patch = (changes) => updateCollection('thoughts', (list) => list.map((item) => (item.id === thoughtId ? { ...item, ...changes } : item)));

  const duplicate = () => {
    const copy = createThought({ ...thought, id: undefined, title: `${thought.title} (copy)` });
    upsertItem('thoughts', copy);
    onClose?.();
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${thought.title}”?`,
      message: 'This entry will be removed. A full backup can restore it later.',
      confirmLabel: 'Delete entry',
    });
    if (!ok) return;
    removeItem('thoughts', thought.id);
    onClose?.();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="large"
      eyebrow="Thought"
      title={thought.title || 'Untitled entry'}
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button variant="danger" size="sm" onClick={remove}>Delete entry</Button>
          <div className="row gap-8">
            <Button variant="ghost" onClick={duplicate}>Duplicate</Button>
            <Button variant="primary" onClick={onClose}>Done</Button>
          </div>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput label="Title" value={thought.title} onChange={(value) => patch({ title: value })} />
        <TextInput label="Subtitle" value={thought.subtitle || ''} onChange={(value) => patch({ subtitle: value })} placeholder="Optional italic subtitle" />
        <div className="form-grid-2">
          <TextInput label="Date" type="date" value={(thought.date || '').slice(0, 10)} onChange={(value) => patch({ date: value })} />
          <TextInput label="Category" value={thought.category || ''} onChange={(value) => patch({ category: value })} placeholder="Essay, note, letter…" />
        </div>
        <TagInput label="Tags" tags={thought.tags || []} onChange={(tags) => patch({ tags })} />
        <RichTextEditor label="Writing" value={thought.body} onChange={(value) => patch({ body: value })} minHeight={320} placeholder="Begin here…" />
        <Toggle label="Published" checked={thought.visible !== false} onChange={(visible) => patch({ visible })} />
      </div>

      <div className="editor-divider" />
      <div className="row-between">
        <h3 className="editor-subtitle">Attached photographs</h3>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const picked = await pickMedia({ multiple: true, title: 'Attach photographs' });
            if (picked?.length) patch({ photoIds: [...thought.photoIds, ...picked.map((item) => item.id)] });
          }}
        >
          + Add photographs
        </Button>
      </div>
      {thought.photoIds.length ? (
        <div className="attached-grid">
          {thought.photoIds.map((id, index) => (
            <div key={`${id}-${index}`} className="attached-item">
              <Img mediaId={id} alt="" ratio="1 / 1" />
              <button type="button" className="attached-remove" onClick={() => patch({ photoIds: thought.photoIds.filter((_, i) => i !== index) })} aria-label="Remove photograph">
                ×
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">Optional — photographs appear as an editorial cover and inline in the reading view.</p>
      )}
    </Modal>
  );
}

export default ThoughtEditorModal;
