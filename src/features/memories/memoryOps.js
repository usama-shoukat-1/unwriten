import { uid } from '../../lib/id.js';
import { createPhoto } from '../../model/schema.js';
import { createStoryText, syncStoryWithPhotos } from '../../model/story.js';

/**
 * Pure operations on a single memory. Keeping them here means the editor, the
 * manager and the tests all change a memory the same way — no copy of the rules
 * quietly drifting in a component.
 *
 * Every function returns a new memory object; the caller decides where it goes
 * (the visual editor's draft collection).
 */

const now = () => new Date().toISOString();

export function patchMemory(memory, changes) {
  return { ...memory, ...changes, updatedAt: now() };
}

/** Point the page's hero at a photograph. Falls back to the first one. */
export function setCoverPhoto(memory, photoId) {
  const exists = (memory.photos || []).some((photo) => photo.id === photoId);
  return patchMemory(memory, { coverPhotoId: exists ? photoId : (memory.photos?.[0]?.id || null) });
}

/** Append freshly uploaded media to the memory and into the page flow. */
export function addPhotoRecords(memory, records = []) {
  const created = records.map((record) => createPhoto({ mediaId: record.id || record.mediaId }));
  const photos = [...(memory.photos || []), ...created];
  return patchMemory(memory, {
    photos,
    coverPhotoId: memory.coverPhotoId || photos[0]?.id || null,
    story: syncStoryWithPhotos(memory.story || [], photos),
  });
}

/** Photographs picked from the library already exist as media records. */
export function addMediaRecords(memory, media = []) {
  return addPhotoRecords(memory, media);
}

export function removePhoto(memory, photoId) {
  const photos = (memory.photos || []).filter((photo) => photo.id !== photoId);
  const story = (memory.story || []).filter((block) => !(block.type === 'photo' && block.photoId === photoId));
  return patchMemory(memory, {
    photos,
    story,
    coverPhotoId: memory.coverPhotoId === photoId ? (photos[0]?.id || null) : memory.coverPhotoId,
  });
}

export function updatePhoto(memory, photoId, changes) {
  return patchMemory(memory, {
    photos: (memory.photos || []).map((photo) => (photo.id === photoId ? { ...photo, ...changes } : photo)),
  });
}

/** Replace a photograph in the page flow without touching its caption. */
export function replacePhotoMedia(memory, photoId, mediaId) {
  return updatePhoto(memory, photoId, { mediaId });
}

export function setStory(memory, story) {
  return patchMemory(memory, { story });
}

export function setStoryLayout(memory, storyLayout) {
  return patchMemory(memory, { storyLayout });
}

/** Insert a paragraph after `index` in the page flow (index -1 prepends). */
export function insertStoryText(memory, index = -1, text = '') {
  const story = [...(memory.story || [])];
  const block = createStoryText(text);
  const at = index < 0 ? story.length : Math.min(index + 1, story.length);
  story.splice(at, 0, block);
  return { memory: setStory(memory, story), blockId: block.id };
}

export function removeStoryBlock(memory, blockId) {
  return setStory(memory, (memory.story || []).filter((block) => block.id !== blockId));
}

export function setBlockSize(memory, blockId, size) {
  return setStory(
    memory,
    (memory.story || []).map((block) => (block.id === blockId ? { ...block, size } : block)),
  );
}

/**
 * A full copy: new memory id, new photograph ids, and the page flow remapped so
 * both memories can be edited independently. The chosen cover is preserved.
 */
export function duplicateMemory(memory) {
  const idMap = new Map();
  const photos = (memory.photos || []).map((photo) => {
    const id = uid('ph');
    idMap.set(photo.id, id);
    return { ...photo, id };
  });
  const story = (memory.story || [])
    .map((block) => {
      if (block.type === 'text') return { ...block, id: uid('sb') };
      const photoId = idMap.get(block.photoId);
      return photoId ? { ...block, id: uid('sb'), photoId } : null;
    })
    .filter(Boolean);

  return {
    ...memory,
    id: uid('me'),
    title: `${memory.title || 'Untitled memory'} (copy)`,
    photos,
    story,
    videos: (memory.videos || []).map((video) => ({ ...video, id: uid('vi') })),
    coverPhotoId: idMap.get(memory.coverPhotoId) || photos[0]?.id || null,
    featured: false,
    createdAt: now(),
    updatedAt: now(),
  };
}

/** How much there is to read — used as a quiet "reading time" line. */
export function memoryWordCount(memory) {
  const text = String(memory?.description || '').replace(/<[^>]+>/g, ' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return words;
}

export default {
  patchMemory,
  setCoverPhoto,
  addPhotoRecords,
  addMediaRecords,
  removePhoto,
  updatePhoto,
  replacePhotoMedia,
  setStory,
  setStoryLayout,
  insertStoryText,
  removeStoryBlock,
  setBlockSize,
  duplicateMemory,
  memoryWordCount,
};
