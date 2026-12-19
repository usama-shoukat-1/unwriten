import { useEffect } from 'react';
import { useEditor } from '../state/EditorProvider.jsx';
import { findSectionBySlug, navSections } from '../model/schema.js';
import { PageHeader } from '../components/navigation/PageHeader.jsx';
import { SectionRenderer } from '../components/sections/SectionRenderer.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import { formatCount } from '../lib/format.js';
import { goalStats, galleryPhotos, albumPhotoCount } from '../model/selectors.js';

function metaFor(section, content) {
  switch (section.type) {
    case 'gallery':
      return (
        <>
          <span>{formatCount(galleryPhotos(content).length, 'photograph')}</span>
          <span>no albums</span>
        </>
      );
    case 'memories':
      return (
        <>
          <span>{formatCount((content.albums || []).length, 'album')}</span>
          <span>{formatCount((content.albums || []).reduce((sum, album) => sum + albumPhotoCount(album), 0), 'photograph')}</span>
        </>
      );
    case 'thoughts':
      return <span>{formatCount(content.thoughts.length, 'entry')}</span>;
    case 'journey':
      return <span>{formatCount(content.chapters.length, 'chapter')}</span>;
    case 'someday': {
      const stats = goalStats(content.goals);
      return (
        <>
          <span>{formatCount(stats.total, 'task')}</span>
          <span>{stats.done} of {stats.total} done · {stats.percent}%</span>
        </>
      );
    }
    default:
      return null;
  }
}

export function SectionPage({ slug }) {
  const { viewContent } = useEditor();
  const section = findSectionBySlug(viewContent, slug);

  useEffect(() => {
    if (section) document.title = `${section.title || section.navLabel} — ${viewContent.site.name}`;
  }, [section, viewContent.site.name]);

  if (!section) {
    return <NotFoundPage title="Section not found" message="This section may have been renamed or removed." />;
  }

  // Position in the site navigation ("02"), shown in the page masthead.
  const nav = navSections(viewContent);
  const navIndex = nav.findIndex((item) => item.id === section.id);
  // Home is 01 in the site menu, so the first section is 02 — same numbering.
  const pageIndex = navIndex >= 0 ? String(navIndex + 2).padStart(2, '0') : null;

  const width = section.layout?.width || 'wide';
  const containerClass = width === 'full' ? 'container-full' : width === 'narrow' ? 'container-narrow' : 'container';
  const isHero = section.type === 'hero';

  return (
    <div className="page-enter" key={section.id}>
      {!isHero ? <PageHeader section={section} meta={metaFor(section, viewContent)} index={pageIndex} /> : null}
      <section className="section section-focused" style={section.background?.type === 'color' ? { background: section.background.color } : undefined}>
        {isHero ? (
          <SectionRenderer section={section} content={viewContent} />
        ) : (
          <div className={containerClass}>
            <SectionRenderer section={section} content={viewContent} hideHeader />
          </div>
        )}
      </section>
    </div>
  );
}

export default SectionPage;
