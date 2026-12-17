import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { createThought } from '../../model/schema.js';
import { sortedThoughts } from '../../model/selectors.js';
import { ThoughtEditorModal } from './ThoughtEditorModal.jsx';
import { formatDate, formatCount } from '../../lib/format.js';
import { htmlToText } from '../../lib/sanitize.js';

export function ThoughtManager() {
  const { draft, viewContent, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const thoughts = sortedThoughts(content);

  const add = () => {
    const thought = createThought({ title: 'Untitled thought', date: new Date().toISOString().slice(0, 10) });
    upsertItem('thoughts', thought);
    setEditing(thought.id);
  };

  const remove = async (thought) => {
    const ok = await confirm({
      title: `Delete “${thought.title}”?`,
      message: 'This entry is removed from the archive.',
      confirmLabel: 'Delete entry',
    });
    if (!ok) return;
    removeItem('thoughts', thought.id);
  };

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Writing</h3>
          <p className="muted tiny">{formatCount(thoughts.length, 'entry', 'entries')}</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New entry</Button>
      </div>

      {thoughts.length === 0 ? (
        <EmptyState title="Nothing written yet" message="Thoughts are for essays, notes, letters — anything you want to keep in words." action={<Button variant="outline" onClick={add}>Write the first entry</Button>} />
      ) : (
        <ul className="manager-list">
          {thoughts.map((thought) => (
            <li key={thought.id} className="manager-row">
              <span className="manager-info">
                <span className="manager-title">{thought.title}</span>
                <span className="muted tiny">
                  {formatDate(thought.date)}
                  {thought.category ? ` · ${thought.category}` : ''} · {htmlToText(thought.body).length} characters
                  {thought.visible === false ? ' · hidden' : ''}
                </span>
              </span>
              <span className="manager-actions">
                <Button size="sm" variant="ghost" onClick={() => setEditing(thought.id)}>Edit</Button>
                <IconButton label="Delete entry" onClick={() => remove(thought)}>×</IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing ? <ThoughtEditorModal thoughtId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export default ThoughtManager;
