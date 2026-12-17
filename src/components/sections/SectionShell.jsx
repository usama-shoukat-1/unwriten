import { useMemo } from 'react';
import { SectionRenderer } from './SectionRenderer.jsx';
import { Img } from '../common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { SECTION_TYPES } from '../../model/schema.js';
import { sectionIsEmpty } from '../../model/selectors.js';
import { useInView, useParallax } from '../../lib/hooks.js';
import { IconButton } from '../common/controls.jsx';

/**
 * Section frame: background layer, container width, scroll reveal and — in
 * Edit Mode — the on-canvas toolbar and drag handle.
 */
export function SectionShell({ section, content, sortable, pageMode = false }) {
  const editor = useEditor();
  const { editing, preview, selectedSectionId, setSelectedSectionId, duplicateSection, deleteSection, shiftSection, toggleSectionVisible, setAddTarget } = editor;
  const isActive = selectedSectionId === section.id;
  const hidden = section.visible === false;
  const motion = content?.site?.theme?.motion || {};
  // threshold 0 (not a ratio): a section taller than the viewport would never
  // reach an 8% intersection and would stay invisible forever.
  const [revealRef, inView] = useInView({ once: true, threshold: 0, rootMargin: '0px 0px -10% 0px' });
  const parallaxRef = useParallax(0.06, Boolean(section.background?.type === 'image' && motion.enabled && motion.parallax));

  const width = section.layout?.width || 'wide';
  const containerClass = width === 'full' ? 'container-full' : width === 'narrow' ? 'container-narrow' : 'container';
  // The hero paints its own full-bleed background and its own container; adding
  // another padded container here made it narrower and pushed the page down.
  const contentClass = section.type === 'hero' ? 'section-bleed' : containerClass;

  const bgStyle = useMemo(() => {
    const bg = section.background || {};
    if (bg.type === 'color' && bg.color) return { background: bg.color };
    return undefined;
  }, [section.background]);

  if (hidden && !editing) return null;

  const sectionBlend = section.type === 'hero' ? ' section-hero' : '';
  const empty = sectionIsEmpty(section, content);
  // In the visitor's view an empty section shows only the designed plate, so
  // the page stays short and the plate reads as the section's own introduction.
  const quietEmpty = empty && !(editing && !preview);

  return (
    <section
      id={`section-${section.slug}`}
      className={`section section-${section.type} ${empty ? 'is-empty' : ''} ${quietEmpty ? 'is-empty-quiet' : ''} ${section.layout?.paddingTop === 0 ? 'section-tight' : ''} ${hidden ? 'is-section-hidden' : ''} ${isActive ? 'is-selected-section' : ''} ${sectionBlend}`}
      data-section-id={section.id}
      style={bgStyle}
    >
      {section.background?.type === 'image' && section.background.imageId ? (
        <div className="section-bg">
          <span ref={parallaxRef} className="parallax-layer">
            <Img mediaId={section.background.imageId} alt="" />
          </span>
          <span className="section-bg-overlay" style={{ '--overlay': section.background.overlay ?? 0.6 }} />
        </div>
      ) : null}

      {editing && !preview ? (
        <div className="section-edit-bar" data-role="section-toolbar">
          <button type="button" className="section-drag" aria-label="Drag to reorder section" {...(sortable?.handle || {})}>
            ⠿
          </button>
          <span className="section-edit-type">{SECTION_TYPES[section.type]?.label || section.type}</span>
          <span className="section-edit-name">{section.title || section.navLabel}</span>
          {hidden ? <span className="section-edit-badge">hidden</span> : null}
          <div className="section-edit-actions">
            <button type="button" className="section-edit-action" onClick={() => setSelectedSectionId(section.id)}>
              Edit
            </button>
            <button type="button" className="section-edit-action" onClick={() => shiftSection(section.id, -1)} aria-label="Move section up">↑</button>
            <button type="button" className="section-edit-action" onClick={() => shiftSection(section.id, 1)} aria-label="Move section down">↓</button>
            <button type="button" className="section-edit-action" onClick={() => duplicateSection(section.id)}>Duplicate</button>
            <button type="button" className="section-edit-action" onClick={() => toggleSectionVisible(section.id)}>{hidden ? 'Show' : 'Hide'}</button>
            <button type="button" className="section-edit-action is-danger" onClick={() => deleteSection(section.id)}>Delete</button>
          </div>
        </div>
      ) : null}

      <div
        ref={revealRef}
        className={`${contentClass} ${section.layout?.align === 'center' ? 'align-center' : ''} ${section.type === 'hero' || motion.reveal === false ? '' : 'reveal'} ${inView || editing || motion.reveal === false ? 'is-in' : ''}`}
        {...(sortable?.row || {})}
        onClick={editing && !preview ? () => setSelectedSectionId(section.id) : undefined}
        style={editing && !preview ? { cursor: 'default' } : undefined}
      >
        {pageMode ? <SectionRenderer section={section} content={content} hideHeader /> : <SectionRenderer section={section} content={content} />}
      </div>

      {editing && !preview ? (
        <div className="container">
          <button type="button" className="section-add-inline" onClick={() => setAddTarget(content.sections.findIndex((item) => item.id === section.id) + 1)}>
            + Add a section here
          </button>
        </div>
      ) : null}
    </section>
  );
}

export default SectionShell;
