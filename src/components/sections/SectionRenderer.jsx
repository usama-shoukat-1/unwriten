import { HeroSection } from './HeroSection.jsx';
import { GallerySection } from './GallerySection.jsx';
import { MemoriesSection } from './MemoriesSection.jsx';
import { ThoughtsSection } from './ThoughtsSection.jsx';
import { JourneySection } from './JourneySection.jsx';
import { SomedaySection } from './SomedaySection.jsx';
import { BlocksSection } from './BlocksSection.jsx';
import { QuoteSection } from './QuoteSection.jsx';

/**
 * The single switch between a section's data and its visuals.
 * New section types only need an entry here plus a schema default.
 */
/**
 * `hideHeader` means "this section is the body of a dedicated page": the page
 * already rendered the title/intro/counts in its own masthead, so the section
 * must not repeat them. Every section component takes `hideHeader` — passing a
 * different prop name here silently dropped it and the title rendered twice.
 */
export function SectionRenderer({ section, content, hideHeader = false }) {
  switch (section.type) {
    case 'hero':
      return <HeroSection section={section} content={content} />;
    case 'gallery':
      return <GallerySection section={section} content={content} hideHeader={hideHeader} />;
    case 'memories':
      return <MemoriesSection section={section} content={content} hideHeader={hideHeader} />;
    case 'thoughts':
      return <ThoughtsSection section={section} content={content} hideHeader={hideHeader} />;
    case 'journey':
      return <JourneySection section={section} content={content} hideHeader={hideHeader} />;
    case 'someday':
      return <SomedaySection section={section} content={content} hideHeader={hideHeader} />;
    case 'quote':
      return <QuoteSection section={section} />;
    case 'blocks':
    default:
      return <BlocksSection section={section} content={content} hideHeader={hideHeader} />;
  }
}

export default SectionRenderer;
