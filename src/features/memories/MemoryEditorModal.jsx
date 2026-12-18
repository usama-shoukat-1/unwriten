import { useRef, useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, IconButton, Segmented, TagInput, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { RichTextEditor } from '../editor/RichTextEditor.jsx';
import { Img } from '../../components/common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import { useMediaUpload } from '../media/useMediaUpload.js';
import { useSortable } from '../../lib/hooks.js';
import { STORY_LAYOUTS, STORY_LAYOUT_LABELS, STORY_SIZES, STORY_SIZE_LABELS } from '../../model/story.js';
import { memoryStory } from '../../model/selectors.js';
import { formatCount } from '../../lib/format.js';
import {
  addMediaRecords,
  addPhotoRecords,
  duplicateMemory,
  insertStoryText,
  removePhoto,
  removeStoryBlock,
  replacePhotoMedia,
  setBlockSize,
  setCoverPhoto,
  setStory,
  setStoryLayout,
  updatePhoto,
} from './memoryOps.js';

/**
 * THE MEMORY STUDIO
 *
 * One screen for the whole memory: the page composer on the left (photographs
 * at their chosen weight, paragraphs written between them, drag to reorder), the
 * writing and metadata on the right. Every change lands in the editor draft
 * immediately, so the site's Save button persists it like any other edit.
 *
 * No categories, no templates, no suggested titles — a memory is whatever the
 * person writing it says it is.
 */
export function MemoryEditorModal({ memoryId, onClose }) {
  const { draft, viewContent } = useEditor();
  const content = draft || viewContent;
  const memory = (content.memories || []).find((item) => item.id === memoryId);
  if (!memory) return null;
  return <MemoryStudio memory={memory} memoryId={memoryId} onClose={onClose} />;
}

function MemoryStudio({ memory, memoryId, onClose }) {
  const { updateCollection, upsertItem, removeItem, pickMedia } = useEditor();
  const confirm = useConfirm();
  const { items: uploads, busy, upload } = useMediaUpload();
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const fileRef = useRef(null);

  /** Apply a pure operation to this memory inside the draft. */
  const mutate = (operation) =>
    updateCollection('memories', (list) => list.map((item) => (item.id === memoryId ? operation(item) : item)));

  const photos = memory.photos || [];
  const story = memoryStory(memory);
  const cover = photos.find((photo) => photo.id === memory.coverPhotoId) || photos[0] || null;
  const textBlocks = story.filter((block) => block.type === 'text' && String(block.text).trim());
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));

  const sortable = useSortable({
    items: story,
    onReorder: (next) => mutate((item) => setStory(item, next)),
  });

  const appendFiles = (fileList) => {
    const files = [...(fileList || [])];
    if (!files.length) return;
    upload(files).then(({ records }) => {
      if (records?.length) mutate((item) => addPhotoRecords(item, records));
    });
  };

  const addFromLibrary = async () => {
    const picked = await pickMedia({ multiple: true, title: 'Add photographs' });
    if (picked?.length) mutate((item) => addMediaRecords(item, picked));
  };

  const addParagraph = (afterIndex) => {
    mutate((item) => {
      const result = insertStoryText(item, afterIndex);
      // Remember the new block so the textarea can be focused.
      window.setTimeout(() => {
        document.getElementById(`studio-note-${result.blockId}`)?.focus();
      }, 60);
      return result.memory;
    });
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${memory.title || 'this memory'}”?`,
      message: 'The memory, its page and its photographs are removed from the archive. The original files stay in the media library.',
      confirmLabel: 'Delete memory',
    });
    if (!ok) return;
    removeItem('memories', memoryId);
    onClose?.();
  };

  const duplicate = () => {
    upsertItem('memories', duplicateMemory(memory));
    onClose?.();
  };

  const activeUploads = uploads.filter((item) => item.status === 'uploading' || item.status === 'queued');

  return (
    <Modal
      open
      onClose={onClose}
      size="full"
      className="memory-studio-modal"
      eyebrow="Memory"
      title={memory.title || 'Untitled memory'}
      description="Compose the page — photographs, the writing between them, and where the memory sits in your archive."
      footer={
        <div className="studio-foot">
          <Button variant="danger" size="sm" onClick={remove}>
            Delete memory
          </Button>
          <div className="studio-foot-right">
            <span className="studio-foot-hint">Changes are in the draft — press Save on the editor bar to keep them.</span>
            <Button variant="ghost" onClick={duplicate}>
              Duplicate
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      }
    >
      <div className="studio-grid">
        {/* ---------------------------------------------------------- page */}
        <div className="studio-col studio-col--page">
          <section className="studio-panel">
            <StudioHead
              title="The page"
              hint="Top to bottom, exactly as it will read. Drag the handle to move a photograph or a paragraph."
              meta={`${formatCount(photos.length, 'photograph')} · ${formatCount(textBlocks.length, 'paragraph')}`}
            />

            <div
              className={`studio-drop ${dragging ? 'is-dragging' : ''}`}
              onDragOver={(event) => {
                // Only react to files — block reordering uses its own drag data.
                if (!event.dataTransfer?.types?.includes('Files')) return;
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (event.dataTransfer?.files?.length) appendFiles(event.dataTransfer.files);
              }}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) appendFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <div className="studio-drop-copy">
                <strong>Drop photographs here</strong>
                <div className="studio-drop-actions">
                  <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
                    {busy ? 'Uploading…' : 'Choose files'}
                  </Button>
                  <span className="muted tiny">or</span>
                  <Button size="sm" variant="ghost" onClick={addFromLibrary}>
                    From library
                  </Button>
                </div>
              </div>
            </div>

            {activeUploads.length ? (
              <div className="studio-uploads">
                {activeUploads.map((item) => (
                  <span key={item.key} className="studio-upload-pill">
                    {item.name}
                  </span>
                ))}
              </div>
            ) : null}

            {story.length === 0 ? (
              <div className="studio-empty">
                <p>This page is blank.</p>
                <p className="muted small">Add photographs above, then write a paragraph between them.</p>
                <Button size="sm" variant="outline" onClick={() => addParagraph(-1)}>
                  Write the first paragraph
                </Button>
              </div>
            ) : (
              <ol className="studio-blocks">
                {story.map((block, index) => {
                  if (block.type === 'text') {
                    return (
                      <li
                        key={block.id}
                        className={`studio-block is-text ${sortable.dragId === block.id ? 'is-dragging' : ''} ${sortable.overId === block.id ? 'is-over' : ''}`}
                        {...sortable.rowProps(block.id)}
                      >
                        <span className="studio-grip" {...sortable.handleProps(block.id)} title="Drag to reorder" aria-hidden="true">
                          ⠿
                        </span>
                        <span className="studio-index">{String(index + 1).padStart(2, '0')}</span>
                        <span className="studio-block-main">
                          <textarea
                            id={`studio-note-${block.id}`}
                            className="input studio-textarea"
                            rows={3}
                            placeholder="A paragraph between the photographs…"
                            value={block.text}
                            onChange={(event) =>
                              mutate((item) =>
                                setStory(
                                  item,
                                  (item.story || []).map((entry) =>
                                    entry.id === block.id ? { ...entry, text: event.target.value } : entry,
                                  ),
                                ),
                              )
                            }
                          />
                          <span className="studio-hint">Leave a blank line to start a new paragraph.</span>
                        </span>
                        <span className="studio-block-actions">
                          <IconButton label="Remove paragraph" onClick={() => mutate((item) => removeStoryBlock(item, block.id))}>
                            ×
                          </IconButton>
                        </span>
                      </li>
                    );
                  }

                  const photo = photoById.get(block.photoId);
                  if (!photo) return null;
                  const isCover = cover?.id === photo.id;
                  const isOpen = expanded === block.id;

                  return (
                    <li
                      key={block.id}
                      className={`studio-block is-photo ${sortable.dragId === block.id ? 'is-dragging' : ''} ${sortable.overId === block.id ? 'is-over' : ''}`}
                      {...sortable.rowProps(block.id)}
                    >
                      <span className="studio-grip" {...sortable.handleProps(block.id)} title="Drag to reorder" aria-hidden="true">
                        ⠿
                      </span>
                      <span className="studio-index">{String(index + 1).padStart(2, '0')}</span>

                      <button type="button" className="studio-thumb" onClick={() => setExpanded(isOpen ? null : block.id)} aria-label="Edit this photograph">
                        <Img mediaId={photo.mediaId} url={photo.url} alt={photo.alt || photo.caption || ''} ratio="4 / 5" thumb />
                      </button>

                      <span className="studio-block-main">
                        <span className="studio-block-title">
                          <span className="studio-block-name">{photo.caption || 'Untitled photograph'}</span>
                          {isCover ? <span className="studio-badge">Cover</span> : null}
                        </span>

                        <span className="studio-sizes" role="group" aria-label="Size on the page">
                          {STORY_SIZES.map((size) => (
                            <button
                              key={size}
                              type="button"
                              className={`studio-size ${block.size === size ? 'is-active' : ''}`}
                              onClick={() => mutate((item) => setBlockSize(item, block.id, size))}
                            >
                              {STORY_SIZE_LABELS[size]}
                            </button>
                          ))}
                        </span>

                        {isOpen ? (
                          <span className="studio-caption-panel">
                            <input
                              className="input"
                              placeholder="Caption — the line printed under the photograph"
                              value={photo.caption || ''}
                              onChange={(event) => mutate((item) => updatePhoto(item, photo.id, { caption: event.target.value }))}
                            />
                            <span className="studio-caption-row">
                              <input
                                className="input"
                                type="date"
                                value={(photo.date || '').slice(0, 10)}
                                onChange={(event) => mutate((item) => updatePhoto(item, photo.id, { date: event.target.value }))}
                              />
                              <input
                                className="input"
                                placeholder="Place"
                                value={photo.location || ''}
                                onChange={(event) => mutate((item) => updatePhoto(item, photo.id, { location: event.target.value }))}
                              />
                            </span>
                            <input
                              className="input"
                              placeholder="Alt text — describes the photograph for screen readers"
                              value={photo.alt || ''}
                              onChange={(event) => mutate((item) => updatePhoto(item, photo.id, { alt: event.target.value }))}
                            />
                          </span>
                        ) : null}
                      </span>

                      <span className="studio-block-actions">
                        <IconButton label={isOpen ? 'Close photograph details' : 'Caption and details'} onClick={() => setExpanded(isOpen ? null : block.id)}>
                          ✎
                        </IconButton>
                        <IconButton
                          label="Replace photograph"
                          onClick={async () => {
                            const picked = await pickMedia({ multiple: false, title: 'Replace photograph' });
                            if (picked?.[0]) mutate((item) => replacePhotoMedia(item, photo.id, picked[0].id));
                          }}
                        >
                          ⇄
                        </IconButton>
                        <IconButton label={isCover ? 'This is the cover' : 'Use as cover'} onClick={() => mutate((item) => setCoverPhoto(item, photo.id))}>
                          {isCover ? '★' : '☆'}
                        </IconButton>
                        <IconButton label="Add a paragraph below" onClick={() => addParagraph(index)}>
                          +¶
                        </IconButton>
                        <IconButton
                          label="Remove from this memory"
                          onClick={() => {
                            mutate((item) => removePhoto(item, photo.id));
                            setExpanded(null);
                          }}
                        >
                          ×
                        </IconButton>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}

            {story.length ? (
              <div className="studio-add-row">
                <Button size="sm" variant="outline" onClick={() => addParagraph(-1)}>
                  + Paragraph at the end
                </Button>
              </div>
            ) : null}
          </section>

          <section className="studio-panel">
            <StudioHead
              title="The cover"
              hint="The photograph that opens the page and represents the memory in the archive."
            />
            {photos.length === 0 ? (
              <p className="muted small">Add a photograph above and it becomes the cover.</p>
            ) : (
              <div className="studio-covers">
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    className={`studio-cover ${cover?.id === photo.id ? 'is-active' : ''}`}
                    onClick={() => mutate((item) => setCoverPhoto(item, photo.id))}
                    aria-label={`Use photograph ${index + 1} as the cover`}
                    aria-pressed={cover?.id === photo.id}
                  >
                    <Img mediaId={photo.mediaId} url={photo.url} alt="" ratio="4 / 5" thumb />
                    <span className="studio-cover-no">{String(index + 1).padStart(2, '0')}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* ------------------------------------------------------- details */}
        <aside className="studio-col studio-col--side">
          <section className="studio-panel">
            <StudioHead title="Details" hint="Nothing here is fixed — write it the way you remember it." />
            <div className="form-grid">
              <TextInput
                label="Title"
                value={memory.title}
                onChange={(title) => mutate((item) => ({ ...item, title }))}
                placeholder="Give the day a name"
                autoFocus
              />
              <div className="form-grid-2">
                <TextInput
                  label="Date"
                  type="date"
                  value={(memory.date || '').slice(0, 10)}
                  onChange={(date) => mutate((item) => ({ ...item, date }))}
                />
                <TextInput
                  label="Or a date in words"
                  value={memory.dateLabel || ''}
                  onChange={(dateLabel) => mutate((item) => ({ ...item, dateLabel }))}
                  placeholder="Summer 2019"
                />
              </div>
              <TextInput
                label="Place"
                value={memory.location || ''}
                onChange={(location) => mutate((item) => ({ ...item, location }))}
                placeholder="City, country"
              />
              <TextArea
                label="Card description"
                hint="One or two lines for the memories page. Leave empty to use the opening of the story."
                rows={3}
                value={memory.excerpt || ''}
                onChange={(excerpt) => mutate((item) => ({ ...item, excerpt }))}
                placeholder="The line that makes someone open this memory."
              />
            </div>
          </section>

          <section className="studio-panel">
            <StudioHead title="The story" hint="The part you would tell out loud." />
            <RichTextEditor
              label="Story"
              value={memory.description}
              onChange={(description) => mutate((item) => ({ ...item, description }))}
              minHeight={260}
              placeholder="It started the way these things usually start…"
            />
          </section>

          <section className="studio-panel">
            <StudioHead title="Presentation" hint="How the page breathes, and where the memory appears." />
            <div className="form-grid">
              <Segmented
                label="Page rhythm"
                value={memory.storyLayout || 'editorial'}
                onChange={(storyLayout) => mutate((item) => setStoryLayout(item, storyLayout))}
                options={STORY_LAYOUTS.map((value) => ({ value, label: STORY_LAYOUT_LABELS[value].split(' — ')[0] }))}
              />
              <Toggle
                label="Show this memory"
                hint="Hidden memories stay in the archive but leave the site."
                checked={memory.visible !== false}
                onChange={(visible) => mutate((item) => ({ ...item, visible }))}
              />
              <Toggle
                label="Feature on the memories page"
                checked={Boolean(memory.featured)}
                onChange={(featured) => mutate((item) => ({ ...item, featured }))}
              />
              <TagInput label="Tags" tags={memory.tags || []} onChange={(tags) => mutate((item) => ({ ...item, tags }))} />
            </div>
          </section>

          <section className="studio-panel">
            <StudioHead title="Video" hint="Optional — a clip that belongs to this day." />
            <div className="form-grid">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const picked = await pickMedia({ multiple: true, kind: 'video', title: 'Attach video' });
                  if (!picked?.length) return;
                  mutate((item) => ({
                    ...item,
                    videos: [...(item.videos || []), ...picked.map((media) => ({ id: `vi_${media.id}`, mediaId: media.id, caption: '' }))],
                  }));
                }}
              >
                + Attach video
              </Button>
              {(memory.videos || []).map((video) => (
                <div key={video.id} className="studio-video-row">
                  <input
                    className="input"
                    placeholder="Video caption"
                    value={video.caption || ''}
                    onChange={(event) =>
                      mutate((item) => ({
                        ...item,
                        videos: (item.videos || []).map((entry) => (entry.id === video.id ? { ...entry, caption: event.target.value } : entry)),
                      }))
                    }
                  />
                  <IconButton
                    label="Remove video"
                    onClick={() => mutate((item) => ({ ...item, videos: (item.videos || []).filter((entry) => entry.id !== video.id) }))}
                  >
                    ×
                  </IconButton>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </Modal>
  );
}

function StudioHead({ title, hint, meta }) {
  return (
    <header className="studio-head">
      <div>
        <h3 className="studio-title">{title}</h3>
        {hint ? <p className="studio-hint-text">{hint}</p> : null}
      </div>
      {meta ? <span className="studio-meta">{meta}</span> : null}
    </header>
  );
}

export default MemoryEditorModal;
