import { createSampleCollections } from '../model/sample.js';

/**
 * Ingest the example archive (photographs included) and merge it into the
 * current draft. Samples are marked, so they can be removed again in one step
 * without touching anything the owner created.
 */
export async function loadSampleContent(editor, adapter, onProgress) {
  const sample = await createSampleCollections(adapter, onProgress);
  editor.update((content) => ({
    ...content,
    gallery: { ...(content.gallery || {}), photos: [...(content.gallery?.photos || []), ...((sample.gallery && sample.gallery.photos) || [])] },
    albums: [...content.albums, ...sample.albums],
    thoughts: [...content.thoughts, ...sample.thoughts],
    goals: [...content.goals, ...sample.goals],
    chapters: [...content.chapters, ...sample.chapters],
    sections: content.sections.map((section) =>
      section.type === 'hero' && !section.content.imageId
        ? { ...section, content: { ...section.content, imageId: sample.heroImageId } }
        : section,
    ),
  }));
  return sample;
}
