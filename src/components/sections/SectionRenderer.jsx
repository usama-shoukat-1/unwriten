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
export function SectionRenderer({ section, content, hideHeader = false }) {
  switch (section.type) {
    case 'hero':
      return <HeroSection section={section} content={content} />;
    case 'gallery':
      return <GallerySection section={section} content={content} nestedHeader={hideHeader} />;
    case 'memories':
      return <MemoriesSection section={section} content={content} nestedHeader={hideHeader} />;
    case 'thoughts':
      return <ThoughtsSection section={section} content={content} nestedHeader={hideHeader} />;
    case 'journey':
      return <JourneySection section={section} content={content} nestedHeader={hideHeader} />;
    case 'someday':
      return <SomedaySection section={section} content={content} nestedHeader={hideHeader} />;
    case 'quote':
      return <QuoteSection section={section} />;
    case 'blocks':
    default:
      return <BlocksSection section={section} content={content} hideHeader={hideHeader} />;
  }
}

export default SectionRenderer;
