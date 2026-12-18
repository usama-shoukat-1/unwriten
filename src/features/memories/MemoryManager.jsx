import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { createMemory } from '../../model/schema.js';
import { memoryCoverPhoto, memoryExcerpt, sortedMemories } from '../../model/selectors.js';
import { MemoryEditorModal } from './MemoryEditorModal.jsx';
import { duplicateMemory } from './memoryOps.js';
import { formatDate, formatCount } from '../../lib/format.js';

/**
 * The archive of memories. Rows carry enough of the page to recognise it, and
 * every real operation — open, duplicate, reorder, delete — is one click away.
 */
export function MemoryManager() {
  const { draft, viewContent, update, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const memories = sortedMemories(content);

  const sortable = useSortable({
    items: memories,
    onReorder: (next) => update((c) => ({ ...c, memories: next })),
  });

  const add = () => {
    const memory = createMemory({ title: 'Untitled memory' });
    upsertItem('memories', memory);
    setEditing(memory.id);
  };

  const duplicate = (memory) => {
    const copy = duplicateMemory(memory);
    upsertItem('memories', copy);
    setEditing(copy.id);
  };

  const remove = async (memory) => {
    const ok = await confirm({
      title: `Delete “${memory.title}”?`,
      message: 'The memory and its page are removed. Photographs remain in the media library.',
      confirmLabel: 'Delete memory',
    });
    if (!ok) return;
    removeItem('memories', memory.id);
  };

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Memories</h3>
          <p className="muted tiny">
            {formatCount(memories.length, 'memory', 'memories')} · each is a page of its own
          </p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>
          + New memory
        </Button>
      </div>

      {memories.length === 0 ? (
        <EmptyState
          title="No memories yet"
          message="Write your first memory — a title, a date, a place, a story, and as many photographs as the day deserves."
          action={
            <Button variant="outline" onClick={add}>
              Create a memory
            </Button>
          }
        />
      ) : (
        <ul className="manager-list memory-manager-list">
          {memories.map((memory) => {
            const cover = memoryCoverPhoto(memory);
            const paragraphs = (memory.story || []).filter((block) => block.type === 'text' && String(block.text).trim()).length;
            return (
              <li key={memory.id} className="manager-row" {...sortable.rowProps(memory.id)}>
                <span className="manager-drag" {...sortable.handleProps(memory.id)} title="Drag to reorder">
                  ⠿
                </span>
                <span className="manager-thumb is-tall">
                  {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="4 / 5" thumb /> : <span className="manager-thumb-empty" />}
                </span>
                <span className="manager-info">
                  <span className="manager-title">{memory.title}</span>
                  <span className="manager-excerpt">{memoryExcerpt(memory, 110) || 'No words yet.'}</span>
                  <span className="muted tiny">
                    {[memory.dateLabel || formatDate(memory.date), memory.location, formatCount(memory.photos.length, 'photograph'), paragraphs ? formatCount(paragraphs, 'paragraph') : '']
                      .filter(Boolean)
                      .join(' · ')}
                    {memory.visible === false ? ' · hidden' : ''}
                    {memory.featured ? ' · featured' : ''}
                  </span>
                </span>
                <span className="manager-actions">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(memory.id)}>
                    Edit
                  </Button>
                  <IconButton label="Duplicate memory" onClick={() => duplicate(memory)}>
                    ⧉
                  </IconButton>
                  <IconButton label="Delete memory" onClick={() => remove(memory)}>
                    ×
                  </IconButton>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? <MemoryEditorModal memoryId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export default MemoryManager;
