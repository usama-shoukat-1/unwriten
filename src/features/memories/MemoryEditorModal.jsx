import { Modal } from '../../components/common/Modal.jsx';
import { Button, Select, TagInput, TextInput, Toggle } from '../../components/common/controls.jsx';
import { RichTextEditor } from '../editor/RichTextEditor.jsx';
import { PhotoManager } from '../media/PhotoManager.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { createMemory } from '../../model/schema.js';
import { Img } from '../../components/common/Img.jsx';

export function MemoryEditorModal({ memoryId, onClose }) {
  const { draft, viewContent, updateCollection, upsertItem, removeItem, pickMedia } = useEditor();
  const content = draft || viewContent;
  const confirm = useConfirm();
  const memory = content.memories.find((item) => item.id === memoryId);
  if (!memory) return null;

  const patch = (changes) =>
    updateCollection('memories', (list) => list.map((item) => (item.id === memoryId ? { ...item, ...changes } : item)));

  const categories = [...new Set(content.memories.map((item) => item.category).filter(Boolean))];

  const duplicate = () => {
    const copy = createMemory({
      ...memory,
      id: undefined,
      title: `${memory.title} (copy)`,
      photos: memory.photos.map((photo) => ({ ...photo })),
      videos: memory.videos.map((video) => ({ ...video })),
    });
    copy.photos = memory.photos.map((photo) => ({ ...photo }));
    copy.coverPhotoId = copy.photos[0]?.id || null;
    upsertItem('memories', copy);
    onClose?.();
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${memory.title}”?`,
      message: 'The memory, its photographs and its story will be removed. Undo remains available until you save.',
      confirmLabel: 'Delete memory',
    });
    if (!ok) return;
    removeItem('memories', memory.id);
    onClose?.();
  };

  const addVideos = async () => {
    const picked = await pickMedia({ multiple: true, kind: 'video', title: 'Attach video' });
    if (!picked?.length) return;
    patch({ videos: [...memory.videos, ...picked.map((item) => ({ id: `vi_${item.id}`, mediaId: item.id, caption: '' }))] });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="large"
      eyebrow="Memory"
      title={memory.title || 'Untitled memory'}
      description="A memory can hold a story, an entire collection of photographs, and video."
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button variant="danger" size="sm" onClick={remove}>Delete memory</Button>
          <div className="row gap-8">
            <Button variant="ghost" onClick={duplicate}>Duplicate</Button>
            <Button variant="primary" onClick={onClose}>Done</Button>
          </div>
        </div>
      }
    >
      <div className="form-grid">
        <TextInput label="Title" value={memory.title} onChange={(value) => patch({ title: value })} placeholder="A day worth remembering" />
        <div className="form-grid-2">
          <TextInput label="Date" type="date" value={(memory.date || '').slice(0, 10)} onChange={(value) => patch({ date: value })} />
          <TextInput label="Date label" value={memory.dateLabel || ''} onChange={(value) => patch({ dateLabel: value })} placeholder="Optional, e.g. “Summer 2019”" />
        </div>
        <div className="form-grid-2">
          <TextInput label="Location" value={memory.location || ''} onChange={(value) => patch({ location: value })} placeholder="City, country" />
          <Select
            label="Category"
            value={memory.category || ''}
            onChange={(value) => patch({ category: value })}
            options={[{ value: '', label: 'No category' }, ...categories.map((category) => ({ value: category, label: category }))]}
          />
        </div>
        <TextInput label="New category" value="" onChange={(value) => value && patch({ category: value })} placeholder="Type to create a category" />
        <TagInput label="Tags" tags={memory.tags || []} onChange={(tags) => patch({ tags })} />
        <RichTextEditor label="The story" value={memory.description} onChange={(value) => patch({ description: value })} minHeight={220} placeholder="Tell the story of this day…" />
        <div className="form-grid-2">
          <Toggle label="Show this memory" checked={memory.visible !== false} onChange={(visible) => patch({ visible })} />
          <Toggle label="Feature it (larger card)" checked={Boolean(memory.featured)} onChange={(featured) => patch({ featured })} />
        </div>
      </div>

      <div className="editor-divider" />
      <h3 className="editor-subtitle">Photographs ({memory.photos.length})</h3>
      {memory.coverPhotoId ? (
        <div className="cover-note">
          <Img mediaId={memory.photos.find((photo) => photo.id === memory.coverPhotoId)?.mediaId} alt="" ratio="16 / 9" />
          <span className="muted tiny">Cover photograph — use ★ on any photograph to change it.</span>
        </div>
      ) : null}
      <PhotoManager
        photos={memory.photos}
        onChange={(photos) => patch({ photos, coverPhotoId: photos.some((photo) => photo.id === memory.coverPhotoId) ? memory.coverPhotoId : photos[0]?.id || null })}
        coverPhotoId={memory.coverPhotoId}
        onCoverChange={(coverPhotoId) => patch({ coverPhotoId })}
        emptyHint="No photographs yet. A memory can hold as many as you like."
      />

      <div className="editor-divider" />
      <div className="row-between">
        <h3 className="editor-subtitle">Video ({memory.videos.length})</h3>
        <Button size="sm" variant="outline" onClick={addVideos}>+ Attach video</Button>
      </div>
      {memory.videos.length ? (
        <ul className="manager-list">
          {memory.videos.map((video) => (
            <li key={video.id} className="manager-row">
              <span className="manager-info">
                <input
                  className="input"
                  value={video.caption || ''}
                  placeholder="Video caption"
                  onChange={(event) => patch({ videos: memory.videos.map((item) => (item.id === video.id ? { ...item, caption: event.target.value } : item)) })}
                />
              </span>
              <Button size="sm" variant="ghost" onClick={() => patch({ videos: memory.videos.filter((item) => item.id !== video.id) })}>Remove</Button>
            </li>
          ))}
        </ul>
      ) : null}
    </Modal>
  );
}

export default MemoryEditorModal;
