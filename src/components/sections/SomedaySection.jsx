import { useMemo, useRef, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Button, IconButton } from '../common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../common/ConfirmProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { sortedGoals } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { createTask, reorderTasks, setTaskCompleted, taskDueState, taskStats } from '../../features/goals/taskOps.js';
import { TaskEditorModal } from '../../features/goals/TaskEditorModal.jsx';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

/**
 * SOMEDAY — the task list.
 *
 * Every task is its own record: a title, optional notes, an optional deadline
 * and a completion flag. Any number of tasks is fine. Progress is computed from
 * the records on every render — 0% when the list is empty, 100% when every task
 * is done — and ticking a box updates it at once, because the change is written
 * straight to the saved archive.
 *
 * Tasks are never split into two lists: a completed task stays in place, struck
 * through, so the order remains the owner's and drag-and-drop keeps working.
 */
export function SomedaySection({ section, content, hideHeader = false }) {
  const { editing, canEdit, commitLive, openManager } = useEditor();
  const confirm = useConfirm();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [editingTask, setEditingTask] = useState(null);
  const addRef = useRef(null);

  const tasks = useMemo(() => sortedGoals(content.goals || []), [content]);
  const stats = taskStats(tasks);
  const showProgress = section.content?.showProgress !== false;
  const showNotes = section.content?.showNotes !== false;
  const showDeadlines = section.content?.showDeadlines !== false;
  const canTouch = editing || canEdit;

  const write = (updater) => commitLive((c) => ({ ...c, goals: updater(c.goals || []) }));

  const sortable = useSortable({
    items: tasks,
    onReorder: (next) => write(() => reorderTasks(next)),
  });

  const toggle = (task) => {
    const next = !task.completed;
    write((list) => list.map((item) => (item.id === task.id ? setTaskCompleted(item, next) : item)));
  };

  const addTask = (event) => {
    event?.preventDefault?.();
    const title = draft.trim();
    if (!title) {
      addRef.current?.focus();
      return;
    }
    const task = createTask(title, tasks);
    setDraft('');
    write((list) => [...list, task]);
    toast.success('Task added to Someday.');
    window.requestAnimationFrame(() => addRef.current?.focus());
  };

  const patchTask = (taskId, changes) => {
    write((list) => list.map((item) => (item.id === taskId ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item)));
  };

  const removeTask = async (task) => {
    const ok = await confirm({
      title: 'Delete this task?',
      message: `“${task.title}” is removed from Someday.`,
      confirmLabel: 'Delete task',
    });
    if (!ok) return;
    const index = tasks.findIndex((item) => item.id === task.id);
    write((list) => list.filter((item) => item.id !== task.id));
    toast.info('Task deleted.', {
      action: {
        label: 'Undo',
        onClick: () =>
          write((list) => {
            const next = [...list];
            next.splice(Math.min(index < 0 ? next.length : index, next.length), 0, task);
            return reorderTasks(next);
          }),
      },
    });
  };

  const current = editingTask ? tasks.find((task) => task.id === editingTask) : null;

  return (
    <>
      <MaybeHeader
        show={hideHeader}
        section={section}
        aside={
          <div className="row gap-12 someday-head-aside">
            <span className="count-pill">{stats.done} of {stats.total} done</span>
            {editing ? (
              <Button size="sm" variant="ghost" onClick={() => openManager('goals')}>
                Full list
              </Button>
            ) : null}
          </div>
        }
      />

      <div className={`someday-notebook ${canTouch ? 'is-editing' : ''}`}>
        <header className="someday-head">
          <div className="someday-head-copy">
            <span className="someday-label">Someday</span>
            <span className="someday-percent" aria-hidden="true">{stats.percent}%</span>
            <span className="someday-count">
              {stats.done} of {stats.total} done{stats.open ? ` · ${stats.open} open` : ''}
            </span>
          </div>

          {showProgress ? (
            <div className="someday-meter">
              <span
                className="someday-meter-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={stats.percent}
                aria-label="Someday progress"
              >
                <span className="someday-meter-fill" style={{ width: `${stats.percent}%` }} />
              </span>
              <span className="someday-meter-label">{stats.percent}% complete</span>
            </div>
          ) : null}
        </header>

        {tasks.length === 0 ? (
          <SectionEmpty
            eyebrow=""
            title="Nothing on the list yet."
            message={canTouch ? 'Write the first thing you want to do someday. Tick it when it is done — the bar fills as you go.' : 'The list is empty for now.'}
          />
        ) : (
          <ol className="someday-lines is-tasks">
            {tasks.map((task, index) => (
              <TaskLine
                key={task.id}
                task={task}
                number={index + 1}
                reveal={Math.min(index, 12) * 35}
                canTouch={canTouch}
                showNotes={showNotes}
                showDeadlines={showDeadlines}
                dragId={sortable.dragId}
                overId={sortable.overId}
                rowProps={sortable.rowProps(task.id)}
                handleProps={sortable.handleProps(task.id)}
                onToggle={() => toggle(task)}
                onEdit={() => setEditingTask(task.id)}
                onRemove={() => removeTask(task)}
              />
            ))}
          </ol>
        )}

        {canTouch ? (
          <>
            <form className="someday-add" onSubmit={addTask}>
              <span className="someday-add-plus" aria-hidden="true">+</span>
              <input
                ref={addRef}
                className="someday-add-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write down something you want to do…"
                aria-label="Add a task to Someday"
                autoComplete="off"
              />
              <Button type="submit" size="sm" variant="ghost" disabled={!draft.trim()}>Add task</Button>
            </form>
            <p className="someday-add-hint">
              Enter adds the task. Click a task to open its notes and deadline; drag the handle to reorder.
            </p>
          </>
        ) : null}

        <footer className="someday-foot">
          <span>{stats.total ? `${stats.done} done · ${stats.open} to go` : 'No tasks yet'}</span>
          <span className="someday-foot-note">{editing ? 'Saved with the page' : canEdit ? 'Saved as you tick' : 'Read only'}</span>
        </footer>
      </div>

      {current ? (
        <TaskEditorModal
          task={current}
          onPatch={(changes) => patchTask(current.id, changes)}
          onDelete={() => removeTask(current)}
          onClose={() => setEditingTask(null)}
        />
      ) : null}
    </>
  );
}

function TaskLine({ task, number, canTouch, showNotes, showDeadlines, reveal = 0, dragId, overId, rowProps, handleProps, onToggle, onEdit, onRemove }) {
  const done = Boolean(task.completed);
  const due = taskDueState(task);
  const dueLabel =
    due === 'overdue' ? `Overdue · ${formatDate(task.targetDate)}`
      : due === 'today' ? 'Due today'
        : due === 'soon' ? `Due ${formatDate(task.targetDate)}`
          : due === 'later' ? `By ${formatDate(task.targetDate)}`
            : '';

  return (
    <li
      className={`someday-line is-task ${done ? 'is-done' : ''} ${dragId === task.id ? 'is-dragging' : ''} ${overId === task.id ? 'is-over' : ''}`}
      style={{ '--reveal-delay': `${reveal}ms` }}
      {...(canTouch ? rowProps : {})}
    >
      <span className="someday-number" aria-hidden="true">{String(number).padStart(2, '0')}</span>

      {canTouch ? (
        <span className="someday-grip" {...handleProps} title="Drag to reorder" role="button" tabIndex={0} aria-label="Drag to reorder">
          ⠿
        </span>
      ) : null}

      <button
        type="button"
        className={`someday-box ${done ? 'is-checked' : ''}`}
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
        disabled={!canTouch}
        onClick={onToggle}
      >
        <Tick checked={done} />
      </button>

      <span className="someday-body">
        <span className="someday-title-row">
          {canTouch ? (
            <button type="button" className={`someday-title is-button ${done ? 'is-struck' : ''}`} onClick={onEdit}>
              {task.title || 'Untitled task'}
            </button>
          ) : (
            <span className={`someday-title ${done ? 'is-struck' : ''}`}>{task.title || 'Untitled task'}</span>
          )}
          {done ? <span className="someday-stamp" aria-hidden="true">done</span> : null}
        </span>

        {showNotes && task.description ? <span className="someday-desc">{task.description}</span> : null}

        {showDeadlines && dueLabel ? (
          <span className="someday-meta"><span className={`someday-due is-${due}`}>{dueLabel}</span></span>
        ) : null}
      </span>

      {canTouch ? (
        <span className="someday-tools">
          <IconButton label={`Edit “${task.title}”`} onClick={onEdit}>✎</IconButton>
          <IconButton label={`Delete “${task.title}”`} onClick={onRemove}>×</IconButton>
        </span>
      ) : null}
    </li>
  );
}

function Tick({ checked }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4.6 10.6 8.2 14.1 15.4 5.9" className={checked ? 'someday-tick is-drawn' : 'someday-tick'} />
    </svg>
  );
}

export default SomedaySection;
