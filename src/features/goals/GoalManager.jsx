import { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, EmptyState, IconButton, Select, Slider, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { createGoal } from '../../model/schema.js';
import { goalStats, sortedGoals } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';

function GoalEditorModal({ goalId, onClose }) {
  const { draft, viewContent, updateCollection, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const goal = content.goals.find((item) => item.id === goalId);
  if (!goal) return null;
  const patch = (changes) => updateCollection('goals', (list) => list.map((item) => (item.id === goalId ? { ...item, ...changes } : item)));

  return (
    <Modal
      open
      onClose={onClose}
      size="small"
      eyebrow="Someday"
      title="Edit goal"
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              const ok = await confirm({ title: 'Delete this goal?', confirmLabel: 'Delete' });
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
        <TextInput label="Goal" value={goal.title} onChange={(title) => patch({ title })} />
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
        <Slider label="Progress" value={goal.progress || 0} min={0} max={100} step={5} suffix="%" onChange={(progress) => patch({ progress })} />
        <Toggle label="Completed" checked={goal.completed} onChange={(completed) => patch({ completed, completedAt: completed ? new Date().toISOString() : null, progress: completed ? 100 : goal.progress })} />
      </div>
    </Modal>
  );
}

export function GoalManager() {
  const { draft, viewContent, update, upsertItem, updateCollection } = useEditor();
  const content = draft || viewContent;
  const [editing, setEditing] = useState(null);
  const goals = sortedGoals(content.goals);
  const stats = goalStats(content.goals);

  const add = () => {
    const goal = createGoal({ title: 'Something to do someday', order: goals.length });
    upsertItem('goals', goal);
    setEditing(goal.id);
  };

  const move = (id, direction) => {
    update((c) => {
      const ordered = sortedGoals(c.goals);
      const index = ordered.findIndex((goal) => goal.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= ordered.length) return c;
      const [moved] = ordered.splice(index, 1);
      ordered.splice(target, 0, moved);
      const withOrder = ordered.map((goal, i) => ({ ...goal, order: i }));
      return { ...c, goals: withOrder };
    });
  };

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Someday</h3>
          <p className="muted tiny">{stats.done} of {stats.total} complete · {stats.percent}%</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New goal</Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState title="No goals yet" message="Keep a list of things you still intend to do." action={<Button variant="outline" onClick={add}>Add a goal</Button>} />
      ) : (
        <ul className="manager-list">
          {goals.map((goal) => (
            <li key={goal.id} className={`manager-row ${goal.completed ? 'is-done' : ''}`}>
              <span className="manager-info">
                <span className="manager-title" style={{ textDecoration: goal.completed ? 'line-through' : 'none' }}>{goal.title}</span>
                <span className="muted tiny">
                  {goal.category ? `${goal.category} · ` : ''}
                  {goal.priority !== 'normal' ? `${goal.priority} priority · ` : ''}
                  {goal.targetDate ? formatDate(goal.targetDate) : 'No target date'} · {goal.completed ? 'done' : `${goal.progress || 0}%`}
                </span>
              </span>
              <span className="manager-actions">
                <IconButton label="Move up" onClick={() => move(goal.id, -1)}>↑</IconButton>
                <IconButton label="Move down" onClick={() => move(goal.id, 1)}>↓</IconButton>
                <Button size="sm" variant="ghost" onClick={() => setEditing(goal.id)}>Edit</Button>
                <IconButton
                  label={goal.completed ? 'Mark not done' : 'Mark done'}
                  onClick={() =>
                    updateCollection('goals', (list) =>
                      list.map((item) => (item.id === goal.id ? { ...item, completed: !item.completed, completedAt: !item.completed ? new Date().toISOString() : null, progress: !item.completed ? 100 : item.progress } : item)),
                    )
                  }
                >
                  {goal.completed ? '↺' : '✓'}
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing ? <GoalEditorModal goalId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export default GoalManager;
