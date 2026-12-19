import { uid } from '../../lib/id.js';
import { createPhoto } from '../../model/schema.js';
import { createStoryText, syncStoryWithPhotos } from '../../model/story.js';

/**
 * Pure operations on a single album. Keeping them here means the editor, the
 * manager and the tests all change an album the same way — no copy of the rules
 * quietly drifting in a component.
 *
 * Every function returns a new album object; the caller decides where it goes
 * (the visual editor's draft collection).
 */

const now = () => new Date().toISOString();

export function patchAlbum(album, changes) {
  return { ...album, ...changes, updatedAt: now() };
}

/** Point the page's hero at a photograph. Falls back to the first one. */
export function setCoverPhoto(album, photoId) {
  const exists = (album.photos || []).some((photo) => photo.id === photoId);
  return patchAlbum(album, { coverPhotoId: exists ? photoId : (album.photos?.[0]?.id || null) });
}

/** Append freshly uploaded media to the album and into the page flow. */
export function addPhotoRecords(album, records = []) {
  const created = records.map((record) => createPhoto({ mediaId: record.id || record.mediaId }));
  const photos = [...(album.photos || []), ...created];
  return patchAlbum(album, {
    photos,
    coverPhotoId: album.coverPhotoId || photos[0]?.id || null,
    story: syncStoryWithPhotos(album.story || [], photos),
  });
}

/** Photographs picked from the library already exist as media records. */
export function addMediaRecords(album, media = []) {
  return addPhotoRecords(album, media);
}

export function removePhoto(album, photoId) {
  const photos = (album.photos || []).filter((photo) => photo.id !== photoId);
  const story = (album.story || []).filter((block) => !(block.type === 'photo' && block.photoId === photoId));
  return patchAlbum(album, {
    photos,
    story,
    coverPhotoId: album.coverPhotoId === photoId ? (photos[0]?.id || null) : album.coverPhotoId,
  });
}

export function updatePhoto(album, photoId, changes) {
  return patchAlbum(album, {
    photos: (album.photos || []).map((photo) => (photo.id === photoId ? { ...photo, ...changes } : photo)),
  });
}

/** Replace a photograph in the page flow without touching its caption. */
export function replacePhotoMedia(album, photoId, mediaId) {
  return updatePhoto(album, photoId, { mediaId });
}

export function setStory(album, story) {
  return patchAlbum(album, { story });
}

export function setStoryLayout(album, storyLayout) {
  return patchAlbum(album, { storyLayout });
}

/** Insert a paragraph after `index` in the page flow (index -1 prepends). */
export function insertStoryText(album, index = -1, text = '') {
  const story = [...(album.story || [])];
  const block = createStoryText(text);
  const at = index < 0 ? story.length : Math.min(index + 1, story.length);
  story.splice(at, 0, block);
  return { album: setStory(album, story), blockId: block.id };
}

export function removeStoryBlock(album, blockId) {
  return setStory(album, (album.story || []).filter((block) => block.id !== blockId));
}

export function setBlockSize(album, blockId, size) {
  return setStory(
    album,
    (album.story || []).map((block) => (block.id === blockId ? { ...block, size } : block)),
  );
}

/**
 * A full copy: new album id, new photograph ids, and the page flow remapped so
 * both albums can be edited independently. The chosen cover is preserved.
 */
export function duplicateAlbum(album) {
  const idMap = new Map();
  const photos = (album.photos || []).map((photo) => {
    const id = uid('ph');
    idMap.set(photo.id, id);
    return { ...photo, id };
  });
  const story = (album.story || [])
    .map((block) => {
      if (block.type === 'text') return { ...block, id: uid('sb') };
      const photoId = idMap.get(block.photoId);
      return photoId ? { ...block, id: uid('sb'), photoId } : null;
    })
    .filter(Boolean);

  return {
    ...album,
    id: uid('al'),
    title: `${album.title || 'Untitled album'} (copy)`,
    photos,
    story,
    videos: (album.videos || []).map((video) => ({ ...video, id: uid('vi') })),
    coverPhotoId: idMap.get(album.coverPhotoId) || photos[0]?.id || null,
    featured: false,
    createdAt: now(),
    updatedAt: now(),
  };
}

/** How much there is to read — used as a quiet "reading time" line. */
export function albumWordCount(album) {
  const text = String(album?.description || '').replace(/<[^>]+>/g, ' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return words;
}

export default {
  patchAlbum,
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
  duplicateAlbum,
  albumWordCount,
};
