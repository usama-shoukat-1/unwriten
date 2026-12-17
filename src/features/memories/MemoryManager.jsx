import { useState } from 'react';
import { Button, EmptyState, IconButton } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { createMemory } from '../../model/schema.js';
import { memoryCoverPhoto, sortedMemories } from '../../model/selectors.js';
import { MemoryEditorModal } from './MemoryEditorModal.jsx';
import { formatDate, formatCount } from '../../lib/format.js';

export function MemoryManager() {
  const { draft, viewContent, update, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const memories = sortedMemories(content);
  const sortable = useSortable({
    items: memories,
    getId: (memory) => memory.id,
    onReorder: (next) => update((c) => ({ ...c, memories: next })),
  });

  const add = () => {
    const memory = createMemory({ title: 'Untitled memory' });
    upsertItem('memories', memory);
    setEditing(memory.id);
  };

  const duplicate = (memory) => {
    const copy = createMemory({ ...memory, id: undefined, title: `${memory.title} (copy)`, photos: memory.photos.map((photo) => ({ ...photo })) });
    copy.coverPhotoId = copy.photos[0]?.id || null;
    upsertItem('memories', copy);
  };

  const remove = async (memory) => {
    const ok = await confirm({
      title: `Delete “${memory.title}”?`,
      message: 'The memory and its story are removed. Photographs remain in the media library.',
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
          <p className="muted tiny">{formatCount(memories.length, 'memory', 'memories')} · each can hold many photographs</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New memory</Button>
      </div>

      {memories.length === 0 ? (
        <EmptyState title="No memories yet" message="Write your first memory — a title, a date, a story and as many photographs as it deserves." action={<Button variant="outline" onClick={add}>Create a memory</Button>} />
      ) : (
        <ul className="manager-list">
          {memories.map((memory) => {
            const cover = memoryCoverPhoto(memory);
            return (
              <li key={memory.id} className="manager-row" {...sortable.rowProps(memory.id)}>
                <span className="manager-drag" {...sortable.handleProps(memory.id)} title="Drag to reorder">⠿</span>
                <span className="manager-thumb">
                  {cover ? <Img mediaId={cover.mediaId} url={cover.url} alt="" ratio="1 / 1" thumb /> : <span className="manager-thumb-empty" />}
                </span>
                <span className="manager-info">
                  <span className="manager-title">{memory.title}</span>
                  <span className="muted tiny">
                    {formatDate(memory.date)}
                    {memory.location ? ` · ${memory.location}` : ''} · {formatCount(memory.photos.length, 'photo')}
                    {memory.visible === false ? ' · hidden' : ''}
                  </span>
                </span>
                <span className="manager-actions">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(memory.id)}>Edit</Button>
                  <IconButton label="Duplicate memory" onClick={() => duplicate(memory)}>⧉</IconButton>
                  <IconButton label="Delete memory" onClick={() => remove(memory)}>×</IconButton>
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
