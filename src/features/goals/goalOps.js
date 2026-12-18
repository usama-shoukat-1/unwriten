/**
 * The rules of the Someday notebook, in one place.
 *
 * A note is a goal. Ticking it files it under Done and keeps the progress it had
 * before, so unticking puts it back exactly as it was instead of resetting it.
 */
import { createGoal } from '../../model/schema.js';

export const goalProgress = (goal) => {
  if (!goal) return 0;
  if (goal.completed) return 100;
  const value = Number(goal.progress) || 0;
  return Math.max(0, Math.min(100, Math.round(value)));
};

/** Notes still to come, in the order they are written on the page. */
export const openNotes = (goals = []) => goals.filter((goal) => !goal.completed);

/** Filed notes, most recently filed first. */
export const filedNotes = (goals = []) =>
  goals
    .filter((goal) => goal.completed)
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));

export const lastFiledAt = (goals = []) => {
  const filed = filedNotes(goals);
  return filed[0]?.completedAt || null;
};

export const nextGoalOrder = (goals = []) =>
  goals.reduce((max, goal) => Math.max(max, Number(goal.order) || 0), 0) + 1;

/** A blank line in the notebook, appended after everything already written. */
export function createNote(title, goals = [], overrides = {}) {
  const text = String(title ?? '').trim();
  return createGoal({
    title: text || 'Untitled note',
    order: nextGoalOrder(goals),
    ...overrides,
  });
}

/**
 * Tick or untick a note. The progress it had before being filed is remembered so
 * unticking restores it (an earlier version left every reopened note at 100%).
 */
export function setNoteCompleted(goal, completed, now = new Date().toISOString()) {
  if (!goal) return goal;
  if (completed) {
    return {
      ...goal,
      completed: true,
      completedAt: now,
      progressBeforeDone: goalProgress(goal),
      progress: 100,
    };
  }
  const restored = Number.isFinite(goal.progressBeforeDone) ? goal.progressBeforeDone : Math.min(goalProgress(goal), 90);
  return {
    ...goal,
    completed: false,
    completedAt: null,
    progress: Math.max(0, Math.min(100, restored)),
  };
}

export const isPartial = (goal) => {
  const value = goalProgress(goal);
  return !goal?.completed && value > 0 && value < 100;
};

export default {
  goalProgress,
  openNotes,
  filedNotes,
  lastFiledAt,
  nextGoalOrder,
  createNote,
  setNoteCompleted,
  isPartial,
};
