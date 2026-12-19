import { uid, slugify, uniqueSlug } from '../lib/id.js';
import { normalizeStoryBlock, STORY_LAYOUTS } from './story.js';

/**
 * THE UNWRITTEN content model.
 *
 * One JSON document holds the whole site. The collections have one meaning each
 * and never overlap:
 *
 *   gallery.photos  every photograph on its own — the photography collection
 *   albums          the owner's albums: photographs + writing (Memories)
 *   thoughts        long-form writing
 *   goals           Someday tasks, with their own completion state
 *   chapters        Journey timeline chapters
 *
 * Photographs are never embedded — they live in the media store (files in
 * public/images/ locally, Supabase Storage in cloud mode) and are referenced by
 * `mediaId`, which keeps the document small and fast to save.
 *
 * Revision 4 folded the old gallery `albums` and the old `memories` into one
 * album collection (`albums`), and moved every photograph into the flat gallery.
 * `normalizeContent` performs that move for any document saved before it, so
 * nothing the owner wrote or photographed is lost.
 */
export const SCHEMA_VERSION = 4;

export const FONTS = [
  { id: 'playfair', label: 'Playfair Display', display: '"Playfair Display", Georgia, serif', body: '"DM Sans", system-ui, sans-serif' },
  { id: 'fraunces', label: 'Fraunces', display: '"Fraunces", Georgia, serif', body: '"DM Sans", system-ui, sans-serif' },
  { id: 'cormorant', label: 'Cormorant Garamond', display: '"Cormorant Garamond", Georgia, serif', body: '"Inter", system-ui, sans-serif' },
  { id: 'baskerville', label: 'Libre Baskerville', display: '"Libre Baskerville", Georgia, serif', body: '"Inter", system-ui, sans-serif' },
  { id: 'helvetica', label: 'Modern Sans', display: '"DM Sans", system-ui, sans-serif', body: '"DM Sans", system-ui, sans-serif' },
  { id: 'mono', label: 'Editorial Mono', display: '"DM Mono", ui-monospace, monospace', body: '"DM Sans", system-ui, sans-serif' },
];

export const THEME_PRESETS = [
  {
    id: 'noir',
    label: 'Editorial Noir',
    colors: { bg: '#0c0c0b', bgAlt: '#111110', surface: '#161514', ink: '#f3ece2', muted: '#a0988c', line: 'rgba(243,236,226,0.14)', accent: '#c8a06a', accentInk: '#141210' },
    fonts: { display: 'playfair', body: 'dm-sans' },
  },
  {
    id: 'archive',
    label: 'Warm Archive',
    colors: { bg: '#14100c', bgAlt: '#1b1510', surface: '#221a13', ink: '#f6ecdc', muted: '#b6a48d', line: 'rgba(246,236,220,0.16)', accent: '#d9a86c', accentInk: '#1c1409' },
    fonts: { display: 'fraunces', body: 'dm-sans' },
  },
  {
    id: 'gallery',
    label: 'Gallery Paper',
    colors: { bg: '#f4f1ea', bgAlt: '#ece7dd', surface: '#ffffff', ink: '#191713', muted: '#6d675c', line: 'rgba(25,23,19,0.16)', accent: '#8a5a2b', accentInk: '#fff8ee' },
    fonts: { display: 'cormorant', body: 'inter' },
  },
  {
    id: 'cinema',
    label: 'Midnight Cinema',
    colors: { bg: '#08090c', bgAlt: '#0d0f14', surface: '#111419', ink: '#e9eef7', muted: '#93a0b4', line: 'rgba(233,238,247,0.14)', accent: '#8fb4d9', accentInk: '#081018' },
    fonts: { display: 'baskerville', body: 'inter' },
  },
];

export const SECTION_TYPES = {
  hero: { label: 'Hero', hint: 'Large opening statement with photography', singleton: true },
  gallery: { label: 'Gallery', hint: 'Every photograph, one collection' },
  memories: { label: 'Memories', hint: 'Your albums, with photographs and writing' },
  thoughts: { label: 'Thoughts', hint: 'Editorial writing archive' },
  journey: { label: 'Journey', hint: 'Interactive timeline' },
  someday: { label: 'Someday', hint: 'Goals and future plans' },
  blocks: { label: 'Custom section', hint: 'Build with text, image and card blocks' },
  quote: { label: 'Quote', hint: 'A single large statement' },
};

const FONT_IDS = ['dm-sans', 'inter', 'playfair', 'fraunces', 'cormorant', 'baskerville', 'mono'];

export const FONT_CHOICES = [
  { id: 'playfair', label: 'Playfair Display', stack: '"Playfair Display", Georgia, serif' },
  { id: 'fraunces', label: 'Fraunces', stack: '"Fraunces", Georgia, serif' },
  { id: 'cormorant', label: 'Cormorant Garamond', stack: '"Cormorant Garamond", Georgia, serif' },
  { id: 'baskerville', label: 'Libre Baskerville', stack: '"Libre Baskerville", Georgia, serif' },
  { id: 'dm-sans', label: 'DM Sans', stack: '"DM Sans", system-ui, sans-serif' },
  { id: 'inter', label: 'Inter', stack: '"Inter", system-ui, sans-serif' },
  { id: 'mono', label: 'DM Mono', stack: '"DM Mono", ui-monospace, monospace' },
];

export const fontStack = (id) => (FONT_CHOICES.find((f) => f.id === id) || FONT_CHOICES[0]).stack;

export const DEFAULT_THEME = {
  colors: { ...THEME_PRESETS[0].colors },
  fonts: { display: 'playfair', body: 'dm-sans', mono: 'mono' },
  type: {
    baseSize: 17,
    scale: 1.3,
    lineHeight: 1.72,
    letterSpacing: 0,
    align: 'left',
    headingWeight: 500,
    bodyWeight: 400,
    uppercaseEyebrows: true,
  },
  layout: {
    maxWidth: 1180,
    textWidth: 660,
    sectionSpace: 80,
    gutter: 28,
    radius: 2,
    imageRadius: 2,
  },
  effects: {
    borderWidth: 1,
    shadow: 'soft',
    grain: true,
    vignette: false,
    hover: 'lift',
    imageFade: true,
    accentOnHeadings: false,
  },
  motion: {
    enabled: true,
    intensity: 'balanced',
    parallax: true,
    pageTransitions: true,
    reveal: true,
  },
};

function themeFromPreset(presetId) {
  const preset = THEME_PRESETS.find((p) => p.id === presetId) || THEME_PRESETS[0];
  return {
    ...structuredCloneSafe(DEFAULT_THEME),
    colors: { ...preset.colors },
    fonts: { ...DEFAULT_THEME.fonts, ...preset.fonts },
  };
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

/* ------------------------------------------------------------------ */
/* Factories                                                           */
/* ------------------------------------------------------------------ */

export function createPhoto(overrides = {}) {
  return {
    id: uid('ph'),
    mediaId: null,
    caption: '',
    date: '',
    location: '',
    alt: '',
    url: null,
    // Intrinsic size, when known. The gallery uses it to reserve space in the
    // masonry without cropping anything; photographs always keep their ratio.
    width: null,
    height: null,
    ...overrides,
  };
}

/** The flat photography collection. Order is the owner's order. */
export function createGallery(overrides = {}) {
  return { photos: [], ...overrides };
}

/**
 * An album (Memories). It owns its photographs and its writing: a cover, any
 * number of photographs with captions, a date, an optional place, the story
 * written between the photographs, and a few facts for the card.
 */
export function createAlbum(overrides = {}) {
  return {
    id: uid('al'),
    title: 'Untitled album',
    subtitle: '',
    description: '',
    excerpt: '',
    date: new Date().toISOString().slice(0, 10),
    dateLabel: '',
    location: '',
    coverPhotoId: null,
    photos: [],
    // Composition of the album page: 'editorial' | 'immersive' | 'diary'.
    storyLayout: 'editorial',
    story: [],
    categories: [],
    tags: [],
    videos: [],
    layout: null,
    visible: true,
    featured: false,
    order: Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createThought(overrides = {}) {
  return {
    id: uid('th'),
    title: 'Untitled thought',
    subtitle: '',
    date: new Date().toISOString().slice(0, 10),
    category: '',
    tags: [],
    body: '',
    photoIds: [],
    visible: true,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createGoal(overrides = {}) {
  return {
    id: uid('go'),
    title: 'Something to do eventually',
    description: '',
    category: '',
    targetDate: '',
    completed: false,
    completedAt: null,
    priority: 'normal',
    progress: 0,
    order: Date.now(),
    ...overrides,
  };
}

export function createChapter(overrides = {}) {
  return {
    id: uid('ch'),
    title: 'Untitled chapter',
    subtitle: '',
    date: '',
    dateLabel: '',
    location: '',
    description: '',
    status: 'past',
    photoIds: [],
    albumIds: [],
    order: Date.now(),
    ...overrides,
  };
}

export const BLOCK_TYPES = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  gallery: 'Image gallery',
  video: 'Video',
  quote: 'Quote',
  cards: 'Cards',
  button: 'Button',
  separator: 'Separator',
  embed: 'Embedded link',
};

export function createBlock(type = 'text', overrides = {}) {
  const base = { id: uid('bl'), type, width: 'text' };
  switch (type) {
    case 'heading':
      return { ...base, text: 'A new heading', level: 2 };
    case 'text':
      return { ...base, text: 'Write something worth keeping.' };
    case 'image':
      return { ...base, mediaId: null, caption: '', alt: '', width: 'wide', aspect: '4/5' };
    case 'gallery':
      return { ...base, mediaIds: [], caption: '', width: 'wide', columns: 3 };
    case 'video':
      return { ...base, mediaId: null, caption: '', width: 'wide' };
    case 'quote':
      return { ...base, text: 'A sentence worth remembering.', attribution: '' };
    case 'cards':
      return {
        ...base,
        width: 'wide',
        columns: 3,
        items: [
          { id: uid('cd'), title: 'Card one', text: 'A short description.', mediaId: null, link: '' },
          { id: uid('cd'), title: 'Card two', text: 'A short description.', mediaId: null, link: '' },
        ],
      };
    case 'button':
      return { ...base, label: 'Open', href: '#/', style: 'solid' };
    case 'separator':
      return { ...base, style: 'line' };
    case 'embed':
      return { ...base, url: '', title: '', description: '', imageId: null };
    default:
      return base;
  }
}

export function createSection(type = 'blocks', overrides = {}) {
  const titles = {
    hero: 'A life, being written',
    gallery: 'Photographs',
    memories: 'Memories',
    thoughts: 'Thoughts',
    journey: 'The Journey',
    someday: 'Someday',
    blocks: 'New section',
    quote: '',
  };
  const base = {
    id: uid('sec'),
    type,
    slug: slugify(type === 'hero' ? 'home' : titles[type] || type),
    navLabel: type === 'hero' ? 'Home' : titles[type] || SECTION_TYPES[type]?.label || 'Section',
    showInNav: type !== 'hero',
    showOnHome: true,
    visible: true,
    eyebrow: type === 'hero' ? 'A PERSONAL ARCHIVE' : '',
    title: titles[type] || 'Section',
    description: '',
    layout: {
      width: 'wide',
      columns: type === 'blocks' ? 2 : 3,
      gap: 28,
      aspect: '4/5',
      align: 'left',
      paddingTop: null,
      paddingBottom: null,
    },
    background: { type: 'none', color: '', imageId: null, overlay: 0.55, fixed: false },
    content: {},
  };
  const withContent = { ...base, content: defaultSectionContent(type) };
  return deepMerge(withContent, overrides);
}

export function defaultSectionContent(type) {
  switch (type) {
    case 'hero':
      return {
        kicker: 'EST. 2026',
        headline: 'Nothing here is finished.',
        subheadline: 'A private collection of moments, photographs, thoughts and everything in between.',
        imageId: null,
        secondaryImageId: null,
        ctaLabel: 'Enter the archive',
        ctaTarget: '',
        showCta: true,
        showScrollHint: true,
        height: 'tall',
        layout: 'split',
      };
    case 'gallery':
      // A flat photography collection: no album filtering by design.
      return { columns: 3, showCaptions: true, gap: 18 };
    case 'memories':
      return { variant: 'cards', limit: 0, showFilters: true, showAlbumMeta: true };
    case 'thoughts':
      return { variant: 'editorial', limit: 0 };
    case 'journey':
      return { orientation: 'vertical', source: 'both' };
    case 'someday':
      return { showProgress: true, showNotes: true, showDeadlines: true };
    case 'quote':
      return { text: 'We are all writing something we will never finish.', attribution: '' };
    case 'blocks':
      return { blocks: [createBlock('heading'), createBlock('text')] };
    default:
      return {};
  }
}

/* ------------------------------------------------------------------ */
/* Default + demo content                                              */
/* ------------------------------------------------------------------ */

export function defaultSections() {
  return [
    createSection('hero'),
    createSection('gallery', { slug: 'gallery', navLabel: 'Gallery', title: 'Photographs', eyebrow: 'COLLECTION' }),
    createSection('memories', { slug: 'memories', navLabel: 'Memories', title: 'Memories', eyebrow: 'STORY ARCHIVE' }),
    createSection('journey', { slug: 'journey', navLabel: 'Journey', title: 'The Journey', eyebrow: 'TIMELINE' }),
    createSection('thoughts', { slug: 'thoughts', navLabel: 'Thoughts', title: 'Thoughts', eyebrow: 'WRITING' }),
    createSection('someday', { slug: 'someday', navLabel: 'Someday', title: 'Someday', eyebrow: 'FORWARD' }),
  ];
}

export function defaultContent() {
  return {
    schema: SCHEMA_VERSION,
    meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), published: true },
    site: {
      name: 'THE UNWRITTEN',
      subtitle: 'A personal archive of what has not yet been written.',
      monogram: 'U',
      theme: structuredCloneSafe(DEFAULT_THEME),
      nav: { position: 'top', showLabels: true, showMonogram: true },
      footer: {
        show: true,
        headline: 'Nothing here is finished.',
        note: 'A living archive, kept by hand.',
        links: [],
        copyright: `© ${new Date().getFullYear()} THE UNWRITTEN`,
      },
    },
    sections: defaultSections(),
    gallery: createGallery(),
    albums: [],
    thoughts: [],
    goals: [],
    chapters: [],
  };
}

export const DEMO_MARKER = 'sample';

export function emptyStateHints() {
  return 'Nothing here yet. Enter Edit Mode to add photographs, memories and writing.';
}

/* ------------------------------------------------------------------ */
/* Normalisation (never destructive)                                   */
/* ------------------------------------------------------------------ */

export function deepMerge(base, patch) {
  if (patch === undefined || patch === null) return structuredCloneSafe(base);
  if (Array.isArray(patch)) return structuredCloneSafe(patch);
  if (typeof base !== 'object' || base === null || typeof patch !== 'object') {
    return patch === undefined ? base : patch;
  }
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    out[key] = deepMerge(base?.[key], patch[key]);
  }
  return out;
}

const asArray = (value) => (Array.isArray(value) ? value : []);

function ensureTags(tags) {
  if (Array.isArray(tags)) return tags.filter(Boolean).map(String);
  if (typeof tags === 'string') return tags.split(',').map((t) => t.trim()).filter(Boolean);
  return [];
}

function ensureString(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

export function normalizeSection(raw = {}) {
  const type = SECTION_TYPES[raw.type] ? raw.type : 'blocks';
  const section = deepMerge(createSection(type, { id: raw.id || uid('sec') }), raw);
  section.type = type;
  section.id = raw.id || section.id;
  section.slug = slugify(raw.slug || section.slug || section.title || type);
  section.navLabel = ensureString(raw.navLabel, section.navLabel);
  section.title = ensureString(raw.title, '');
  section.eyebrow = ensureString(raw.eyebrow, '');
  section.description = ensureString(raw.description, '');
  section.layout = deepMerge(createSection(type).layout, raw.layout || {});
  section.background = deepMerge(createSection(type).background, raw.background || {});
  section.content = deepMerge(defaultSectionContent(type), raw.content || {});
  if (type === 'blocks' && !Array.isArray(section.content.blocks)) section.content.blocks = [];
  return section;
}

const positiveInt = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
};

export function normalizePhoto(raw = {}) {
  if (typeof raw === 'string') return createPhoto({ mediaId: raw });
  return {
    id: raw.id || uid('ph'),
    mediaId: raw.mediaId || raw.media || raw.photoId || null,
    caption: ensureString(raw.caption),
    date: ensureString(raw.date),
    location: ensureString(raw.location ?? raw.place),
    alt: ensureString(raw.alt ?? raw.caption),
    url: raw.url || null,
    width: positiveInt(raw.width),
    height: positiveInt(raw.height),
  };
}

export const photoRatio = (photo) =>
  photo?.width && photo?.height ? `${photo.width} / ${photo.height}` : null;

/**
 * An album is both the card and the page: photographs with captions, a date, an
 * optional place, the prose and the composed flow of photographs and paragraphs.
 * Old memories map onto exactly the same record (see `albumFromMemory`).
 */
export function normalizeAlbum(raw = {}) {
  const album = deepMerge(createAlbum({ id: raw.id }), raw);
  album.title = ensureString(raw.title, '');
  album.subtitle = ensureString(raw.subtitle);
  album.description = ensureString(raw.description ?? (typeof raw.story === 'string' ? raw.story : ''));
  album.excerpt = ensureString(raw.excerpt);
  album.date = ensureString(raw.date).slice(0, 10);
  album.dateLabel = ensureString(raw.dateLabel);
  album.location = ensureString(raw.location ?? raw.place);
  album.photos = asArray(raw.photos).map(normalizePhoto);
  album.categories = asArray(raw.categories).map(String).filter(Boolean);
  album.tags = ensureTags(raw.tags);
  album.storyLayout = STORY_LAYOUTS.includes(raw.storyLayout) ? raw.storyLayout : 'editorial';
  const photoIds = new Set(album.photos.map((photo) => photo.id));
  album.story = asArray(raw.story)
    .map(normalizeStoryBlock)
    .filter(Boolean)
    .filter((block) => block.type !== 'photo' || photoIds.has(block.photoId));
  if (album.coverPhotoId && !photoIds.has(album.coverPhotoId)) album.coverPhotoId = null;
  if (!album.coverPhotoId) album.coverPhotoId = album.photos[0]?.id || null;
  album.order = Number(raw.order) || album.order;
  album.visible = raw.visible !== false;
  album.featured = Boolean(raw.featured);
  return album;
}

/**
 * A memory from revision 3, moved into the album collection. Ids are kept so
 * links, chapters and backups that point at a memory still resolve.
 */
export function albumFromMemory(raw = {}) {
  const album = normalizeAlbum({
    ...raw,
    id: raw.id || uid('al'),
    excerpt: raw.excerpt,
    order: raw.order ?? raw.createdAt,
  });
  if (!album.title) album.title = 'Untitled album';
  if (raw.videos?.length) album.videos = asArray(raw.videos).map((video) => ({
    id: video.id || uid('vi'),
    mediaId: video.mediaId || null,
    caption: ensureString(video.caption),
  }));
  album.migratedFrom = 'memory';
  return album;
}

/** The flat collection. Photographs are deduplicated by media id. */
export function normalizeGallery(raw = {}) {
  const source = Array.isArray(raw) ? raw : asArray(raw?.photos);
  const seen = new Set();
  const photos = [];
  for (const item of source) {
    const photo = normalizePhoto(item);
    const key = photo.mediaId || photo.url || photo.id;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    photos.push(photo);
  }
  return createGallery({ photos });
}

export function normalizeThought(raw = {}) {
  const thought = deepMerge(createThought({ id: raw.id }), raw);
  thought.tags = ensureTags(raw.tags);
  thought.photoIds = asArray(raw.photoIds);
  thought.body = ensureString(raw.body ?? raw.content ?? raw.text);
  return thought;
}

export function normalizeGoal(raw = {}) {
  const goal = deepMerge(createGoal({ id: raw.id }), raw);
  goal.completed = Boolean(raw.completed ?? raw.done);
  goal.progress = Math.max(0, Math.min(100, Number(raw.progress) || (goal.completed ? 100 : 0)));
  if (goal.completed && !goal.completedAt) goal.completedAt = new Date().toISOString();
  return goal;
}

export function normalizeChapter(raw = {}) {
  const chapter = deepMerge(createChapter({ id: raw.id }), raw);
  chapter.photoIds = asArray(raw.photoIds);
  // Revision 3 linked chapters to memories; those records are albums now.
  chapter.albumIds = asArray(raw.albumIds ?? raw.memoryIds);
  delete chapter.memoryIds;
  if (!['past', 'present', 'future'].includes(chapter.status)) chapter.status = 'past';
  return chapter;
}

export function normalizeContent(raw) {
  if (!raw || typeof raw !== 'object') return defaultContent();
  const base = defaultContent();
  const content = {
    schema: SCHEMA_VERSION,
    meta: { ...base.meta, ...(raw.meta || {}), updatedAt: raw.meta?.updatedAt || base.meta.updatedAt },
    site: {
      ...base.site,
      ...(raw.site || {}),
      theme: deepMerge(base.site.theme, raw.site?.theme || {}),
      nav: { ...base.site.nav, ...(raw.site?.nav || {}) },
      footer: { ...base.site.footer, ...(raw.site?.footer || {}) },
    },
    sections: [],
    gallery: normalizeGallery(raw.gallery),
    albums: [],
    thoughts: asArray(raw.thoughts).map(normalizeThought),
    goals: asArray(raw.goals).map(normalizeGoal),
    chapters: asArray(raw.chapters).map(normalizeChapter),
  };
  content.site.theme = deepMerge(base.site.theme, raw.site?.theme || {});
  if (content.site.theme.fonts) {
    for (const key of ['display', 'body', 'mono']) {
      if (!FONT_IDS.includes(content.site.theme.fonts[key])) content.site.theme.fonts[key] = base.site.theme.fonts[key];
    }
  }
  // Design revision 2 (2025): the original default rhythm measured 128px
  // between sections, which made long archives feel endless. Documents saved
  // before this revision are tightened once; the owner can loosen it again with
  // the Design panel slider. Content itself is never touched.
  const revision = Number(content.meta?.designRevision) || 0;
  if (revision < 2) {
    const layout = content.site.theme.layout;
    if (Number(layout.sectionSpace) >= 100) layout.sectionSpace = Math.round(Number(layout.sectionSpace) * 0.625);
    content.meta.designRevision = 2;
  }
  /* ----------------------------------------------------------------
   * Revision 4: one album collection, one flat photography collection.
   *
   * - Old gallery albums and old memories both become albums, keeping their
   *   ids, photographs, captions, dates, places and writing.
   * - Every photograph that lived inside an old album or memory is copied
   *   into the flat gallery (deduplicated by media id), so the photography
   *   collection is complete from the first load.
   * - Chapters that pointed at memories now point at the same ids as albums.
   * ---------------------------------------------------------------- */
  const collection = new Map();
  for (const item of asArray(raw.albums)) {
    const album = normalizeAlbum(item);
    collection.set(album.id, album);
  }
  for (const item of asArray(raw.memories)) {
    const album = albumFromMemory(item);
    if (!collection.has(album.id)) collection.set(album.id, album);
  }
  content.albums = [...collection.values()];
  if (!content.albums.length && !content.gallery.photos.length) {
    // Nothing to migrate: keep both collections empty and honest.
    content.albums = [];
  }
  if (!raw.gallery) {
    const legacyPhotos = [
      ...asArray(raw.albums).flatMap((album) => asArray(album?.photos)),
      ...asArray(raw.memories).flatMap((memory) => asArray(memory?.photos)),
    ];
    // New records: the gallery owns its photographs, so it must not share ids
    // with the albums it was backfilled from.
    if (legacyPhotos.length) {
      content.gallery = normalizeGallery({ photos: legacyPhotos.map((photo) => ({ ...photo, id: uid('gp') })) });
    }
  }
  if (Number(raw.schema) < SCHEMA_VERSION) {
    content.meta.migratedFrom = Number(raw.schema) || 0;
  }

  content.sections = asArray(raw.sections).map(normalizeSection);
  if (!content.sections.length) content.sections = defaultSections();
  // keep slugs unique
  const used = [];
  for (const section of content.sections) {
    const slug = uniqueSlug(section.slug || section.title || section.type, used);
    used.push(slug);
    section.slug = slug;
  }
  // A hero is required for the home page identity; if missing, keep as-is.
  return content;
}

export function navSections(content) {
  return content.sections.filter((s) => s.showInNav && s.visible !== false);
}

export function homeSections(content) {
  return content.sections.filter((s) => s.visible !== false && s.showOnHome !== false);
}

export function findSectionBySlug(content, slug) {
  return content.sections.find((s) => s.slug === slug) || null;
}
