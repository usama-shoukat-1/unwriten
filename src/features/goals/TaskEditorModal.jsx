import { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { taskDueState } from './taskOps.js';
import { formatDate } from '../../lib/format.js';

/**
 * One Someday task, opened for editing. It writes through the same function the
 * row uses, so it works with or without Edit Mode.
 */
export function TaskEditorModal({ task, onPatch, onDelete, onClose }) {
  const confirm = useConfirm();
  const [title, setTitle] = useState(task.title || '');
  const [notes, setNotes] = useState(task.description || '');
  const [deadline, setDeadline] = useState((task.targetDate || '').slice(0, 10));
  const [completed, setCompleted] = useState(Boolean(task.completed));

  const due = taskDueState({ ...task, targetDate: deadline, completed });

  const save = () => {
    onPatch({
      title: title.trim() || 'Untitled task',
      description: notes,
      targetDate: deadline,
      completed,
      completedAt: completed ? (task.completedAt || new Date().toISOString()) : null,
      progress: completed ? 100 : 0,
    });
    onClose?.();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="small"
      eyebrow="Someday · task"
      title="The task"
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              const ok = await confirm({ title: 'Delete this task?', confirmLabel: 'Delete' });
              if (!ok) return;
              onDelete?.();
              onClose?.();
            }}
          >
            Delete task
          </Button>
          <div className="row gap-8">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={save}>Save task</Button>
          </div>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput
          label="Task"
          value={title}
          onChange={setTitle}
          placeholder="What needs doing?"
          onKeyDown={(event) => {
            if (event.key === 'Enter') save();
          }}
        />
        <TextArea label="Notes" rows={4} value={notes} onChange={setNotes} placeholder="Anything worth remembering about this task." />
        <TextInput label="Deadline" type="date" value={deadline} onChange={setDeadline} />
        {deadline ? (
          <p className={`task-due-note is-${due}`}>
            {formatDate(deadline)}
            {due === 'overdue' ? ' — overdue' : due === 'today' ? ' — due today' : due === 'soon' ? ' — due soon' : ''}
          </p>
        ) : null}
        <Toggle label="Done" checked={completed} onChange={setCompleted} />
      </div>
    </Modal>
  );
}

export default TaskEditorModal;
