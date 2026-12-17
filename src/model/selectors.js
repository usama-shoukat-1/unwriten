import { truncate } from '../lib/format.js';

export const albumCoverPhoto = (album) => {
  if (!album?.photos?.length) return null;
  return album.photos.find((p) => p.id === album.coverPhotoId) || album.photos[0];
};

export const memoryCoverPhoto = (memory) => {
  if (!memory) return null;
  return memory.photos?.find((p) => p.id === memory.coverPhotoId) || memory.photos?.[0] || null;
};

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

export const albumPhotosForLightbox = (album) =>
  (album?.photos || []).map((photo) => toLightboxItem(photo));

export const albumCategories = (albums) => {
  const set = new Set();
  albums.forEach((album) => {
    (album.categories || []).forEach((category) => category && set.add(category));
    (album.tags || []).forEach((tag) => tag && set.add(tag));
  });
  return [...set];
};

export const filterAlbums = (albums, { query = '', category = '' } = {}) => {
  const q = query.trim().toLowerCase();
  return albums.filter((album) => {
    if (album.visible === false) return false;
    if (category && ![...(album.categories || []), ...(album.tags || [])].some((c) => c.toLowerCase() === category.toLowerCase())) return false;
    if (!q) return true;
    const haystack = [album.title, album.subtitle, album.description, ...(album.tags || []), ...(album.categories || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
};

export const visibleMemories = (content) => (content.memories || []).filter((memory) => memory.visible !== false);

export const sortedMemories = (content) =>
  [...visibleMemories(content)].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

export const visibleThoughts = (content) => (content.thoughts || []).filter((thought) => thought.visible !== false);

export const sortedThoughts = (content) =>
  [...visibleThoughts(content)].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

export const thoughtExcerpt = (thought, length = 220) => truncate(thought?.body || '', length);

export const sortedGoals = (goals, { completedFirst = false } = {}) => {
  const rank = { high: 0, normal: 1, low: 2 };
  return [...goals].sort((a, b) => {
    if (a.completed !== b.completed) {
      if (completedFirst) return a.completed ? -1 : 1;
      return a.completed ? 1 : -1;
    }
    const priority = (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1);
    if (priority !== 0) return priority;
    const orderA = Number(a.order) || 0;
    const orderB = Number(b.order) || 0;
    if (orderA !== orderB) return orderA - orderB;
    return String(a.title).localeCompare(String(b.title));
  });
};

export const goalStats = (goals) => {
  const total = goals.length;
  const done = goals.filter((goal) => goal.completed).length;
  return { total, done, open: total - done, percent: total ? Math.round((done / total) * 100) : 0 };
};

export const sortedChapters = (chapters) =>
  [...chapters].sort((a, b) => {
    const orderA = Number(a.order) || 0;
    const orderB = Number(b.order) || 0;
    if (orderA !== orderB) return orderA - orderB;
    return String(a.date || '').localeCompare(String(b.date || ''));
  });

/** Chapters generated from memories, grouped by year — used when the section allows it. */
export const autoChaptersFromMemories = (content) => {
  const memories = sortedMemories(content).filter((memory) => memory.date);
  const groups = new Map();
  for (const memory of memories) {
    const key = String(memory.date).slice(0, 4) || 'Undated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(memory);
  }
  return [...groups.entries()]
    .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
    .map(([year, items]) => ({
      id: `auto_${year}`,
      auto: true,
      dateLabel: year,
      title: `${items.length} ${items.length === 1 ? 'memory' : 'memories'} from ${year}`,
      description: '',
      location: '',
      status: Number(year) > new Date().getFullYear() ? 'future' : 'past',
      memories: items,
      photos: items.flatMap((memory) => memory.photos || []).slice(0, 6),
      memoryIds: items.map((memory) => memory.id),
    }));
};

export const chapterPhotos = (chapter, content) => {
  const direct = (chapter.photoIds || [])
    .map((mediaId) => ({ id: mediaId, mediaId }))
    .filter((photo) => photo.mediaId);
  const fromMemories = (chapter.memoryIds || []).flatMap((memoryId) => {
    const memory = (content.memories || []).find((item) => item.id === memoryId);
    return memory ? memory.photos || [] : [];
  });
  const unique = new Map();
  [...direct, ...fromMemories].forEach((photo) => {
    const key = photo.mediaId || photo.id;
    if (key && !unique.has(key)) unique.set(key, photo);
  });
  return [...unique.values()];
};

export const totalPhotos = (content) =>
  (content.albums || []).reduce((sum, album) => sum + (album.photos?.length || 0), 0) +
  (content.memories || []).reduce((sum, memory) => sum + (memory.photos?.length || 0), 0);

/**
 * True when a section has nothing to show yet. Used for tighter spacing and
 * the designed empty state, never to hide the section itself.
 */
export function sectionIsEmpty(section, content) {
  if (!section || !content) return false;
  switch (section.type) {
    case 'gallery':
      return !(content.albums || []).some((album) => album.visible !== false);
    case 'memories':
      return !(content.memories || []).length;
    case 'thoughts':
      return !(content.thoughts || []).length;
    case 'journey': {
      const automatic = section.content?.source === 'auto' || section.content?.source === 'both';
      if (automatic && (content.memories || []).length) return false;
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

export const findMemory = (content, id) => (content.memories || []).find((memory) => memory.id === id) || null;
export const findAlbum = (content, id) => (content.albums || []).find((album) => album.id === id) || null;
export const findThought = (content, id) => (content.thoughts || []).find((thought) => thought.id === id) || null;
