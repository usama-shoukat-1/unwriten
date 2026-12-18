import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { goalStats, sortedGoals } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { createNote, setNoteCompleted } from './goalOps.js';
import { GoalEditorModal } from './GoalEditorModal.jsx';

export function GoalManager() {
  const { draft, viewContent, update, upsertItem, updateCollection } = useEditor();
  const content = draft || viewContent;
  const [editing, setEditing] = useState(null);
  const goals = sortedGoals(content.goals || []);
  const stats = goalStats(content.goals || []);

  const add = () => {
    const note = createNote('', content.goals || []);
    upsertItem('goals', note);
    setEditing(note.id);
  };

  const toggle = (goal) =>
    updateCollection('goals', (list) => list.map((item) => (item.id === goal.id ? setNoteCompleted(item, !item.completed) : item)));

  const move = (id, direction) => {
    update((c) => {
      const ordered = sortedGoals(c.goals || []);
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
          <p className="muted tiny">{stats.done} of {stats.total} filed · {stats.percent}% of the list</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New note</Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          title="Nothing on the list yet"
          message="Write down the things you still intend to do. Tick them on the page and they file themselves under done."
          action={<Button variant="outline" onClick={add}>Write the first note</Button>}
        />
      ) : (
        <ul className="manager-list">
          {goals.map((goal) => (
            <li key={goal.id} className={`manager-row ${goal.completed ? 'is-done' : ''}`}>
              <span className="manager-info">
                <span className="manager-title" style={{ textDecoration: goal.completed ? 'line-through' : 'none' }}>{goal.title}</span>
                <span className="muted tiny">
                  {goal.category ? `${goal.category} · ` : ''}
                  {goal.priority !== 'normal' ? `${goal.priority} priority · ` : ''}
                  {goal.targetDate ? formatDate(goal.targetDate) : 'No target date'} · {goal.completed ? 'filed' : `${goal.progress || 0}%`}
                </span>
              </span>
              <span className="manager-actions">
                <IconButton label="Move up" onClick={() => move(goal.id, -1)}>↑</IconButton>
                <IconButton label="Move down" onClick={() => move(goal.id, 1)}>↓</IconButton>
                <Button size="sm" variant="ghost" onClick={() => setEditing(goal.id)}>Edit</Button>
                <IconButton label={goal.completed ? 'Move back onto the list' : 'File under done'} onClick={() => toggle(goal)}>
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
