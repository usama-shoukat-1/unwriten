/**
 * Sample content: a flat gallery of photographs, a few albums for Memories,
 * writing, Someday tasks and timeline chapters. It is added *alongside* the
 * owner's content and every item carries `sample: true`, so it can be removed
 * in one click without touching anything real. Images are fetched from
 * /public/sample and ingested through the normal media pipeline, so they behave
 * exactly like uploads — except that their records reference the existing file
 * in public/sample/ rather than writing a duplicate into public/images/.
 */
import { createAlbum, createChapter, createGoal, createGallery, createPhoto, createThought } from './schema.js';
import { createStoryPhoto, createStoryText } from './story.js';

const FILES = [
  { key: 'hero', path: 'sample/hero.webp' },
  { key: 'nordic1', path: 'sample/nordic-1.webp' },
  { key: 'nordic2', path: 'sample/nordic-2.webp' },
  { key: 'nordic3', path: 'sample/nordic-3.webp' },
  { key: 'nordic4', path: 'sample/nordic-4.webp' },
  { key: 'rooms1', path: 'sample/rooms-1.webp' },
  { key: 'rooms2', path: 'sample/rooms-2.webp' },
  { key: 'rooms3', path: 'sample/rooms-3.webp' },
  { key: 'reykjavik', path: 'sample/reykjavik.webp' },
  { key: 'day', path: 'sample/day.webp' },
];

export const hasSampleContent = (content) =>
  Boolean(content?.sampleLoaded) ||
  (content?.albums || []).some((album) => album.sample) ||
  (content?.gallery?.photos || []).some((photo) => photo.sample);

async function ingestSamples(adapter, onProgress) {
  const ids = {};
  let index = 0;
  for (const item of FILES) {
    index += 1;
    onProgress?.(`Preparing sample photograph ${index} of ${FILES.length}`);
    try {
      const response = await fetch(item.path);
      if (!response.ok) throw new Error(`Missing ${item.path}`);
      const blob = await response.blob();
      const file = new File([blob], `${item.key}.webp`, { type: blob.type || 'image/webp' });
      // The sample files already live in public/sample/. Point the record at
      // them instead of copying them into public/images/.
      const record = await adapter.ingestMedia(file, { preferredPath: item.path, persistToDisk: false });
      ids[item.key] = record.id;
    } catch {
      ids[item.key] = null;
    }
  }
  return ids;
}

export async function createSampleCollections(adapter, onProgress) {
  const ids = await ingestSamples(adapter, onProgress);
  const photo = (key, caption, extra = {}) => (ids[key] ? createPhoto({ mediaId: ids[key], caption, ...extra }) : null);
  const clean = (list) => list.filter(Boolean);

  /* The gallery is one flat collection: no albums, no categories. */
  const galleryPhotos = clean([
    photo('nordic1', 'First light over the valley', { location: 'Þingvellir', date: '2023-03-12' }),
    photo('reykjavik', 'The window where I wrote', { location: 'Reykjavík', date: '2023-03-13' }),
    photo('nordic2', 'Ice on the black sand', { location: 'Vík', date: '2023-03-14' }),
    photo('rooms1', 'The reading chair', { location: 'Home', date: '2022-11-02' }),
    photo('nordic3', 'A road that went nowhere', { location: 'Route 1', date: '2023-03-15' }),
    photo('rooms2', 'Morning, unhurried', { location: 'Home', date: '2022-11-09' }),
    photo('nordic4', 'Snow, then silence', { location: 'Snæfellsnes', date: '2023-03-16' }),
    photo('rooms3', 'Letters kept in a drawer', { location: 'Home', date: '2022-12-01' }),
    photo('day', 'Late afternoon, nothing planned', { location: 'Home', date: '2024-06-09' }),
  ]).map((item) => ({ ...item, sample: true }));

  const albumPhoto = (key, caption, extra = {}) => (ids[key] ? createPhoto({ mediaId: ids[key], caption, ...extra }) : null);
  const albumSet = (entries) => clean(entries.map(([key, caption, extra]) => albumPhoto(key, caption, extra)));

  const nordicPhotos = albumSet([
    ['nordic1', 'First light over the valley', { location: 'Þingvellir', date: '2023-03-12' }],
    ['nordic2', 'Ice on the black sand', { location: 'Vík', date: '2023-03-14' }],
    ['nordic3', 'A road that went nowhere', { location: 'Route 1', date: '2023-03-15' }],
    ['nordic4', 'Snow, then silence', { location: 'Snæfellsnes', date: '2023-03-16' }],
  ]);

  const roomPhotos = albumSet([
    ['rooms1', 'The reading chair', { location: 'Home', date: '2022-11-02' }],
    ['rooms2', 'Morning, unhurried', { location: 'Home', date: '2022-11-09' }],
    ['rooms3', 'Letters kept in a drawer', { location: 'Home', date: '2022-12-01' }],
  ]);

  const reykjavikPhotos = albumSet([
    ['reykjavik', 'The window where I wrote', { location: 'Reykjavík', date: '2023-03-18' }],
    ['nordic1', 'First light over the valley', { location: 'Þingvellir', date: '2023-03-12' }],
    ['nordic2', 'Ice on the black sand', { location: 'Vík', date: '2023-03-14' }],
  ]);

  const dayPhotos = albumSet([
    ['day', 'Late afternoon, nothing planned', { location: 'Home', date: '2024-06-09' }],
    ['rooms1', 'The reading chair', { location: 'Home', date: '2022-11-02' }],
    ['rooms2', 'Morning, unhurried', { location: 'Home', date: '2022-11-09' }],
  ]);

  /** Compose a page: { i: photoIndex, size } or { text }. */
  const storyOf = (photos, steps) =>
    steps
      .map((step) => {
        if (step.text) return createStoryText(step.text);
        const item = photos[step.i];
        return item ? createStoryPhoto(item.id, step.size) : null;
      })
      .filter(Boolean);

  const albums = [
    createAlbum({
      title: 'Northern Light',
      subtitle: 'Iceland, early spring',
      description:
        '<p>Four days of weather that changed its mind every hour. Photographs from a journey with no itinerary.</p>',
      excerpt: 'Four days of weather that changed its mind every hour. A journey with no itinerary.',
      date: '2023-03-16',
      dateLabel: 'March 2023',
      location: 'Iceland',
      tags: ['iceland', 'winter', 'road'],
      photos: nordicPhotos,
      coverPhotoId: nordicPhotos[0]?.id || null,
      storyLayout: 'immersive',
      story: storyOf(nordicPhotos, [
        { i: 0, size: 'full' },
        { text: 'We drove north because the forecast said snow, and because neither of us wanted to decide anything else that week.' },
        { i: 1, size: 'wide' },
        { i: 2, size: 'half' },
        { i: 3, size: 'half' },
      ]),
      sample: true,
    }),
    createAlbum({
      title: 'Quiet Rooms',
      subtitle: 'Interiors, 2022',
      description: '<p>The rooms that held ordinary days. An ongoing study of light inside small spaces.</p>',
      excerpt: 'The rooms that held ordinary days. An ongoing study of light inside small spaces.',
      date: '2022-12-01',
      dateLabel: 'Winter 2022',
      location: 'Home',
      tags: ['home', 'light'],
      photos: roomPhotos,
      coverPhotoId: roomPhotos[0]?.id || null,
      storyLayout: 'diary',
      story: storyOf(roomPhotos, [
        { i: 0, size: 'portrait' },
        { text: 'The chair by the window has a dent in it the shape of an afternoon. I keep meaning to photograph the dent itself.' },
        { i: 1, size: 'half' },
        { i: 2, size: 'half' },
      ]),
      sample: true,
    }),
    createAlbum({
      title: 'The last morning in Reykjavík',
      subtitle: 'A departure',
      date: '2023-03-18',
      dateLabel: '18 March 2023',
      location: 'Reykjavík, Iceland',
      tags: ['iceland', 'departure'],
      featured: true,
      excerpt:
        'The coffee was bad and the sky was the colour of a held breath. We had ten hours before the flight and nothing to do with them.',
      description:
        '<p>We woke before the alarm because the light was doing something strange to the ceiling. The coffee was bad and the sky was the colour of a held breath.</p><p>I have photographs of almost none of it, which is how I know it mattered.</p>',
      photos: reykjavikPhotos,
      coverPhotoId: reykjavikPhotos[0]?.id || null,
      storyLayout: 'editorial',
      story: storyOf(reykjavikPhotos, [
        { i: 1, size: 'wide' },
        { text: 'We walked out to the water without deciding to. The wind made the conversation shorter than it wanted to be, and we let it.' },
        { i: 2, size: 'full' },
        { text: 'By the time we came back the light had changed twice. That was the whole of the day, and it was enough.' },
      ]),
      sample: true,
    }),
    createAlbum({
      title: 'A day worth remembering',
      subtitle: 'June 2024',
      date: '2024-06-09',
      dateLabel: 'June 2024',
      location: 'Home',
      tags: ['home', 'summer'],
      excerpt: 'No occasion, no plan. Bread, a long walk, a book I did not finish.',
      description:
        '<p>No occasion, no plan. Bread, a long walk, a book I did not finish. These are the days the archive is really for — the ones that would leave no trace otherwise.</p>',
      photos: dayPhotos,
      coverPhotoId: dayPhotos[0]?.id || null,
      storyLayout: 'diary',
      story: storyOf(dayPhotos, [
        { i: 1, size: 'portrait' },
        { text: 'The chair by the window has a dent in it the shape of an afternoon.' },
        { i: 2, size: 'half' },
        { i: 0, size: 'half' },
      ]),
      sample: true,
    }),
  ];

  const thoughts = [
    createThought({
      title: 'On keeping things that do not fit',
      subtitle: 'A note about archives',
      date: '2024-02-11',
      category: 'Essay',
      tags: ['memory', 'objects'],
      body:
        '<p>Every archive is an argument about what deserves to survive. The trouble is that the things worth keeping are rarely the things that photograph well.</p><p>I keep a folder of bad pictures: a blurred doorway, a hand, a table after everyone left. They are not good photographs. They are evidence.</p><blockquote>An archive is not a museum. It is a garden with a gate left open.</blockquote><p>So the rule here is simple: if it would otherwise be lost, it belongs.</p>',
      photoIds: ids.rooms3 ? [ids.rooms3] : [],
      sample: true,
    }),
    createThought({
      title: 'Notes from a quiet winter',
      date: '2023-01-22',
      category: 'Notes',
      tags: ['winter', 'writing'],
      body:
        '<p>January is a month for small decisions. Tea instead of coffee. A walk instead of a screen. Keeping the lamp on a little longer than necessary.</p><p>I am trying to write without performing. It is harder than it sounds.</p>',
      sample: true,
    }),
  ];

  /* Five sample tasks, two of them already done — 40%, computed, not stored. */
  const goals = [
    createGoal({ title: 'Photograph the coastline in winter', description: 'Wait for weather worth getting wet for.', targetDate: '2027-01-31', order: 0, sample: true }),
    createGoal({
      title: 'Print the first small book of photographs',
      description: 'Thirty pages, hand-stitched. Ask M. about the paper.',
      completed: true,
      completedAt: '2025-11-02T10:00:00.000Z',
      progress: 100,
      order: 1,
      sample: true,
    }),
    createGoal({ title: 'Learn to develop film properly', description: 'Stand development first — one tank, one dilution.', order: 2, sample: true }),
    createGoal({ title: 'Walk the whole ridge in one day', targetDate: '2026-06-20', order: 3, sample: true }),
    createGoal({
      title: 'Keep a written page every week',
      completed: true,
      completedAt: '2025-12-01T09:00:00.000Z',
      progress: 100,
      order: 4,
      sample: true,
    }),
  ];

  const chapters = [
    createChapter({
      title: 'Before the maps',
      dateLabel: '2016 — 2018',
      date: '2016',
      location: 'The town I grew up in',
      status: 'past',
      description: 'Years without a camera. Everything here is remembered rather than photographed, which is its own kind of record.',
      order: 0,
      sample: true,
    }),
    createChapter({
      title: 'The year of leaving',
      dateLabel: '2021',
      date: '2021',
      location: 'Three cities, one winter',
      status: 'past',
      description: 'I learned that a suitcase is a very small archive, and that most of what you leave behind you never notice leaving.',
      albumIds: [albums[0].id],
      photoIds: clean([ids.nordic3, ids.nordic2]),
      order: 1,
      sample: true,
    }),
    createChapter({
      title: 'Now',
      dateLabel: 'Present',
      location: 'Here',
      status: 'present',
      description: 'Building this archive. Keeping the ordinary days, not only the remarkable ones.',
      albumIds: [albums[1].id, albums[3].id],
      photoIds: clean([ids.rooms1, ids.day]),
      order: 2,
      sample: true,
    }),
    createChapter({
      title: 'The places I have not seen',
      dateLabel: 'Ahead',
      status: 'future',
      description: 'A coastline in winter, a train through the mountains, a room with a desk and nothing to do.',
      order: 3,
      sample: true,
    }),
  ];

  return { gallery: createGallery({ photos: galleryPhotos }), albums, thoughts, goals, chapters, heroImageId: ids.hero || null };
}

/** Strip every item flagged as sample — nothing else is touched. */
export function withoutSampleItems(content) {
  const keep = (item) => !item?.sample;
  const removedAlbumIds = new Set((content.albums || []).filter((item) => item.sample).map((item) => item.id));
  return {
    ...content,
    gallery: { ...(content.gallery || {}), photos: (content.gallery?.photos || []).filter(keep) },
    albums: (content.albums || []).filter(keep),
    thoughts: (content.thoughts || []).filter(keep),
    goals: (content.goals || []).filter(keep),
    chapters: (content.chapters || []).filter(keep).map((chapter) => ({
      ...chapter,
      albumIds: (chapter.albumIds || []).filter((id) => !removedAlbumIds.has(id)),
    })),
  };
}
