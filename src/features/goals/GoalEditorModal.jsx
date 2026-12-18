import { Modal } from '../../components/common/Modal.jsx';
import { Button, Select, Slider, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { setNoteCompleted } from './goalOps.js';

/** The full note, for the details that do not belong on the page itself. */
export function GoalEditorModal({ goalId, onClose }) {
  const { draft, viewContent, updateCollection, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const goal = (content.goals || []).find((item) => item.id === goalId);
  if (!goal) return null;

  const patch = (changes) =>
    updateCollection('goals', (list) => list.map((item) => (item.id === goalId ? { ...item, ...changes } : item)));

  return (
    <Modal
      open
      onClose={onClose}
      size="small"
      eyebrow="Someday · note"
      title="The whole note"
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              const ok = await confirm({ title: 'Delete this note?', confirmLabel: 'Delete' });
              if (!ok) return;
              removeItem('goals', goal.id);
              onClose();
            }}
          >
            Delete
          </Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput label="Note" value={goal.title} onChange={(title) => patch({ title })} />
        <TextArea label="Why it matters" value={goal.description} onChange={(description) => patch({ description })} rows={3} />
        <div className="form-grid-2">
          <TextInput label="Category" value={goal.category || ''} onChange={(category) => patch({ category })} placeholder="Travel, craft, health…" />
          <TextInput label="Target date" type="date" value={(goal.targetDate || '').slice(0, 10)} onChange={(targetDate) => patch({ targetDate })} />
        </div>
        <Select
          label="Priority"
          value={goal.priority || 'normal'}
          onChange={(priority) => patch({ priority })}
          options={[
            { value: 'high', label: 'High' },
            { value: 'normal', label: 'Normal' },
            { value: 'low', label: 'Low' },
          ]}
        />
        <Slider
          label="How far along"
          value={goal.completed ? 100 : goal.progress || 0}
          min={0}
          max={100}
          step={5}
          suffix="%"
          onChange={(progress) => patch({ progress: goal.completed ? 100 : Math.min(100, progress) })}
        />
        <Toggle
          label="Filed under done"
          checked={goal.completed}
          onChange={(completed) =>
            updateCollection('goals', (list) => list.map((item) => (item.id === goalId ? setNoteCompleted(item, completed) : item)))
          }
        />
      </div>
    </Modal>
  );
}

export default GoalEditorModal;
