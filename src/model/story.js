/**
 * The composition of a memory page.
 *
 * A memory owns an ordered `story`: a list of blocks that is either a photograph
 * (`type: 'photo'`, referencing a photo in `memory.photos`) or a paragraph of
 * text written between the photographs (`type: 'text'`). The block `size` is the
 * visual weight of a photograph on the page:
 *
 *   full      edge-to-edge, the immersive shot
 *   wide      container width, 3:2
 *   half      two photographs side by side
 *   third     three photographs in a row
 *   portrait  a narrow 4:5 frame, offset to one side
 *
 * Memories written before this model existed have no `story`; their photographs
 * are turned into a rhythm automatically (see `storyFromPhotos`), so nothing is
 * lost and every old memory still gets a designed page.
 */
import { uid } from '../lib/id.js';

export const STORY_SIZES = ['full', 'wide', 'half', 'third', 'portrait'];
export const STORY_SIZE_LABELS = {
  full: 'Full',
  wide: 'Wide',
  half: 'Half',
  third: 'Third',
  portrait: 'Portrait',
};
export const STORY_LAYOUTS = ['editorial', 'immersive', 'diary'];
export const STORY_LAYOUT_LABELS = {
  editorial: 'Editorial — varied rhythm',
  immersive: 'Immersive — large photographs',
  diary: 'Diary — close and quiet',
};

/** The rhythm used when a memory has no explicit arrangement. */
const SIZE_CYCLE = ['wide', 'half', 'half', 'portrait', 'full', 'wide', 'third', 'third', 'third'];

export const isStorySize = (value) => STORY_SIZES.includes(value);

export function createStoryText(text = '') {
  return { id: uid('sb'), type: 'text', text: String(text) };
}

export function createStoryPhoto(photoId, size = 'wide') {
  return { id: uid('sb'), type: 'photo', photoId, size: isStorySize(size) ? size : 'wide' };
}

export function normalizeStoryBlock(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'text') {
    const text = String(raw.text ?? raw.body ?? '');
    if (!text.trim()) return null;
    return { id: raw.id || uid('sb'), type: 'text', text };
  }
  if (raw.type === 'photo') {
    const photoId = raw.photoId || raw.id_photo || null;
    if (!photoId) return null;
    return {
      id: raw.id || uid('sb'),
      type: 'photo',
      photoId,
      size: isStorySize(raw.size) ? raw.size : 'wide',
    };
  }
  return null;
}

/**
 * Turn a photo list into a page rhythm. `excludePhotoId` keeps the cover out of
 * the flow — it is already the hero of the page.
 */
export function storyFromPhotos(photos = [], { excludePhotoId = null } = {}) {
  const flow = (photos || []).filter((photo) => photo?.id && photo.id !== excludePhotoId);
  return flow.map((photo, index) => ({
    id: `derived-${photo.id}`,
    type: 'photo',
    photoId: photo.id,
    size: SIZE_CYCLE[index % SIZE_CYCLE.length],
  }));
}

/**
 * Reconcile an authored story with the current photo list:
 *  - paragraphs are always kept, in place;
 *  - photo blocks whose photograph was removed are dropped;
 *  - photographs that are not arranged anywhere yet are appended at the end.
 */
export function syncStoryWithPhotos(story = [], photos = []) {
  const photoIds = new Set((photos || []).map((photo) => photo.id));
  const kept = (story || [])
    .filter((block) => block && (block.type !== 'photo' || photoIds.has(block.photoId)))
    .map((block) => ({ ...block }));
  const arranged = new Set(kept.filter((block) => block.type === 'photo').map((block) => block.photoId));
  const missing = (photos || []).filter((photo) => !arranged.has(photo.id));
  const offset = kept.filter((block) => block.type === 'photo').length;
  missing.forEach((photo, index) => {
    kept.push({
      id: `derived-${photo.id}`,
      type: 'photo',
      photoId: photo.id,
      size: SIZE_CYCLE[(offset + index) % SIZE_CYCLE.length],
    });
  });
  return kept;
}

/** Group consecutive half/third blocks so they can share a row. */
export function groupStoryBlocks(blocks = []) {
  const groups = [];
  let run = null;
  for (const block of blocks) {
    const rowSize = block.type === 'photo' && (block.size === 'half' || block.size === 'third') ? block.size : null;
    if (rowSize) {
      if (run && run.size === rowSize) run.blocks.push(block);
      else {
        run = { id: `row-${block.id}`, size: rowSize, blocks: [block] };
        groups.push(run);
      }
      // A half row holds two, a third row holds three.
      if (run.blocks.length >= (rowSize === 'half' ? 2 : 3)) run = null;
    } else {
      run = null;
      groups.push({ id: `single-${block.id}`, size: null, blocks: [block] });
    }
  }
  return groups;
}

export const storyPhotoBlocks = (blocks = []) => blocks.filter((block) => block?.type === 'photo');

export default {
  STORY_SIZES,
  STORY_SIZE_LABELS,
  STORY_LAYOUTS,
  STORY_LAYOUT_LABELS,
  createStoryText,
  createStoryPhoto,
  normalizeStoryBlock,
  storyFromPhotos,
  syncStoryWithPhotos,
  groupStoryBlocks,
};
