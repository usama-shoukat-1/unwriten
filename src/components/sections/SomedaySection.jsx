import { useEffect, useMemo, useRef, useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { Editable } from '../common/Editable.jsx';
import { Button, IconButton } from '../common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';
import { goalStats, sortedGoals } from '../../model/selectors.js';
import { formatCount, formatDate, truncate } from '../../lib/format.js';
import { createNote, filedNotes, goalProgress, isPartial, lastFiledAt, setNoteCompleted } from '../../features/goals/goalOps.js';
import { GoalEditorModal } from '../../features/goals/GoalEditorModal.jsx';

/**
 * Someday as a notebook: one line per intention, written on the page, ticked in
 * ink. Ticking files the note under Done; the toast offers the eraser.
 */
export function SomedaySection({ section, content, hideHeader = false }) {
  const { editing, updateCollection, upsertItem, removeItem, openManager } = useEditor();
  const toast = useToast();
  const [doneOpen, setDoneOpen] = useState(true);
  const [filing, setFiling] = useState([]);
  const [draft, setDraft] = useState('');
  const [openNote, setOpenNote] = useState(null);
  const addRef = useRef(null);
  const timers = useRef(new Map());

  const goals = useMemo(() => content.goals || [], [content.goals]);
  const stats = goalStats(goals);
  const showProgress = section.content?.showProgress !== false;
  const showCompleted = section.content?.showCompleted !== false;
  const open = sortedGoals(goals).filter((goal) => !goal.completed);
  const done = filedNotes(goals);
  const lastFiled = lastFiledAt(goals);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
    },
    [],
  );

  const setCompleted = (goal, completed) =>
    updateCollection('goals', (list) => list.map((item) => (item.id === goal.id ? setNoteCompleted(item, completed) : item)));

  const unfiling = (id) => setFiling((ids) => ids.filter((entry) => entry !== id));

  const undoFiled = (goal) => {
    const pending = timers.current.get(goal.id);
    if (pending) {
      window.clearTimeout(pending);
      timers.current.delete(goal.id);
      unfiling(goal.id);
    }
    setCompleted(goal, false);
  };

  /* Tick, watch the ink draw, then file the note away. Several notes can be
     ticked in a row: each waits for its own moment. */
  const fileAway = (goal) => {
    if (timers.current.has(goal.id)) return;
    setFiling((ids) => [...ids, goal.id]);
    const timer = window.setTimeout(() => {
      timers.current.delete(goal.id);
      setCompleted(goal, true);
      setDoneOpen(true);
      unfiling(goal.id);
      toast.info(`${truncate(goal.title || 'Note', 42)} filed under done.`, {
        action: { label: 'Undo', onClick: () => undoFiled(goal) },
        timeout: 6500,
      });
    }, 460);
    timers.current.set(goal.id, timer);
  };

  const addNote = (event) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title) {
      addRef.current?.focus();
      return;
    }
    upsertItem('goals', createNote(title, goals));
    setDraft('');
    window.requestAnimationFrame(() => addRef.current?.focus());
    toast.success('Written into the notebook.', { timeout: 2400 });
  };

  const renameNote = (goal, title) =>
    updateCollection('goals', (list) => list.map((item) => (item.id === goal.id ? { ...item, title } : item)));

  const removeNote = (goal) => {
    removeItem('goals', goal.id);
    toast.info(`${truncate(goal.title, 42)} torn out.`, {
      action: { label: 'Undo', onClick: () => upsertItem('goals', goal) },
      timeout: 6500,
    });
  };

  return (
    <>
      <MaybeHeader show={hideHeader} section={section} />

      <div className={`someday-notebook ${editing ? 'is-editing' : ''}`}>
        <header className="someday-head">
          <div className="someday-head-copy">
            <span className="someday-label">Open list</span>
            <span className="someday-count">{formatCount(open.length, 'note')}</span>
          </div>
          {stats.total && showProgress ? (
            <div className="someday-meter" aria-label={`${stats.done} of ${stats.total} filed under done`}>
              <span className="someday-meter-track">
                <span className="someday-meter-fill" style={{ width: `${stats.percent}%` }} />
              </span>
              <span className="someday-meter-label">{stats.done} of {stats.total} filed</span>
            </div>
          ) : null}
        </header>

        {open.length ? (
          <ol className="someday-lines">
            {open.map((goal, index) => (
              <NoteLine
                key={goal.id}
                goal={goal}
                number={index + 1}
                reveal={index * 45}
                editing={editing}
                filing={filing.includes(goal.id)}
                showProgress={showProgress}
                onTick={fileAway}
                onReopen={(item) => setCompleted(item, false)}
                onEdit={(item) => setOpenNote(item.id)}
                onRemove={removeNote}
                onTitle={renameNote}
              />
            ))}
          </ol>
        ) : (
          <p className="someday-blank">
            {editing
              ? 'Nothing on the list. The next line is yours.'
              : stats.total
                ? 'Everything on the list has been done.'
                : 'Nothing on the list yet.'}
          </p>
        )}

        {editing ? (
          <>
            <form className="someday-add" onSubmit={addNote}>
              <span className="someday-add-plus" aria-hidden="true">+</span>
              <input
                ref={addRef}
                className="someday-add-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write down something you want to do…"
                aria-label="Add a note to Someday"
                autoComplete="off"
              />
              <Button type="submit" size="sm" variant="ghost" disabled={!draft.trim()}>Add note</Button>
            </form>
            <p className="someday-add-hint">
              Enter writes it onto the list. Tick the box and it files itself under Done.{' '}
              <button type="button" className="text-link" onClick={() => openManager('goals')}>Full notes</button>
            </p>
          </>
        ) : null}

        {showCompleted && done.length ? (
          <section className={`someday-done ${doneOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              className="someday-done-head"
              onClick={() => setDoneOpen((value) => !value)}
              aria-expanded={doneOpen}
            >
              <span className="someday-done-title">Done</span>
              <span className="someday-done-count">{done.length}</span>
              <span className="someday-done-rule" aria-hidden="true" />
              <span className="someday-done-caret" aria-hidden="true">{doneOpen ? '–' : '+'}</span>
            </button>
            {doneOpen ? (
              <ol className="someday-lines is-done">
                {done.map((goal) => (
                  <NoteLine
                    key={goal.id}
                    goal={goal}
                    number={null}
                    editing={editing}
                    filing={false}
                    showProgress={false}
                    onTick={fileAway}
                    onReopen={(item) => setCompleted(item, false)}
                    onEdit={(item) => setOpenNote(item.id)}
                    onRemove={removeNote}
                    onTitle={renameNote}
                  />
                ))}
              </ol>
            ) : null}
          </section>
        ) : null}

        <footer className="someday-foot">
          <span>{lastFiled ? `Last filed · ${formatDate(lastFiled)}` : 'Nothing filed yet'}</span>
          <span className="someday-foot-note">{editing ? 'Saved with the page' : 'Kept in pencil'}</span>
        </footer>
      </div>

      {openNote ? <GoalEditorModal goalId={openNote} onClose={() => setOpenNote(null)} /> : null}
    </>
  );
}

function NoteLine({ goal, number, editing, filing, showProgress, reveal = 0, onTick, onReopen, onEdit, onRemove, onTitle }) {
  const progress = goalProgress(goal);
  const done = Boolean(goal.completed);
  const meta = [];

  if (goal.category) meta.push(<span key="category" className="someday-tag">{goal.category}</span>);
  if (done && goal.completedAt) meta.push(<span key="filed">Filed {formatDate(goal.completedAt)}</span>);
  if (!done && goal.targetDate) meta.push(<span key="target">By {formatDate(goal.targetDate)}</span>);
  if (!done && isPartial(goal)) meta.push(<span key="pct">{progress}%</span>);
  if (!done && goal.priority === 'high') meta.push(<span key="priority">High priority</span>);

  return (
    <li
      className={`someday-line ${done ? 'is-done' : ''} ${filing ? 'is-filing' : ''} ${number === null ? 'is-filed' : ''}`}
      style={{ '--reveal-delay': `${reveal}ms` }}
    >
      <span className="someday-number" aria-hidden="true">{number === null ? '—' : String(number).padStart(2, '0')}</span>

      {editing ? (
        <button
          type="button"
          className={`someday-box ${done ? 'is-checked' : ''}`}
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Move “${goal.title}” back onto the list` : `File “${goal.title}” under done`}
          onClick={() => (done ? onReopen(goal) : onTick(goal))}
        >
          <Tick checked={done} />
        </button>
      ) : (
        <span className={`someday-box is-static ${done ? 'is-checked' : ''}`} aria-hidden="true">
          <Tick checked={done} />
        </span>
      )}

      <span className="someday-body">
        <span className="someday-title-row">
          <Editable
            as="span"
            className={`someday-title ${done ? 'is-struck' : ''}`}
            value={goal.title}
            editing={editing}
            placeholder="Untitled note"
            onChange={(title) => onTitle(goal, title)}
          />
          {done ? <span className="someday-stamp" aria-hidden="true">done</span> : null}
        </span>
        {goal.description ? <span className="someday-desc">{goal.description}</span> : null}
        {meta.length ? <span className="someday-meta">{meta}</span> : null}
        {showProgress && !done && progress > 0 ? (
          <span className="someday-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </span>
        ) : null}
      </span>

      {editing ? (
        <span className="someday-tools">
          <IconButton label={`Edit the whole note for “${goal.title}”`} onClick={() => onEdit(goal)}>⋯</IconButton>
          <IconButton label={`Delete “${goal.title}”`} onClick={() => onRemove(goal)}>×</IconButton>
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
