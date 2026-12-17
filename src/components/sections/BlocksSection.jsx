import { useEffect, useState } from 'react';
import { Img } from '../common/Img.jsx';
import { Editable } from '../common/Editable.jsx';
import { MaybeHeader } from './SectionHeader.jsx';
import { SectionEmpty } from '../common/SectionEmpty.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { resolveMediaUrl } from '../../services/mediaUrls.js';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../../lib/sanitize.js';
import { Lightbox } from '../media/Lightbox.jsx';

function VideoBlock({ block }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    if (block.mediaId) resolveMediaUrl(block.mediaId).then((value) => alive && setUrl(value));
    return () => {
      alive = false;
    };
  }, [block.mediaId]);
  return (
    <div className="video-wrap">
      {url ? <video src={url} controls playsInline poster={undefined} /> : <div className="lightbox-placeholder">Video unavailable</div>}
    </div>
  );
}

export function Block({ block, editing, onPatch }) {
  const { pickImage, pickMedia } = useEditor();
  const [lightbox, setLightbox] = useState(null);

  const replaceImage = async () => {
    if (!editing) return;
    const id = await pickImage({ title: 'Replace image' });
    if (id) onPatch({ mediaId: id });
  };

  switch (block.type) {
    case 'heading':
      return (
        <div className={`block block-heading ${block.width === 'wide' ? 'is-wide' : ''}`}>
          <Editable
            as={block.level === 3 ? 'h3' : 'h2'}
            value={block.text}
            onChange={(value) => onPatch({ text: value })}
            editing={editing}
            placeholder="Heading"
          />
        </div>
      );

    case 'text': {
      const html = isProbablyHtml(block.text) ? sanitizeHtml(block.text) : plainToHtml(block.text || '');
      if (editing) {
        return (
          <div className="block block-text">
            <Editable as="div" className="rich" value={block.text} onChange={(value) => onPatch({ text: value })} editing multiline placeholder="Write a paragraph…" />
            <p className="muted tiny">Rich formatting and paragraphs can be edited in the section panel.</p>
          </div>
        );
      }
      return <div className="block block-text rich" dangerouslySetInnerHTML={{ __html: html }} />;
    }

    case 'image':
      return (
        <figure className={`block block-image ${block.width === 'text' ? 'is-text' : 'is-wide'}`}>
          <Img
            mediaId={block.mediaId}
            alt={block.alt || block.caption || ''}
            ratio={block.aspect === 'auto' ? undefined : block.aspect || '4 / 5'}
            onClick={replaceImage}
            style={editing ? { cursor: 'pointer' } : undefined}
          />
          {block.caption || editing ? (
            <figcaption>
              <Editable as="span" value={block.caption} onChange={(value) => onPatch({ caption: value })} editing={editing} placeholder="Caption" />
            </figcaption>
          ) : null}
          {editing ? <p className="muted tiny">Click the image to replace it.</p> : null}
        </figure>
      );

    case 'gallery': {
      const ids = block.mediaIds || [];
      return (
        <div className="block">
          <div className="block-gallery-grid" style={{ '--cols': block.columns || 3 }}>
            {ids.map((mediaId, index) => (
              <Img
                key={`${mediaId}-${index}`}
                mediaId={mediaId}
                alt=""
                thumb
                onClick={() => setLightbox({ index })}
                style={{ cursor: 'zoom-in' }}
              />
            ))}
          </div>
          {editing ? (
            <div className="row gap-8" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={async () => {
                  const picked = await pickMedia({ multiple: true, title: 'Add photographs to gallery block' });
                  if (picked?.length) onPatch({ mediaIds: [...ids, ...picked.map((item) => item.id)] });
                }}
              >
                Add photographs
              </button>
              <span className="muted tiny">{ids.length} in this gallery</span>
            </div>
          ) : null}
          {lightbox ? (
            <Lightbox
              items={ids.map((mediaId, index) => ({ id: `${mediaId}-${index}`, mediaId }))}
              index={lightbox.index}
              onClose={() => setLightbox(null)}
            />
          ) : null}
        </div>
      );
    }

    case 'video':
      return (
        <div className="block">
          {block.mediaId ? <VideoBlock block={block} /> : <div className="section-empty">No video attached yet.</div>}
          {editing ? (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ marginTop: 8 }}
              onClick={async () => {
                const picked = await pickMedia({ multiple: false, kind: 'video', title: 'Choose a video' });
                if (picked?.[0]) onPatch({ mediaId: picked[0].id });
              }}
            >
              {block.mediaId ? 'Replace video' : 'Choose video'}
            </button>
          ) : null}
        </div>
      );

    case 'quote':
      return (
        <blockquote className="block block-quote">
          <Editable as="span" value={block.text} onChange={(value) => onPatch({ text: value })} editing={editing} multiline placeholder="A line worth keeping" />
          {block.attribution || editing ? (
            <cite>
              <Editable as="span" value={block.attribution} onChange={(value) => onPatch({ attribution: value })} editing={editing} placeholder="Attribution" />
            </cite>
          ) : null}
        </blockquote>
      );

    case 'cards':
      return (
        <div className="block">
          <div className="block-cards" style={{ '--cols': block.columns || 3 }}>
            {(block.items || []).map((item, index) => (
              <article key={item.id || index} className="block-card">
                {item.mediaId ? (
                  <Img
                    mediaId={item.mediaId}
                    alt={item.title || ''}
                    onClick={async () => {
                      if (!editing) return;
                      const id = await pickImage({ title: 'Card image' });
                      if (id) {
                        const items = [...block.items];
                        items[index] = { ...item, mediaId: id };
                        onPatch({ items });
                      }
                    }}
                    style={editing ? { cursor: 'pointer' } : undefined}
                  />
                ) : null}
                <div className="block-card-body">
                  <h3 className="block-card-title">
                    <Editable as="span" value={item.title} onChange={(value) => {
                      const items = [...block.items];
                      items[index] = { ...item, title: value };
                      onPatch({ items });
                    }} editing={editing} placeholder="Card title" />
                  </h3>
                  <p className="block-card-text">
                    <Editable as="span" value={item.text} onChange={(value) => {
                      const items = [...block.items];
                      items[index] = { ...item, text: value };
                      onPatch({ items });
                    }} editing={editing} multiline placeholder="Card description" />
                  </p>
                  {item.link ? (
                    /^https?:\/\//.test(item.link) ? (
                      <a className="block-card-link" href={item.link} target="_blank" rel="noopener noreferrer">Open →</a>
                    ) : (
                      <Link className="block-card-link" to={item.link}>Open →</Link>
                    )
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </div>
      );

    case 'button':
      return (
        <div className="block">
          {block.href ? (
            /^https?:\/\//.test(block.href) ? (
              <a className={`btn btn-${block.style === 'outline' ? 'outline' : 'primary'}`} href={block.href} target="_blank" rel="noopener noreferrer">
                {block.label || 'Open'}
              </a>
            ) : (
              <Link className={`btn btn-${block.style === 'outline' ? 'outline' : 'primary'}`} to={block.href}>
                {block.label || 'Open'}
              </Link>
            )
          ) : (
            <span className="muted small">Set a link in the section panel.</span>
          )}
        </div>
      );

    case 'separator':
      if (block.style === 'dots') return <div className="block block-separator is-dot">· · ·</div>;
      if (block.style === 'space') return <div className="block block-separator is-space" />;
      return <hr className="block block-separator" />;

    case 'embed':
      return (
        <div className="block">
          {block.url ? (
            <a className="block-embed" href={block.url} target="_blank" rel="noopener noreferrer">
              {block.imageId ? <Img mediaId={block.imageId} alt="" /> : <span className="block-embed-icon">↗</span>}
              <span className="block-embed-body">
                <span className="block-card-title">{block.title || block.url}</span>
                {block.description ? <span className="block-card-text">{block.description}</span> : null}
                <span className="block-embed-url">{block.url}</span>
              </span>
            </a>
          ) : (
            <span className="muted small">Add a URL in the section panel.</span>
          )}
        </div>
      );

    default:
      return null;
  }
}

export function BlocksSection({ section, content, hideHeader = false }) {
  const { editing, patchSectionContent } = useEditor();
  const blocks = section.content.blocks || [];

  if (!blocks.length) {
    return (
      <>
        <MaybeHeader show={hideHeader} section={section} />
        <SectionEmpty
          eyebrow="Page"
          title="This page is waiting."
          message="Compose it from text, photographs, a quote, a video or cards — one block at a time, in any order."
          action={
            editing ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => patchSectionContent(section.id, { blocks: [{ id: `bl_${Date.now()}`, type: 'text', text: 'Write something…', width: 'text' }] })}
              >
                Add the first block
              </button>
            ) : null
          }
          hint={editing ? 'More blocks can be added from the section settings panel.' : null}
        />
      </>
    );
  }

  return (
    <>
      <MaybeHeader show={hideHeader} section={section} />
      <div className="blocks">
      {blocks.map((block) => (
        <Block
          key={block.id}
          block={block}
          editing={editing}
          onPatch={(patch) =>
            patchSectionContent(
              section.id,
              { blocks: blocks.map((item) => (item.id === block.id ? { ...item, ...patch } : item)) },
              { mergeKey: `${block.id}:${Object.keys(patch).join(',')}` },
            )
          }
          />
        ))}
      </div>
    </>
  );
}

export default BlocksSection;
