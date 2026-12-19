import { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, EmptyState, IconButton, Segmented, TextArea, TextInput } from '../../components/common/controls.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { createChapter } from '../../model/schema.js';
import { sortedChapters } from '../../model/selectors.js';

function ChapterEditorModal({ chapterId, onClose }) {
  const { draft, viewContent, updateCollection, removeItem, pickMedia } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const chapter = content.chapters.find((item) => item.id === chapterId);
  if (!chapter) return null;
  const patch = (changes) => updateCollection('chapters', (list) => list.map((item) => (item.id === chapterId ? { ...item, ...changes } : item)));

  return (
    <Modal
      open
      onClose={onClose}
      size="medium"
      eyebrow="Journey chapter"
      title={chapter.title}
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              const ok = await confirm({ title: 'Delete this chapter?', message: 'Memories linked to it stay in your archive.', confirmLabel: 'Delete chapter' });
              if (!ok) return;
              removeItem('chapters', chapter.id);
              onClose();
            }}
          >
            Delete
          </Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput label="Title" value={chapter.title} onChange={(title) => patch({ title })} />
        <TextInput label="Subtitle" value={chapter.subtitle || ''} onChange={(subtitle) => patch({ subtitle })} />
        <div className="form-grid-2">
          <TextInput label="Date" type="date" value={(chapter.date || '').slice(0, 10)} onChange={(date) => patch({ date })} />
          <TextInput label="Date label" value={chapter.dateLabel || ''} onChange={(dateLabel) => patch({ dateLabel })} placeholder="e.g. Spring 2018" />
        </div>
        <TextInput label="Location" value={chapter.location || ''} onChange={(location) => patch({ location })} />
        <TextArea label="Description" value={chapter.description || ''} onChange={(description) => patch({ description })} rows={4} />
        <Segmented
          label="Where does this chapter sit?"
          value={chapter.status}
          onChange={(status) => patch({ status })}
          options={[
            { value: 'past', label: 'Past' },
            { value: 'present', label: 'Present' },
            { value: 'future', label: 'Future' },
          ]}
        />

        <div className="row-between">
          <span className="field-label">Photographs</span>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const picked = await pickMedia({ multiple: true, title: 'Add chapter photographs' });
              if (picked?.length) patch({ photoIds: [...chapter.photoIds, ...picked.map((item) => item.id)] });
            }}
          >
            + Add photographs
          </Button>
        </div>
        {chapter.photoIds.length ? (
          <div className="attached-grid">
            {chapter.photoIds.map((id, index) => (
              <div key={`${id}-${index}`} className="attached-item">
                <Img mediaId={id} alt="" ratio="1 / 1" />
                <button type="button" className="attached-remove" onClick={() => patch({ photoIds: chapter.photoIds.filter((_, i) => i !== index) })} aria-label="Remove photograph">×</button>
              </div>
            ))}
          </div>
        ) : null}

        <div>
          <span className="field-label">Linked albums</span>
          <div className="checklist">
            {(content.albums || []).length === 0 ? <p className="muted small">No albums yet.</p> : null}
            {(content.albums || []).map((album) => {
              const checked = (chapter.albumIds || []).includes(album.id);
              return (
                <label key={album.id} className="checklist-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      patch({ albumIds: checked ? (chapter.albumIds || []).filter((id) => id !== album.id) : [...(chapter.albumIds || []), album.id] })
                    }
                  />
                  <span>{album.title}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function ChapterManager() {
  const { draft, viewContent, update, upsertItem, removeItem } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const chapters = sortedChapters(content.chapters);
  const sortable = useSortable({ items: chapters, onReorder: (next) => update((c) => ({ ...c, chapters: next.map((chapter, index) => ({ ...chapter, order: index })) })) });

  const add = () => {
    const chapter = createChapter({ title: 'New chapter', order: chapters.length });
    upsertItem('chapters', chapter);
    setEditing(chapter.id);
  };

  return (
    <div className="manager">
      <div className="manager-head">
        <div>
          <h3 className="editor-subtitle">Chapters</h3>
          <p className="muted tiny">Past, present and future · drag to reorder</p>
        </div>
        <Button size="sm" variant="primary" onClick={add}>+ New chapter</Button>
      </div>

      {chapters.length === 0 ? (
        <EmptyState title="No chapters yet" message="A chapter can mark a year, a place, a turning point — anything you want on the timeline." action={<Button variant="outline" onClick={add}>Create a chapter</Button>} />
      ) : (
        <ul className="manager-list">
          {chapters.map((chapter) => (
            <li key={chapter.id} className="manager-row" {...sortable.rowProps(chapter.id)}>
              <span className="manager-drag" {...sortable.handleProps(chapter.id)} title="Drag to reorder">⠿</span>
              <span className="manager-info">
                <span className="manager-title">{chapter.title}</span>
                <span className="muted tiny">
                  {chapter.dateLabel || chapter.date || 'Undated'} · {chapter.status} · {(chapter.albumIds || []).length} linked · {chapter.photoIds.length} photos
                </span>
              </span>
              <span className="manager-actions">
                <Button size="sm" variant="ghost" onClick={() => setEditing(chapter.id)}>Edit</Button>
                <IconButton
                  label="Delete chapter"
                  onClick={async () => {
                    const ok = await confirm({ title: `Delete “${chapter.title}”?`, confirmLabel: 'Delete' });
                    if (!ok) return;
                    removeItem('chapters', chapter.id);
                  }}
                >
                  ×
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing ? <ChapterEditorModal chapterId={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export default ChapterManager;
