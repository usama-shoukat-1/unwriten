/**
 * The rules of the Someday task list, in one place.
 *
 * A task is a record with an id, a title, optional notes, an optional deadline
 * and a completion flag. It never stores a percentage: progress is always
 * computed from how many tasks are done (see `taskStats`).
 */
import { createGoal } from '../../model/schema.js';

export const taskStats = (tasks = []) => {
  const total = tasks.length;
  const done = tasks.filter((task) => task.completed).length;
  return { total, done, open: total - done, percent: total ? Math.round((done / total) * 100) : 0 };
};

export const nextTaskOrder = (tasks = []) =>
  tasks.reduce((max, task) => Math.max(max, Number(task.order) || 0), 0) + 1;

/** A new task, appended after everything already on the list. */
export function createTask(title, tasks = [], overrides = {}) {
  const text = String(title ?? '').trim();
  return createGoal({
    title: text || 'Untitled task',
    description: '',
    targetDate: '',
    order: nextTaskOrder(tasks),
    progress: 0,
    ...overrides,
  });
}

/** Tick or untick a task. The timestamp is what the list prints. */
export function setTaskCompleted(task, completed, now = new Date().toISOString()) {
  if (!task) return task;
  return {
    ...task,
    completed: Boolean(completed),
    completedAt: completed ? now : null,
    progress: completed ? 100 : 0,
  };
}

export const toggleTask = (task, now) => setTaskCompleted(task, !task?.completed, now);

/** Rewriting `order` keeps drag-and-drop stable and survives a reload. */
export const reorderTasks = (tasks = []) => tasks.map((task, index) => ({ ...task, order: index }));

const startOfDay = (value) => {
  const date = value ? new Date(`${String(value).slice(0, 10)}T00:00:00`) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/**
 * Where a deadline stands today — used only to colour the line, never to change
 * the task itself. 'overdue' | 'today' | 'soon' | 'later' | 'none'.
 */
export function taskDueState(task, now = new Date()) {
  const due = startOfDay(task?.targetDate);
  if (!due) return 'none';
  if (task?.completed) return 'done';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due - today) / 86400000);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 7) return 'soon';
  return 'later';
}

export default { taskStats, nextTaskOrder, createTask, setTaskCompleted, toggleTask, reorderTasks, taskDueState };
