import { useState } from 'react';
import { Button, IconButton, Select, Slider, TextArea, TextInput } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useSortable } from '../../lib/hooks.js';
import { BLOCK_TYPES, createBlock } from '../../model/schema.js';
import { ImageField } from './ImageField.jsx';
import { RichTextEditor } from './RichTextEditor.jsx';
import { Img } from '../../components/common/Img.jsx';

export function BlockEditor({ section }) {
  const { patchSectionContent, pickMedia } = useEditor();
  const blocks = section.content.blocks || [];
  const [open, setOpen] = useState(null);
  const sortable = useSortable({
    items: blocks,
    onReorder: (next) => patchSectionContent(section.id, { blocks: next }),
  });

  const setBlocks = (next) => patchSectionContent(section.id, { blocks: next });
  const patchBlock = (id, changes) => setBlocks(blocks.map((block) => (block.id === id ? { ...block, ...changes } : block)));

  const addBlock = (type) => {
    const block = createBlock(type);
    setBlocks([...blocks, block]);
    setOpen(block.id);
  };

  return (
    <div className="block-editor">
      <div className="row-between">
        <span className="field-label">Content blocks</span>
        <Select value="" onChange={(value) => value && addBlock(value)} options={[{ value: '', label: '+ Add block' }, ...Object.entries(BLOCK_TYPES).map(([value, label]) => ({ value, label }))]} />
      </div>

      {blocks.length === 0 ? <p className="muted small">No blocks yet. Add a heading or a paragraph to begin.</p> : null}

      <ul className="block-list">
        {blocks.map((block) => (
          <li key={block.id} className="block-row" {...sortable.rowProps(block.id)}>
            <div className="block-row-head">
              <span className="manager-drag" {...sortable.handleProps(block.id)} title="Drag to reorder">⠿</span>
              <button type="button" className="block-row-title" onClick={() => setOpen(open === block.id ? null : block.id)}>
                <span className="block-type">{BLOCK_TYPES[block.type]}</span>
                <span className="muted tiny truncate">{block.text || block.caption || block.title || block.label || block.url || ''}</span>
              </button>
              <span className="section-list-actions">
                <IconButton
                  label="Duplicate block"
                  onClick={() => {
                    const copy = { ...structuredClone(block), id: `bl_${Date.now().toString(36)}` };
                    const index = blocks.findIndex((item) => item.id === block.id);
                    const next = [...blocks];
                    next.splice(index + 1, 0, copy);
                    setBlocks(next);
                  }}
                >
                  ⧉
                </IconButton>
                <IconButton label="Delete block" onClick={() => setBlocks(blocks.filter((item) => item.id !== block.id))}>×</IconButton>
              </span>
            </div>

            {open === block.id ? (
              <div className="block-row-body">
                {block.type === 'heading' ? (
                  <>
                    <TextInput label="Heading text" value={block.text} onChange={(text) => patchBlock(block.id, { text })} />
                    <Select label="Level" value={String(block.level || 2)} onChange={(level) => patchBlock(block.id, { level: Number(level) })} options={[{ value: '2', label: 'Large (H2)' }, { value: '3', label: 'Small (H3)' }]} />
                  </>
                ) : null}

                {block.type === 'text' ? (
                  <>
                    <RichTextEditor label="Paragraph" value={block.text} onChange={(text) => patchBlock(block.id, { text })} minHeight={140} />
                    <Select
                      label="Width"
                      value={block.width || 'text'}
                      onChange={(width) => patchBlock(block.id, { width })}
                      options={[{ value: 'text', label: 'Reading column' }, { value: 'wide', label: 'Full width' }]}
                    />
                  </>
                ) : null}

                {block.type === 'image' ? (
                  <>
                    <ImageField label="Image" value={block.mediaId} onChange={(mediaId) => patchBlock(block.id, { mediaId })} />
                    <TextInput label="Caption" value={block.caption || ''} onChange={(caption) => patchBlock(block.id, { caption })} />
                    <TextInput label="Alt text" value={block.alt || ''} onChange={(alt) => patchBlock(block.id, { alt })} hint="Describe the image for screen readers." />
                    <Select
                      label="Aspect ratio"
                      value={block.aspect || '4 / 5'}
                      onChange={(aspect) => patchBlock(block.id, { aspect })}
                      options={[
                        { value: '4 / 5', label: 'Portrait' },
                        { value: '1 / 1', label: 'Square' },
                        { value: '4 / 3', label: 'Landscape' },
                        { value: '16 / 9', label: 'Wide' },
                        { value: 'auto', label: 'Original' },
                      ]}
                    />
                  </>
                ) : null}

                {block.type === 'gallery' ? (
                  <>
                    <div className="row-between">
                      <span className="field-label">Photographs ({block.mediaIds?.length || 0})</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const picked = await pickMedia({ multiple: true, title: 'Gallery block photographs', initialSelection: block.mediaIds });
                          if (picked?.length) patchBlock(block.id, { mediaIds: picked.map((item) => item.id) });
                        }}
                      >
                        Choose photographs
                      </Button>
                    </div>
                    <div className="attached-grid">
                      {(block.mediaIds || []).map((id, index) => (
                        <div key={`${id}-${index}`} className="attached-item">
                          <Img mediaId={id} alt="" ratio="1 / 1" />
                          <button
                            type="button"
                            className="attached-remove"
                            onClick={() => patchBlock(block.id, { mediaIds: block.mediaIds.filter((_, i) => i !== index) })}
                            aria-label="Remove"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <Slider label="Columns" value={block.columns || 3} min={1} max={5} onChange={(columns) => patchBlock(block.id, { columns })} />
                  </>
                ) : null}

                {block.type === 'video' ? (
                  <div className="row gap-8">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const picked = await pickMedia({ multiple: false, kind: 'video', title: 'Choose a video' });
                        if (picked?.[0]) patchBlock(block.id, { mediaId: picked[0].id });
                      }}
                    >
                      {block.mediaId ? 'Replace video' : 'Choose video'}
                    </Button>
                    <span className="muted tiny">{block.mediaId ? 'Video attached' : 'No video'}</span>
                  </div>
                ) : null}

                {block.type === 'quote' ? (
                  <>
                    <TextArea label="Quote" value={block.text} onChange={(text) => patchBlock(block.id, { text })} rows={3} />
                    <TextInput label="Attribution" value={block.attribution || ''} onChange={(attribution) => patchBlock(block.id, { attribution })} />
                  </>
                ) : null}

                {block.type === 'cards' ? (
                  <>
                    <Slider label="Columns" value={block.columns || 3} min={1} max={4} onChange={(columns) => patchBlock(block.id, { columns })} />
                    <div className="stack-sm">
                      {(block.items || []).map((item, index) => (
                        <div key={item.id} className="card-editor">
                          <div className="row-between">
                            <span className="field-label">Card {index + 1}</span>
                            <IconButton
                              label="Remove card"
                              onClick={() => patchBlock(block.id, { items: block.items.filter((_, i) => i !== index) })}
                            >
                              ×
                            </IconButton>
                          </div>
                          <TextInput label="Title" value={item.title} onChange={(title) => {
                            const items = [...block.items];
                            items[index] = { ...item, title };
                            patchBlock(block.id, { items });
                          }} />
                          <TextArea label="Text" rows={2} value={item.text} onChange={(text) => {
                            const items = [...block.items];
                            items[index] = { ...item, text };
                            patchBlock(block.id, { items });
                          }} />
                          <TextInput label="Link" value={item.link || ''} placeholder="/s/gallery or https://" onChange={(link) => {
                            const items = [...block.items];
                            items[index] = { ...item, link };
                            patchBlock(block.id, { items });
                          }} />
                          <ImageField label="Card image" value={item.mediaId} onChange={(mediaId) => {
                            const items = [...block.items];
                            items[index] = { ...item, mediaId };
                            patchBlock(block.id, { items });
                          }} ratio="16 / 10" />
                        </div>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        patchBlock(block.id, {
                          items: [...(block.items || []), { id: `cd_${Date.now().toString(36)}`, title: 'New card', text: '', mediaId: null, link: '' }],
                        })
                      }
                    >
                      + Add card
                    </Button>
                  </>
                ) : null}

                {block.type === 'button' ? (
                  <>
                    <TextInput label="Label" value={block.label} onChange={(label) => patchBlock(block.id, { label })} />
                    <TextInput label="Link" value={block.href} placeholder="/s/gallery or https://" onChange={(href) => patchBlock(block.id, { href })} />
                    <Select
                      label="Style"
                      value={block.style || 'solid'}
                      onChange={(style) => patchBlock(block.id, { style })}
                      options={[{ value: 'solid', label: 'Solid' }, { value: 'outline', label: 'Outline' }]}
                    />
                  </>
                ) : null}

                {block.type === 'separator' ? (
                  <Select
                    label="Style"
                    value={block.style || 'line'}
                    onChange={(style) => patchBlock(block.id, { style })}
                    options={[{ value: 'line', label: 'Line' }, { value: 'dots', label: 'Dots' }, { value: 'space', label: 'Space' }]}
                  />
                ) : null}

                {block.type === 'embed' ? (
                  <>
                    <TextInput label="URL" value={block.url} placeholder="https://" onChange={(url) => patchBlock(block.id, { url })} />
                    <TextInput label="Title" value={block.title || ''} onChange={(title) => patchBlock(block.id, { title })} />
                    <TextArea label="Description" rows={2} value={block.description || ''} onChange={(description) => patchBlock(block.id, { description })} />
                    <ImageField label="Thumbnail" value={block.imageId} onChange={(imageId) => patchBlock(block.id, { imageId })} ratio="1 / 1" />
                  </>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default BlockEditor;
