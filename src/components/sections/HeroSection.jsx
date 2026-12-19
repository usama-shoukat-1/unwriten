import { useMemo } from 'react';
import { Editable } from '../common/Editable.jsx';
import { Img } from '../common/Img.jsx';
import { Link } from '../../lib/router.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useParallax } from '../../lib/hooks.js';

function nextTarget(content, section) {
  const rest = content.sections.filter((s) => s.id !== section.id && s.visible !== false && s.showInNav);
  if (rest.length) return `/s/${rest[0].slug}`;
  return '/';
}

export function HeroSection({ section, content }) {
  const { editing, patchSectionContent, pickImage } = useEditor();
  const c = section.content;
  const patch = (key) => (value) => patchSectionContent(section.id, { [key]: value }, { mergeKey: `${section.id}:hero:${key}` });

  const target = useMemo(() => {
    const raw = (c.ctaTarget || '').trim();
    if (!raw) return nextTarget(content, section);
    if (raw.startsWith('#')) return raw.slice(1);
    if (raw.startsWith('/')) return raw;
    if (/^https?:\/\//.test(raw)) return raw;
    return `/s/${raw}`;
  }, [c.ctaTarget, content, section]);

  const motion = content.site?.theme?.motion || {};
  const parallaxRef = useParallax(0.05, Boolean(motion.enabled && motion.parallax));

  const layout = c.layout || 'split';
  const heroClass = `hero hero-${layout === 'overlay' ? 'overlay' : layout === 'center' ? 'center' : 'default'} hero-${c.height || 'tall'}`;

  const chooseImage = async () => {
    if (!editing) return;
    const id = await pickImage({ title: 'Hero photograph' });
    if (id) patchSectionContent(section.id, { imageId: id });
  };

  const nextOnPage = useMemo(
    () => content.sections.find((item) => item.id !== section.id && item.visible !== false) || null,
    [content.sections, section.id],
  );

  const scrollOn = () => {
    if (!nextOnPage) return;
    const node = document.getElementById(`section-${nextOnPage.slug}`);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const indexSections = useMemo(
    () => content.sections.filter((item) => item.type !== 'hero' && item.visible !== false).slice(0, 5),
    [content.sections],
  );

  const countFor = (type) => {
    if (type === 'gallery') return (content.gallery?.photos || []).length;
    if (type === 'memories') return (content.albums || []).length;
    if (type === 'thoughts') return content.thoughts.length;
    if (type === 'journey') return content.chapters.length;
    if (type === 'someday') return content.goals.length;
    return '';
  };

  const showIndex = layout !== 'center' && !c.imageId && indexSections.length > 0;

  const heroIndex = showIndex ? (
    <aside className="hero-index" aria-label="Inside this archive">
      <p className="hero-index-title">Inside the archive</p>
      <ul className="hero-index-list">
        {indexSections.map((item, position) => (
          <li key={item.id}>
            <Link to={`/s/${item.slug}`} className="hero-index-row">
              <span className="hero-index-num">{String(position + 1).padStart(2, '0')}</span>
              <span className="hero-index-label">{item.navLabel || item.title || item.slug}</span>
              <span className="hero-index-count">{countFor(item.type)}</span>
              <span className="hero-index-arrow" aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  ) : null;

  const meta = (
    <div className="hero-meta">
      <span>{(content.gallery?.photos || []).length} photographs</span>
      <span>{(content.albums || []).length} albums</span>
      <span>{(content.thoughts || []).length} thoughts</span>
      {editing ? <span className="muted">(live counts)</span> : null}
    </div>
  );

  const copy = (
    <div className="hero-copy">
      <Editable as="p" className="eyebrow eyebrow-accent hero-kicker" value={c.kicker} onChange={patch('kicker')} editing={editing} placeholder="A small kicker" />
      <Editable as="h1" className="hero-title" value={c.headline} onChange={patch('headline')} editing={editing} placeholder="Your opening line" />
      <Editable as="p" className="hero-sub" value={c.subheadline} onChange={patch('subheadline')} editing={editing} multiline placeholder="One or two sentences about this archive…" />
      <div className="hero-actions">
        {editing ? (
          c.showCta === false ? null : (
            <Editable
              as="span"
              className="text-link hero-cta-edit"
              value={c.ctaLabel}
              onChange={patch('ctaLabel')}
              editing
              placeholder="Button label"
            />
          )
        ) : c.showCta === false ? null : /^https?:\/\//.test(target) ? (
          <a className="btn btn-outline" href={target} target="_blank" rel="noopener noreferrer">
            {c.ctaLabel || 'Enter the archive'} →
          </a>
        ) : (
          <Link className="btn btn-outline" to={target}>
            {c.ctaLabel || 'Enter the archive'} →
          </Link>
        )}
        {nextOnPage ? (
          <button type="button" className="link-underline small muted scroll-link" onClick={scrollOn}>
            Scroll to explore
          </button>
        ) : (
          <Link className="link-underline small muted" to={nextTarget(content, section)}>
            Scroll to explore
          </Link>
        )}
      </div>
      {meta}
    </div>
  );

  if (layout === 'overlay') {
    return (
      <section className={`${heroClass} section`} id={`section-${section.slug}`} data-section>
        <div className="hero-veil" onClick={chooseImage} role={editing ? 'button' : undefined} tabIndex={editing ? 0 : undefined}>
          {c.imageId ? (
            <span ref={parallaxRef} className="parallax-layer" style={{ position: 'absolute', inset: '-8% 0' }}>
              <Img mediaId={c.imageId} alt="" priority fit="cover" />
            </span>
          ) : editing ? (
            <div className="hero-placeholder">Choose a hero photograph</div>
          ) : null}
        </div>
        <div className="container">{copy}</div>
        {c.showScrollHint && !editing ? (
          <div className="scroll-hint" aria-hidden="true">
            <span>Scroll</span>
            <span className="scroll-hint-line" />
          </div>
        ) : null}
        {editing && !c.imageId ? <p className="hero-edit-hint">Click the backdrop to choose a photograph</p> : null}
      </section>
    );
  }

  return (
    <section className={`${heroClass} section`} id={`section-${section.slug}`} data-section>
      <div className="container">
        <div className={`hero-grid ${!c.imageId && !editing && !showIndex ? 'no-media' : ''}`}>
          {copy}
          {layout !== 'center' && !c.imageId && !editing ? heroIndex : null}
          {layout !== 'center' && (c.imageId || editing) ? (
            <div className="hero-media">
              {c.imageId || editing ? (
                <span className="hero-media-inner" ref={parallaxRef}>
                  <Img
                    mediaId={c.imageId}
                    alt={c.imageAlt || 'Opening photograph'}
                    ratio="4 / 5"
                    priority
                    onClick={chooseImage}
                    style={editing ? { cursor: 'pointer' } : undefined}
                  />
                </span>
              ) : (
                <div className="hero-empty-frame">
                  <span className="eyebrow">No photograph yet</span>
                  <p className="small muted">Enter Edit Mode and click “Edit section” to add one.</p>
                </div>
              )}
              <span className="hero-media-frame" aria-hidden="true" />
            </div>
          ) : null}
        </div>
      </div>
      {c.showScrollHint && !editing ? (
        <div className="scroll-hint" aria-hidden="true">
          <span>Scroll</span>
          <span className="scroll-hint-line" />
        </div>
      ) : null}
    </section>
  );
}

export default HeroSection;
