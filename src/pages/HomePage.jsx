import { useEffect } from 'react';
import { SectionList } from '../components/sections/SectionList.jsx';
import { useEditor } from '../state/EditorProvider.jsx';
import { homeSections } from '../model/schema.js';
import { useArchive } from '../state/ArchiveProvider.jsx';

export function HomePage() {
  const { viewContent } = useEditor();
  const { content } = useArchive();
  const sections = homeSections(viewContent);
  const site = viewContent?.site || content?.site;

  useEffect(() => {
    if (site?.name) document.title = `${site.name} — a personal archive`;
  }, [site?.name]);

  return (
    <div className="page-enter">
      <SectionList sections={sections} content={viewContent} />
    </div>
  );
}

export default HomePage;
