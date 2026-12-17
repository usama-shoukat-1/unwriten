import { useState } from 'react';
import { MaybeHeader } from './SectionHeader.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { goalStats, sortedGoals } from '../../model/selectors.js';
import { formatDate } from '../../lib/format.js';
import { SectionEmpty } from '../common/SectionEmpty.jsx';

export function SomedaySection({ section, content, hideHeader = false }) {
  const { editing, updateCollection, openManager } = useEditor();
  const [filter, setFilter] = useState('all');
  const variant = section.content.variant || 'list';
  const showProgress = section.content.showProgress !== false;
  const showCompleted = section.content.showCompleted !== false;

  const goals = sortedGoals(content.goals || []);
  const stats = goalStats(content.goals || []);
  const filtered = goals.filter((goal) => (filter === 'open' ? !goal.completed : filter === 'done' ? goal.completed : true));

  const toggle = (goal) => {
    if (!editing) return;
    updateCollection('goals', (list) =>
      list.map((item) =>
        item.id === goal.id
          ? { ...item, completed: !item.completed, completedAt: !item.completed ? new Date().toISOString() : null, progress: !item.completed ? 100 : Math.min(item.progress || 0, 90) }
          : item,
      ),
    );
  };

  return (
    <>
      <MaybeHeader show={hideHeader}
        section={section}
        aside={
          stats.total ? (
            <div className="row gap-12">
              <span className="count-pill">{stats.done}/{stats.total} done</span>
              {showProgress ? (
                <span className="goal-ring" style={{ '--pct': `${stats.percent}%` }} aria-label={`${stats.percent}% of goals complete`}>
                  {stats.percent}%
                </span>
              ) : null}
            </div>
          ) : null
        }
      />

      {stats.total ? (
        <div className="filter-bar">
          {[
            { id: 'all', label: `All · ${stats.total}` },
            { id: 'open', label: `Someday · ${stats.open}` },
            { id: 'done', label: `Done · ${stats.done}` },
          ].map((tab) => (
            <button key={tab.id} type="button" className={`chip ${filter === tab.id ? 'is-active' : ''}`} onClick={() => setFilter(tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        stats.total === 0 ? (
          <SectionEmpty
            eyebrow="Someday"
            title="Nothing on the list yet."
            message="The things you still intend to do — with a target date, a priority and a little visible progress."
            action={
              editing ? (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => openManager('goals')}>
                  Add the first goal
                </button>
              ) : null
            }
            hint={editing ? 'Completion is tracked here; completed goals stay, folded away.' : null}
          />
        ) : (
          <div className="section-empty">
            Nothing in this view.{' '}
            <button type="button" className="text-link" onClick={() => setFilter('all')}>
              Show everything
            </button>
          </div>
        )
      ) : variant === 'cards' ? (
        <div className="goal-cards">
          {filtered.map((goal, index) => (
            <article key={goal.id} className={`goal-card ${goal.completed ? 'is-done' : ''}`} style={{ '--reveal-delay': `${Math.min(index, 8) * 55}ms` }}>
              <div className="row-between">
                <span className={`priority-dot priority-${goal.priority || 'normal'}`} aria-label={`${goal.priority || 'normal'} priority`} />
                {editing ? (
                  <button type="button" className="goal-check" onClick={() => toggle(goal)} aria-pressed={goal.completed} aria-label={goal.completed ? 'Mark as not done' : 'Mark as done'}>
                    {goal.completed ? '✓' : ''}
                  </button>
                ) : (
                  <span className="goal-check" aria-hidden="true">{goal.completed ? '✓' : ''}</span>
                )}
              </div>
              <h3 className="goal-title" style={{ textDecoration: goal.completed ? 'line-through' : 'none' }}>{goal.title}</h3>
              {goal.description ? <p className="goal-desc">{goal.description}</p> : null}
              <div className="goal-meta">
                {goal.category ? <span>{goal.category}</span> : null}
                {goal.targetDate ? <span>{formatDate(goal.targetDate)}</span> : null}
              </div>
              {showProgress && !goal.completed ? <Progress goal={goal} /> : null}
            </article>
          ))}
        </div>
      ) : (
        <div className="goal-list">
          {filtered
            .filter((goal) => showCompleted || !goal.completed)
            .map((goal) => (
              <article key={goal.id} className={`goal-item ${goal.completed ? 'is-done' : ''}`}>
                {editing ? (
                  <button
                    type="button"
                    className="goal-check"
                    onClick={() => toggle(goal)}
                    aria-pressed={goal.completed}
                    aria-label={goal.completed ? 'Mark as not done' : 'Mark as done'}
                    title={goal.completed ? 'Mark as not done' : 'Mark as done'}
                  >
                    {goal.completed ? '✓' : ''}
                  </button>
                ) : (
                  <span className="goal-check" aria-hidden="true">{goal.completed ? '✓' : ''}</span>
                )}
                <div>
                  <h3 className="goal-title">{goal.title}</h3>
                  {goal.description ? <p className="goal-desc">{goal.description}</p> : null}
                  <div className="goal-meta">
                    {goal.category ? <span>{goal.category}</span> : null}
                    {goal.targetDate ? <span>Someday by {formatDate(goal.targetDate)}</span> : null}
                    {goal.priority === 'high' ? <span>High priority</span> : null}
                  </div>
                </div>
                <div className="goal-side">
                  {showProgress ? <Progress goal={goal} /> : null}
                  {goal.completed && goal.completedAt ? <span className="muted tiny">Done {formatDate(goal.completedAt)}</span> : null}
                </div>
              </article>
            ))}
        </div>
      )}

      {editing ? <p className="muted tiny" style={{ marginTop: 18 }}>Tip: click a circle to mark a goal complete. Add, edit and reorder goals from the section settings.</p> : null}
    </>
  );
}

function Progress({ goal }) {
  const value = goal.completed ? 100 : Math.max(0, Math.min(100, Number(goal.progress) || 0));
  return (
    <div className="goal-progress" aria-label={`${value}% complete`}>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${value}%` }} />
      </div>
      <span className="muted tiny">{value}%</span>
    </div>
  );
}

export default SomedaySection;
