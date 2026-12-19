import { truncate } from '../lib/format.js';
import { storyFromPhotos, syncStoryWithPhotos } from './story.js';
import { photoRatio } from './schema.js';

/* ------------------------------------------------------------------ */
/* Gallery — one flat photography collection                           */
/* ------------------------------------------------------------------ */

export const galleryPhotos = (content) => (content?.gallery?.photos || []).filter(Boolean);

/** Display ratio of a gallery photograph, when its size is known. */
export const galleryPhotoRatio = (photo) => photoRatio(photo);

export const toLightboxItem = (photo, extra = {}) => ({
  id: photo.id,
  mediaId: photo.mediaId,
  url: photo.url || null,
  caption: photo.caption || '',
  alt: photo.alt || photo.caption || '',
  date: photo.date || '',
  location: photo.location || '',
  kind: extra.kind || 'image',
  ...extra,
});

export const galleryLightboxItems = (content) => galleryPhotos(content).map((photo) => toLightboxItem(photo));

/* ------------------------------------------------------------------ */
/* Albums (Memories)                                                   */
/* ------------------------------------------------------------------ */

export const albumCoverPhoto = (album) => {
  if (!album?.photos?.length) return null;
  return album.photos.find((photo) => photo.id === album.coverPhotoId) || album.photos[0];
};

export const albumPhotosForLightbox = (album) => (album?.photos || []).map((photo) => toLightboxItem(photo));

export const visibleAlbums = (content) => (content?.albums || []).filter((album) => album.visible !== false);

/**
 * Albums in the owner's order — newest date first when dates exist, otherwise
 * the stored order. `order` is what drag-to-reorder writes.
 */
export const sortedAlbums = (content) =>
  [...visibleAlbums(content)].sort((a, b) => {
    const orderA = Number(a.order) || 0;
    const orderB = Number(b.order) || 0;
    const dateA = String(a.date || '');
    const dateB = String(b.date || '');
    if (dateA && dateB && dateA !== dateB) return dateB.localeCompare(dateA);
    if (orderA !== orderB) return orderA - orderB;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });

/**
 * The shortcuts above the albums. Derived from the album records themselves —
 * there is no separate list of filters to keep in step, so creating, renaming or
 * deleting an album changes the shortcuts in the same render.
 */
export const albumFilters = (albums = []) => albums.map((album) => ({ id: album.id, label: album.title || 'Untitled album' }));

export const albumPhotoCount = (album) => (album?.photos || []).length;

/**
 * The ordered page of an album. Authored blocks win; anything else falls back to
 * a rhythm derived from the photographs, so an album with no written arrangement
 * still opens as a properly composed page and every photograph appears.
 */
export const albumStory = (album) => {
  if (!album) return [];
  const photos = album.photos || [];
  if (!(album.story || []).length) {
    return storyFromPhotos(photos, { excludePhotoId: albumCoverPhoto(album)?.id || null });
  }
  return syncStoryWithPhotos(album.story, photos);
};

/** The page flow excludes the cover — it is already the hero of the page. */
export const albumFlowStory = (album) => {
  const coverId = albumCoverPhoto(album)?.id || null;
  return albumStory(album).filter((block) => !(block.type === 'photo' && block.photoId === coverId));
};

const stripMarkup = (html = '') =>
  String(html)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** The line used on the album cards: custom excerpt first, then the writing. */
export const albumExcerpt = (album, length = 190) => {
  const custom = String(album?.excerpt || '').trim();
  if (custom) return custom;
  return truncate(stripMarkup(album?.description || ''), length);
};

export const albumPlainText = (album) => stripMarkup(album?.description || '');

/** Where this album sits in the shelf, for the previous/next navigation. */
export const adjacentAlbums = (content, id) => {
  const list = sortedAlbums(content);
  const index = list.findIndex((album) => album.id === id);
  if (index === -1) return { index: -1, total: list.length, previous: null, next: null };
  return {
    index,
    total: list.length,
    previous: list[index - 1] || null,
    next: list[index + 1] || null,
  };
};

/* ------------------------------------------------------------------ */
/* Thoughts                                                            */
/* ------------------------------------------------------------------ */

export const visibleThoughts = (content) => (content.thoughts || []).filter((thought) => thought.visible !== false);

export const sortedThoughts = (content) =>
  [...visibleThoughts(content)].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

export const thoughtExcerpt = (thought, length = 220) => truncate(thought?.body || '', length);

/* ------------------------------------------------------------------ */
/* Someday tasks                                                       */
/* ------------------------------------------------------------------ */

/**
 * Tasks keep the owner's order. Completed tasks stay where they are (struck
 * through), so ticking never moves a line out from under the pointer.
 */
export const sortedGoals = (goals = []) =>
  [...goals].sort((a, b) => {
    const orderA = Number(a.order);
    const orderB = Number(b.order);
    if (Number.isFinite(orderA) && Number.isFinite(orderB) && orderA !== orderB) return orderA - orderB;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });

/** Progress is always computed — never stored as a percentage. */
export const goalStats = (goals = []) => {
  const total = goals.length;
  const done = goals.filter((goal) => goal.completed).length;
  return { total, done, open: total - done, percent: total ? Math.round((done / total) * 100) : 0 };
};

export const nextGoalOrder = (goals = []) =>
  goals.reduce((max, goal) => Math.max(max, Number(goal.order) || 0), 0) + 1;

/* ------------------------------------------------------------------ */
/* Journey                                                             */
/* ------------------------------------------------------------------ */

export const sortedChapters = (chapters) =>
  [...chapters].sort((a, b) => {
    const orderA = Number(a.order) || 0;
    const orderB = Number(b.order) || 0;
    if (orderA !== orderB) return orderA - orderB;
    return String(a.date || '').localeCompare(String(b.date || ''));
  });

/** Chapters generated from albums, grouped by year — used when the section allows it. */
export const autoChaptersFromAlbums = (content) => {
  const albums = sortedAlbums(content).filter((album) => album.date);
  const groups = new Map();
  for (const album of albums) {
    const key = String(album.date).slice(0, 4) || 'Undated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(album);
  }
  return [...groups.entries()]
    .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
    .map(([year, items]) => ({
      id: `auto_${year}`,
      auto: true,
      dateLabel: year,
      title: `${items.length} ${items.length === 1 ? 'album' : 'albums'} from ${year}`,
      description: '',
      location: '',
      status: Number(year) > new Date().getFullYear() ? 'future' : 'past',
      albums: items,
      photos: items.flatMap((album) => album.photos || []).slice(0, 6),
      albumIds: items.map((album) => album.id),
    }));
};

export const chapterPhotos = (chapter, content) => {
  const direct = (chapter.photoIds || [])
    .map((mediaId) => ({ id: mediaId, mediaId }))
    .filter((photo) => photo.mediaId);
  const fromAlbums = (chapter.albumIds || []).flatMap((albumId) => {
    const album = (content.albums || []).find((item) => item.id === albumId);
    return album ? album.photos || [] : [];
  });
  const unique = new Map();
  [...direct, ...fromAlbums].forEach((photo) => {
    const key = photo.mediaId || photo.id;
    if (key && !unique.has(key)) unique.set(key, photo);
  });
  return [...unique.values()];
};

/** Every photograph in the archive, however it is filed. */
export const totalPhotos = (content) =>
  galleryPhotos(content).length + (content.albums || []).reduce((sum, album) => sum + (album.photos?.length || 0), 0);

/* ------------------------------------------------------------------ */
/* Section state                                                       */
/* ------------------------------------------------------------------ */

/**
 * True when a section has nothing to show yet. Used for tighter spacing and
 * the designed empty state, never to hide the section itself.
 */
export function sectionIsEmpty(section, content) {
  if (!section || !content) return false;
  switch (section.type) {
    case 'gallery':
      return galleryPhotos(content).length === 0;
    case 'memories':
      return (content.albums || []).length === 0;
    case 'thoughts':
      return !(content.thoughts || []).length;
    case 'journey': {
      const automatic = section.content?.source === 'auto' || section.content?.source === 'both';
      if (automatic && (content.albums || []).length) return false;
      return !(content.chapters || []).length;
    }
    case 'someday':
      return !(content.goals || []).length;
    case 'blocks':
      return !(section.content?.blocks || []).length;
    default:
      return false;
  }
}

/** Slug of the first section of a given type, with a safe fallback. */
export const sectionSlugFor = (content, type, fallback = '') => {
  const section = (content?.sections || []).find((item) => item.type === type && item.visible !== false) || (content?.sections || []).find((item) => item.type === type);
  return section ? `/s/${section.slug}` : fallback || '/';
};

export const findAlbum = (content, id) => (content?.albums || []).find((album) => album.id === id) || null;
export const findThought = (content, id) => (content?.thoughts || []).find((thought) => thought.id === id) || null;
