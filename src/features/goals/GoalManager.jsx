import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';
import { sortedGoals } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { createTask, reorderTasks, setTaskCompleted, taskDueState, taskStats } from './taskOps.js';
import { TaskEditorModal } from './TaskEditorModal.jsx';

/**
 * The Archive panel for Someday: the same tasks as the page, in a plain list.
 * Ticking here writes the same records, so progress on the page matches.
 */
export function GoalManager() {
  const { draft, viewContent, update } = useEditor();
  const toast = useToast();
  const content = draft || viewContent;
  const [editing, setEditing] = useState(null);
  const tasks = sortedGoals(content.goals || []);
  const stats = taskStats(tasks);

  const write = (updater) => update((c) => ({ ...c, goals: updater(c.goals || []) }));

  const add = () => {
    const task = createTask('', tasks);
    write((list) => [...list, task]);
    setEditing(task.id);
  };

  const toggle = (task) => write((list) => list.map((item) => (item.id === task.id ? setTaskCompleted(item, !item.completed) : item)));

  const move = (id, direction) => {
    write(() => {
      const ordered = [...tasks];
      const index = ordered.findIndex((task) => task.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= ordered.length) return ordered;
      const [moved] = ordered.splice(index, 1);
      ordered.splice(target, 0, moved);
      return reorderTasks(ordered);
    });
  };

  const remove = (task) => {
    write((list) => list.filter((item) => item.id !== task.id));
    toast.info('Task deleted.', { action: { label: 'Undo', onClick: () => write((list) => [...list, task]) } });
  };

  const current = editing ? tasks.find((task) => task.id === editing) : null;

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Someday</h3>
          <p className="muted tiny">{stats.done} of {stats.total} done · {stats.percent}% complete</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New task</Button>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          title="Nothing on the list yet"
          message="Write down the things you still intend to do. Tick them on the page — the progress bar follows."
          action={<Button variant="outline" onClick={add}>Write the first task</Button>}
        />
      ) : (
        <ul className="manager-list">
          {tasks.map((task) => {
            const due = taskDueState(task);
            return (
              <li key={task.id} className={`manager-row ${task.completed ? 'is-done' : ''}`}>
                <button
                  type="button"
                  className={`manager-check ${task.completed ? 'is-checked' : ''}`}
                  role="checkbox"
                  aria-checked={Boolean(task.completed)}
                  aria-label={task.completed ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
                  onClick={() => toggle(task)}
                >
                  {task.completed ? '✓' : ''}
                </button>
                <span className="manager-info">
                  <span className="manager-title" style={{ textDecoration: task.completed ? 'line-through' : 'none' }}>
                    {task.title || 'Untitled task'}
                  </span>
                  <span className="muted tiny">
                    {task.targetDate ? `${due === 'overdue' ? 'Overdue · ' : 'Due '}${formatDate(task.targetDate)}` : 'No deadline'}
                    {task.description ? ` · ${task.description.slice(0, 60)}` : ''}
                  </span>
                </span>
                <span className="manager-actions">
                  <IconButton label="Move up" onClick={() => move(task.id, -1)}>↑</IconButton>
                  <IconButton label="Move down" onClick={() => move(task.id, 1)}>↓</IconButton>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(task.id)}>Edit</Button>
                  <IconButton label={`Delete “${task.title}”`} onClick={() => remove(task)}>×</IconButton>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {current ? (
        <TaskEditorModal
          task={current}
          onPatch={(changes) => write((list) => list.map((item) => (item.id === current.id ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item)))}
          onDelete={() => remove(current)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

export default GoalManager;
