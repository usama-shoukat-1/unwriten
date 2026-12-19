/**
 * Data-layer tests — no browser required.
 *   node scripts/test-data.mjs
 * Covers normalisation, the v4 model (flat gallery + albums + tasks), legacy
 * migration, backup merging and the selectors the interfaces read.
 */
import assert from 'node:assert/strict';
import {
  normalizeContent,
  defaultContent,
  createSection,
  createAlbum,
  createGallery,
  createPhoto,
  createGoal,
  createThought,
  photoRatio,
} from '../src/model/schema.js';
import { mapLegacyData, looksLikeLegacy, buildMigrationPlan } from '../src/services/migration.js';
import { mergeContent, interpretBackup } from '../src/services/backup.js';
import {
  goalStats,
  sortedGoals,
  autoChaptersFromAlbums,
  chapterPhotos,
  sortedAlbums,
  albumCoverPhoto,
  albumStory,
  albumFlowStory,
  albumExcerpt,
  albumPhotoCount,
  albumFilters,
  adjacentAlbums,
  galleryPhotos,
  galleryPhotoRatio,
  sectionIsEmpty,
} from '../src/model/selectors.js';
import { groupStoryBlocks, storyFromPhotos, syncStoryWithPhotos } from '../src/model/story.js';
import { taskDueState, createTask, nextTaskOrder, reorderTasks, setTaskCompleted, taskStats, toggleTask } from '../src/features/goals/taskOps.js';
import {
  addPhotoRecords,
  duplicateAlbum,
  insertStoryText,
  removePhoto,
  setCoverPhoto,
  setStory,
} from '../src/features/albums/albumOps.js';
import { formatCount } from '../src/lib/format.js';

let passed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
};

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

console.log('Formatting');

await test('counts pluralise correctly in page mastheads and pills', () => {
  assert.equal(formatCount(1, 'album'), '1 album');
  assert.equal(formatCount(2, 'album'), '2 albums');
  assert.equal(formatCount(2, 'entry'), '2 entries');
  assert.equal(formatCount(3, 'task'), '3 tasks');
  assert.equal(formatCount(7, 'photograph'), '7 photographs');
  assert.equal(formatCount(4, 'chapter'), '4 chapters');
  assert.equal(formatCount(2, 'day'), '2 days');
  assert.equal(formatCount(2, 'story'), '2 stories');
});

console.log('Schema — revision 4');

await test('default content has the six original sections and a theme', () => {
  const content = defaultContent();
  assert.equal(content.schema, 4);
  assert.deepEqual(
    content.sections.map((s) => s.type),
    ['hero', 'gallery', 'memories', 'journey', 'thoughts', 'someday'],
  );
  assert.ok(content.site.theme.colors.bg);
  assert.equal(new Set(content.sections.map((s) => s.slug)).size, content.sections.length);
});

await test('the stored document has one collection per meaning', () => {
  const content = normalizeContent(defaultContent());
  assert.ok(Array.isArray(content.gallery.photos), 'gallery is its own collection');
  assert.ok(Array.isArray(content.albums), 'albums are their own collection');
  assert.equal('memories' in content, false, 'there is no second album collection');
  assert.equal('moments' in content, false);
  assert.deepEqual(content.gallery.photos, []);
});

await test('the gallery section imposes no albums and the memories section no categories', () => {
  const content = defaultContent();
  const gallery = content.sections.find((s) => s.type === 'gallery');
  const memories = content.sections.find((s) => s.type === 'memories');
  assert.equal('albumIds' in gallery.content, false);
  assert.equal('categories' in memories.content, false);
  assert.equal(memories.content.limit, 0, 'no album count is templated');
});

await test('a new album is empty, custom and imposes no category', () => {
  const album = createAlbum();
  assert.equal(album.title, 'Untitled album');
  assert.equal(album.excerpt, '');
  assert.equal(album.storyLayout, 'editorial');
  assert.deepEqual(album.story, []);
  assert.deepEqual(album.categories, []);
  assert.deepEqual(album.photos, []);
  assert.equal(album.coverPhotoId, null);
});

await test('normalizeContent is idempotent and fills missing fields', () => {
  const first = normalizeContent(defaultContent());
  const second = normalizeContent(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(second.sections.map((s) => s.slug), first.sections.map((s) => s.slug));
  assert.equal(second.sections[0].layout.width, first.sections[0].layout.width);
  assert.equal(typeof second.sections[0].content.headline, 'string');
});

await test('normalizeContent keeps unknown fields instead of dropping them', () => {
  const input = defaultContent();
  input.albums = [{ ...createAlbum({ title: 'A' }), futureField: 'kept' }];
  const output = normalizeContent(input);
  assert.equal(output.albums[0].futureField, 'kept');
});

await test('sections get unique slugs', () => {
  const content = defaultContent();
  content.sections = [createSection('gallery', { slug: 'gallery' }), createSection('gallery', { slug: 'gallery' })];
  const output = normalizeContent(content);
  assert.notEqual(output.sections[0].slug, output.sections[1].slug);
});

await test('empty or broken documents still produce a usable site', () => {
  const output = normalizeContent({});
  assert.ok(output.sections.length >= 6);
  assert.equal(output.site.name, 'THE UNWRITTEN');
  assert.deepEqual(output.gallery.photos, []);
});

console.log('Revision 3 → 4 migration');

const legacyAlbum = {
  id: 'al_old',
  title: 'Northern Light',
  date: '2023-03-16',
  photos: [{ id: 'ph_a', mediaId: 'md_a', caption: 'Snow' }],
  coverPhotoId: 'ph_a',
  categories: ['Travel', 'Iceland'],
};

const legacyMemory = {
  id: 'me_old',
  title: 'The last morning',
  date: '2023-03-18',
  location: 'Reykjavík',
  photos: [{ id: 'ph_b', mediaId: 'md_b', caption: 'Window' }],
  story: [{ id: 'b1', type: 'text', text: 'We woke before the alarm.' }],
};

await test('old gallery albums and old memories become one album collection', () => {
  const content = normalizeContent({ schema: 3, albums: [legacyAlbum], memories: [legacyMemory] });
  assert.equal(content.albums.length, 2);
  assert.deepEqual(content.albums.map((album) => album.id).sort(), ['al_old', 'me_old']);
  assert.equal('memories' in content, false);
  assert.equal(content.meta.migratedFrom, 3);
});

await test('the flat gallery is backfilled from album photographs, once', () => {
  const content = normalizeContent({ schema: 3, albums: [legacyAlbum], memories: [legacyMemory] });
  assert.deepEqual(galleryPhotos(content).map((photo) => photo.mediaId).sort(), ['md_a', 'md_b']);
  const again = normalizeContent(JSON.parse(JSON.stringify(content)));
  assert.equal(galleryPhotos(again).length, 2, 'normalising twice does not duplicate photographs');
});

await test('a document that already has a gallery keeps it untouched', () => {
  const content = normalizeContent({
    schema: 4,
    gallery: { photos: [{ id: 'ph_x', mediaId: 'md_x' }] },
    albums: [legacyAlbum],
  });
  assert.deepEqual(galleryPhotos(content).map((photo) => photo.id), ['ph_x']);
});

await test('chapters link to albums, not to the old memories list', () => {
  const content = normalizeContent({
    schema: 3,
    memories: [legacyMemory],
    chapters: [{ id: 'ch_1', title: 'Leaving', memoryIds: ['me_old'] }],
  });
  assert.deepEqual(content.chapters[0].albumIds, ['me_old']);
  assert.equal('memoryIds' in content.chapters[0], false);
});

await test('an album keeps its own photograph collection', () => {
  const content = normalizeContent({ schema: 3, albums: [legacyAlbum], galleries: [] });
  assert.equal(albumPhotoCount(content.albums[0]), 1);
  galleryPhotos(content).forEach((photo) => {
    assert.notEqual(photo.id, content.albums[0].photos[0].id, 'gallery and album records are separate');
  });
});

console.log('Legacy imported archives');

const legacyMoment = {
  id: 'm1',
  title: 'A morning in the mountains',
  date: '2021-07-14',
  place: 'Chamonix',
  category: 'Travel',
  story: 'We walked before sunrise. The valley was still asleep.',
  photo: 'photo-1',
  tags: ['walking', 'alps'],
};

const legacyThought = { id: 't1', title: 'On slowness', text: 'Slow is a decision, not a condition.', date: '2022-01-04' };
const legacyGoal = { id: 'g1', text: 'Learn to sail', done: false, category: 'Someday', priority: 'high' };

const legacyBackup = {
  moments: [legacyMoment],
  thoughts: [legacyThought],
  goals: [legacyGoal],
  photos: [{ id: 'photo-1', dataUrl: PNG, name: 'valley.png' }],
};

await test('legacy backup is recognised', () => {
  assert.equal(looksLikeLegacy(legacyBackup), true);
  assert.equal(looksLikeLegacy({ format: 'unwritten-backup', content: {} }), false);
});

const mapped = mapLegacyData(legacyBackup);

await test('one legacy moment becomes one album with its photograph', () => {
  assert.equal(mapped.report.moments, 1);
  assert.equal(mapped.content.albums.length, 1);
  const album = mapped.content.albums[0];
  assert.equal(album.title, 'A morning in the mountains');
  assert.equal(album.location, 'Chamonix');
  assert.equal(album.date, '2021-07-14');
  assert.equal(album.photos.length, 1, 'the linked photograph is attached');
  assert.ok(album.photos[0].mediaId, 'photo has a media id');
  assert.ok(mapped.mediaFiles.some((file) => file.dataUrl === PNG), 'photo data is carried over for restore');
  assert.deepEqual(album.tags, ['walking', 'alps']);
  assert.equal('memories' in mapped.content, false);
});

await test('thoughts and tasks survive migration', () => {
  assert.equal(mapped.content.thoughts.length, 1);
  assert.equal(mapped.content.thoughts[0].title, 'On slowness');
  assert.equal(mapped.content.goals.length, 1);
  assert.equal(mapped.content.goals[0].title, 'Learn to sail');
});

await test('orphan photographs are preserved in a recovered album', () => {
  const plan = mapLegacyData({
    moments: [],
    photos: [
      { id: 'p1', dataUrl: PNG },
      { id: 'p2', dataUrl: PNG2 },
    ],
  });
  assert.equal(plan.report.photos, 2);
  assert.equal(plan.content.albums.length, 1);
  assert.equal(plan.content.albums[0].photos.length, 2);
  assert.match(plan.content.albums[0].title, /Recovered/i);
});

await test('legacy moments with many photographs keep all of them', () => {
  const plan = mapLegacyData({
    moments: [{ id: 'm2', title: 'Collection', date: '2020-02-02', photos: [PNG, PNG, 'https://example.com/remote.jpg'] }],
  });
  const album = plan.content.albums[0];
  assert.equal(album.photos.length, 3);
  assert.equal(album.photos.filter((photo) => photo.mediaId).length, 2);
  assert.equal(album.photos.find((photo) => photo.url)?.url, 'https://example.com/remote.jpg');
  assert.equal(album.coverPhotoId, album.photos[0].id);
});

await test('legacy ids are namespaced so they cannot collide with new entries', () => {
  const plan = mapLegacyData({ moments: [{ id: 'abc', title: 'x', date: '2020-01-01' }] });
  assert.match(plan.content.albums[0].id, /^lg_/);
});

await test('buildMigrationPlan groups discovered entries by shape', () => {
  const plan = buildMigrationPlan({ entries: [legacyMoment, legacyThought, legacyGoal], photos: [{ id: 'photo-1', dataUrl: PNG }] });
  assert.equal(plan.report.moments, 1);
  assert.equal(plan.report.thoughts, 1);
  assert.equal(plan.report.goals, 1);
});

await test('legacy JSON is accepted through the backup interpreter', async () => {
  const interpreted = await interpretBackup(legacyBackup);
  assert.equal(interpreted.type, 'legacy');
  assert.equal(interpreted.report.moments, 1);
  assert.equal(interpreted.mediaFiles.length, 1);
});

console.log('Gallery — one flat collection');

await test('every photograph appears once, in the owner order', () => {
  const content = normalizeContent({
    gallery: { photos: [{ id: 'a', mediaId: 'md_a' }, { id: 'b', mediaId: 'md_b' }, { id: 'c', mediaId: 'md_c' }] },
  });
  assert.deepEqual(galleryPhotos(content).map((photo) => photo.id), ['a', 'b', 'c']);
});

await test('a photograph is never listed twice and needs no album', () => {
  const content = normalizeContent({
    gallery: { photos: [{ id: 'a', mediaId: 'md_a' }, { id: 'a2', mediaId: 'md_a' }, { id: 'b', url: 'https://x/y.jpg' }, { id: 'b2', url: 'https://x/y.jpg' }] },
  });
  assert.equal(galleryPhotos(content).length, 2);
  assert.ok(galleryPhotos(content).every((photo) => !photo.albumId));
});

await test('original proportions are kept from the stored size', () => {
  assert.equal(galleryPhotoRatio({ width: 1600, height: 1067 }), '1600 / 1067');
  assert.equal(galleryPhotoRatio({ width: null, height: null }), null);
  assert.equal(photoRatio({ width: 900, height: 1350 }), '900 / 1350');
  assert.equal(photoRatio({ width: 0, height: 1350 }), null);
});

await test('the gallery is its own collection, separate from albums', () => {
  const content = normalizeContent({
    gallery: { photos: [{ id: 'g1', mediaId: 'md_g' }] },
    albums: [createAlbum({ id: 'al1', photos: [createPhoto({ mediaId: 'md_a' })] })],
  });
  assert.deepEqual(galleryPhotos(content).map((photo) => photo.id), ['g1']);
  assert.equal(content.albums[0].photos.length, 1);
  assert.notEqual(galleryPhotos(content)[0].mediaId, content.albums[0].photos[0].mediaId);
});

console.log('Memories — the album model');

const threePhotos = () => [
  createPhoto({ mediaId: 'md_a', caption: 'First light' }),
  createPhoto({ mediaId: 'md_b' }),
  createPhoto({ mediaId: 'md_c' }),
];

await test('the story keeps paragraphs and photographs in order', () => {
  const photos = threePhotos();
  const album = normalizeContent({
    albums: [
      {
        ...createAlbum({ photos }),
        story: [
          { type: 'text', text: 'We left before the sun.' },
          { type: 'photo', photoId: photos[1].id, size: 'half' },
          { type: 'photo', photoId: photos[2].id, size: 'half' },
          { type: 'text', text: 'And then the rain.' },
        ],
      },
    ],
  }).albums[0];
  assert.equal(album.story.length, 4);
  assert.equal(album.story[1].size, 'half');
  assert.equal(album.story[3].text, 'And then the rain.');
});

await test('invalid sizes and layouts fall back instead of breaking the page', () => {
  const photos = threePhotos();
  const album = normalizeContent({
    albums: [
      {
        ...createAlbum({ photos }),
        storyLayout: 'collage-of-chaos',
        story: [{ type: 'photo', photoId: photos[0].id, size: 'gigantic' }],
      },
    ],
  }).albums[0];
  assert.equal(album.storyLayout, 'editorial');
  assert.equal(album.story[0].size, 'wide');
});

await test('photographs deleted from an album leave the page flow too', () => {
  const photos = threePhotos();
  const album = normalizeContent({
    albums: [
      {
        ...createAlbum({ photos }),
        story: [
          { type: 'photo', photoId: photos[0].id, size: 'wide' },
          { type: 'text', text: 'kept' },
          { type: 'photo', photoId: 'ph_missing', size: 'full' },
        ],
      },
    ],
  }).albums[0];
  assert.deepEqual(album.story.map((block) => block.type), ['photo', 'text']);
});

await test('an album without a story still composes every photograph', () => {
  const photos = threePhotos();
  const album = createAlbum({ photos });
  const story = albumStory(album);
  assert.equal(story.length, 2, 'the cover is not repeated in the flow');
  assert.equal(story[0].photoId, photos[1].id);
  assert.ok(story.every((block) => block.type === 'photo' && block.size));
});

await test('the cover is the hero, never repeated in the flow', () => {
  const photos = threePhotos();
  const album = createAlbum({
    photos,
    coverPhotoId: photos[1].id,
    story: [
      { id: 'b1', type: 'photo', photoId: photos[0].id, size: 'wide' },
      { id: 'b2', type: 'text', text: 'between' },
      { id: 'b3', type: 'photo', photoId: photos[1].id, size: 'full' },
      { id: 'b4', type: 'photo', photoId: photos[2].id, size: 'third' },
    ],
  });
  const flow = albumFlowStory(album);
  assert.deepEqual(flow.map((block) => block.type), ['photo', 'text', 'photo']);
  assert.equal(albumCoverPhoto(album).id, photos[1].id);
});

await test('half and third photographs are grouped into rows', () => {
  const photo = (id) => ({ id, type: 'photo', photoId: id, size: 'half' });
  const groups = groupStoryBlocks([photo('a'), photo('b'), photo('c'), { id: 't', type: 'text', text: 'x', size: null }]);
  assert.deepEqual(groups.map((group) => group.blocks.length), [2, 1, 1]);
  assert.equal(groups[1].size, 'half');
  assert.equal(groups[2].blocks[0].type, 'text');

  const thirds = groupStoryBlocks([
    { id: '1', type: 'photo', photoId: '1', size: 'third' },
    { id: '2', type: 'photo', photoId: '2', size: 'third' },
    { id: '3', type: 'photo', photoId: '3', size: 'third' },
    { id: '4', type: 'photo', photoId: '4', size: 'third' },
  ]);
  assert.deepEqual(thirds.map((group) => group.blocks.length), [3, 1]);
});

await test('a card line prefers the custom excerpt, then the writing without markup', () => {
  const withExcerpt = createAlbum({ excerpt: 'A short line', description: '<p>Long story</p>' });
  assert.equal(albumExcerpt(withExcerpt), 'A short line');
  const without = createAlbum({ description: '<p>First <b>light</b> &amp; silence.</p>' });
  assert.equal(albumExcerpt(without), 'First light & silence.');
});

await test('uploading photographs adds them to the album and sets a cover', () => {
  const album = addPhotoRecords(createAlbum({ photos: [] }), [{ id: 'md_1' }, { id: 'md_2' }]);
  assert.equal(album.photos.length, 2);
  assert.equal(album.coverPhotoId, album.photos[0].id);
  assert.equal(album.story.filter((block) => block.type === 'photo').length, 2);
  assert.equal(albumPhotoCount(album), 2);
});

await test('an album takes as many photographs as its owner gives it', () => {
  const records = Array.from({ length: 12 }, (_, index) => ({ id: `md_${index}` }));
  const album = addPhotoRecords(createAlbum({ photos: [] }), records);
  assert.equal(album.photos.length, 12);
});

await test('removing the cover photograph promotes another and clears its blocks', () => {
  let album = addPhotoRecords(createAlbum(), [{ id: 'md_1' }, { id: 'md_2' }]);
  const removed = album.photos[0].id;
  album = removePhoto(album, removed);
  assert.equal(album.photos.length, 1);
  assert.notEqual(album.coverPhotoId, removed);
  assert.ok(album.story.every((block) => block.photoId !== removed));
});

await test('setting an unknown cover is ignored', () => {
  const album = addPhotoRecords(createAlbum(), [{ id: 'md_1' }]);
  assert.equal(setCoverPhoto(album, 'ph_nope').coverPhotoId, album.photos[0].id);
  assert.equal(setCoverPhoto(album, album.photos[0].id).coverPhotoId, album.photos[0].id);
});

await test('a paragraph can be written between two photographs', () => {
  const album = addPhotoRecords(createAlbum(), [{ id: 'md_1' }, { id: 'md_2' }]);
  const { album: next, blockId } = insertStoryText(album, 0);
  assert.equal(next.story.length, 3);
  assert.equal(next.story[1].type, 'text');
  assert.equal(next.story[1].id, blockId);
});

await test('duplicating an album is fully independent', () => {
  const base = addPhotoRecords(createAlbum({ coverPhotoId: null, title: 'Original', story: [] }), [{ id: 'md_1' }, { id: 'md_2' }]);
  const withCover = setCoverPhoto(base, base.photos[1].id);
  const copy = duplicateAlbum(withCover);

  assert.notEqual(copy.id, withCover.id);
  assert.equal(copy.title, 'Original (copy)');
  assert.equal(copy.photos.length, 2);
  assert.equal(copy.photos[0].id === withCover.photos[0].id, false, 'photograph ids are new');
  assert.equal(copy.coverPhotoId, copy.photos[1].id, 'the chosen cover is preserved');
  assert.equal(copy.story.length, withCover.story.length);
  copy.story.filter((block) => block.type === 'photo').forEach((block) => {
    assert.ok(copy.photos.some((photo) => photo.id === block.photoId), 'the flow points at the copy');
  });
});

await test('a page can be reordered without losing anything', () => {
  const album = addPhotoRecords(createAlbum(), [{ id: 'md_1' }, { id: 'md_2' }, { id: 'md_3' }]);
  const reversed = [...album.story].reverse();
  const next = setStory(album, reversed);
  assert.deepEqual(next.story.map((block) => block.id), reversed.map((block) => block.id));
  assert.equal(albumStory(next).length, 3);
});

await test('storyFromPhotos and syncStoryWithPhotos never lose a photograph', () => {
  const photos = threePhotos().map((photo) => ({ ...photo }));
  assert.equal(storyFromPhotos(photos).length, 3);
  assert.equal(storyFromPhotos(photos, { excludePhotoId: photos[0].id }).length, 2);
  const synced = syncStoryWithPhotos([{ id: 't', type: 'text', text: 'hello' }], photos);
  assert.equal(synced.length, 4);
  assert.equal(synced[0].type, 'text');
});

await test('previous and next albums follow the shelf order', () => {
  const content = normalizeContent({
    albums: [
      createAlbum({ id: 'm1', title: 'Older', date: '2020-01-01' }),
      createAlbum({ id: 'm2', title: 'Middle', date: '2021-01-01' }),
      createAlbum({ id: 'm3', title: 'Newer', date: '2022-01-01' }),
    ],
  });
  assert.deepEqual(sortedAlbums(content).map((album) => album.id), ['m3', 'm2', 'm1']);
  const middle = adjacentAlbums(content, 'm2');
  assert.equal(middle.previous.id, 'm3');
  assert.equal(middle.next.id, 'm1');
  assert.equal(middle.index, 1);
  assert.equal(adjacentAlbums(content, 'nope').previous, null);
});

await test('hidden albums stay out of the shelf but in the archive', () => {
  const content = normalizeContent({
    albums: [createAlbum({ id: 'shown', date: '2021-01-01' }), createAlbum({ id: 'hidden', date: '2022-01-01', visible: false })],
  });
  assert.deepEqual(sortedAlbums(content).map((album) => album.id), ['shown']);
  assert.equal(content.albums.length, 2);
  assert.equal(adjacentAlbums(content, 'hidden').previous, null);
});

console.log('Shortcuts derived from the albums');

await test('the shortcuts are the albums — nothing else', () => {
  const one = createAlbum({ id: 'a1', title: 'Northern Light' });
  const two = createAlbum({ id: 'a2', title: 'Quiet Rooms' });
  assert.deepEqual(albumFilters([one, two]), [
    { id: 'a1', label: 'Northern Light' },
    { id: 'a2', label: 'Quiet Rooms' },
  ]);
  assert.deepEqual(albumFilters([]), []);
});

await test('creating an album creates its shortcut', () => {
  const albums = [createAlbum({ id: 'a1', title: 'One' })];
  const created = [...albums, createAlbum({ id: 'a2', title: 'Two' })];
  assert.deepEqual(albumFilters(created).map((filter) => filter.label), ['One', 'Two']);
});

await test('renaming an album renames its shortcut', () => {
  const albums = [createAlbum({ id: 'a1', title: 'One' })];
  const renamed = albums.map((album) => (album.id === 'a1' ? { ...album, title: 'Renamed' } : album));
  assert.deepEqual(albumFilters(renamed).map((filter) => filter.label), ['Renamed']);
});

await test('deleting an album removes its shortcut', () => {
  const albums = [createAlbum({ id: 'a1', title: 'One' }), createAlbum({ id: 'a2', title: 'Two' })];
  const left = albums.filter((album) => album.id !== 'a1');
  assert.deepEqual(albumFilters(left).map((filter) => filter.id), ['a2']);
});

await test('no hardcoded category survives anywhere in the album records', () => {
  const forbidden = ['TRAVEL', 'ICELAND', 'WINTER', 'ROAD', 'INTERIORS', 'HOME', 'LIGHT'];
  const content = defaultContent();
  const labels = albumFilters(content.albums).map((filter) => filter.label.toUpperCase());
  forbidden.forEach((label) => assert.equal(labels.includes(label), false));
  const section = content.sections.find((item) => item.type === 'memories');
  assert.equal('categories' in section.content, false);
});

console.log('Chapters');

await test('automatic chapters group albums by year', () => {
  const content = normalizeContent({
    albums: [
      createAlbum({ title: 'A', date: '2021-05-01' }),
      createAlbum({ title: 'B', date: '2021-08-01' }),
      createAlbum({ title: 'C', date: '2019-01-01' }),
    ],
  });
  const chapters = autoChaptersFromAlbums(content);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].dateLabel, '2021');
  assert.equal(chapters[0].albumIds.length, 2);
});

await test('chapter photographs combine direct photos and linked album photos', () => {
  const content = normalizeContent({});
  const photo = createPhoto({ mediaId: 'md_1' });
  content.albums = [createAlbum({ id: 'al1', photos: [photo] })];
  const photos = chapterPhotos({ photoIds: ['md_2'], albumIds: ['al1'] }, content);
  assert.equal(photos.length, 2);
});

await test('normalising a photograph keeps legacy url references', () => {
  const album = createAlbum({ photos: [{ mediaId: null, url: 'https://example.com/a.jpg', caption: 'legacy' }] });
  const content = normalizeContent({ albums: [album] });
  assert.equal(content.albums[0].photos[0].url, 'https://example.com/a.jpg');
});

console.log('Someday — tasks and progress');

await test('progress is computed: 0% empty, 100% all done', () => {
  assert.deepEqual(taskStats([]), { total: 0, done: 0, open: 0, percent: 0 });
  const all = [setTaskCompleted(createGoal({ id: 'a' }), true), setTaskCompleted(createGoal({ id: 'b' }), true)];
  assert.equal(taskStats(all).percent, 100);
});

await test('three of five done is 60%, and un-ticking one is 40%', () => {
  const tasks = Array.from({ length: 5 }, (_, index) => createGoal({ id: `t${index}`, title: `Task ${index}`, order: index }));
  let list = tasks.map((task, index) => (index < 3 ? setTaskCompleted(task, true) : task));
  assert.equal(taskStats(list).percent, 60);
  list = list.map((task) => (task.id === 't1' ? setTaskCompleted(task, false) : task));
  assert.equal(taskStats(list).percent, 40);
  assert.deepEqual(taskStats(list), { total: 5, done: 2, open: 3, percent: 40 });
});

await test('ticking writes the flag and the moment it was done', () => {
  const task = createGoal({ id: 'g', title: 'Sail' });
  const done = setTaskCompleted(task, true, '2026-03-02T10:00:00.000Z');
  assert.equal(done.completed, true);
  assert.equal(done.completedAt, '2026-03-02T10:00:00.000Z');
  const reopened = setTaskCompleted(done, false);
  assert.equal(reopened.completed, false);
  assert.equal(reopened.completedAt, null);
  assert.equal(toggleTask(task).completed, true);
});

await test('new tasks are appended, never capped', () => {
  const tasks = [createGoal({ id: 'a', order: 2 }), createGoal({ id: 'b', order: 7 })];
  const task = createTask('  Learn to sail  ', tasks);
  assert.equal(task.title, 'Learn to sail');
  assert.equal(task.order, 8);
  assert.equal(task.completed, false);
  assert.equal(createTask('   ', tasks).title, 'Untitled task');
  assert.equal(nextTaskOrder([]), 1);
  const many = Array.from({ length: 40 }, (_, index) => createTask(`Task ${index}`, Array.from({ length: index }, () => createGoal())));
  assert.equal(many.length, 40);
});

await test('drag-and-drop order is stored on every task', () => {
  const tasks = [createGoal({ id: 'c', order: 2 }), createGoal({ id: 'a', order: 0 }), createGoal({ id: 'b', order: 1 })];
  const ordered = reorderTasks(tasks);
  assert.deepEqual(ordered.map((task) => [task.id, task.order]), [['c', 0], ['a', 1], ['b', 2]]);
  assert.deepEqual(sortedGoals(ordered).map((task) => task.id), ['c', 'a', 'b']);
});

await test('a deadline is described, never written back to the task', () => {
  const task = createGoal({ title: 'By the coast', targetDate: '2026-01-10' });
  assert.equal(taskDueState(task, new Date('2026-01-06T12:00:00')), 'soon');
  assert.equal(taskDueState(task, new Date('2026-01-20T12:00:00')), 'overdue');
  assert.equal(taskDueState(task, new Date('2026-01-10T08:00:00')), 'today');
  assert.equal(taskDueState(task, new Date('2025-11-10T08:00:00')), 'later');
  assert.equal(taskDueState(createGoal(), new Date()), 'none');
  assert.equal(taskDueState({ ...task, completed: true }, new Date('2026-01-01T12:00:00')), 'done');
});

await test('tasks sort by their stored order, not by completion', () => {
  const goals = [
    createGoal({ id: 'a', title: 'Done', completed: true, order: 1 }),
    createGoal({ id: 'b', title: 'Low', order: 0 }),
    createGoal({ id: 'c', title: 'High', order: 5 }),
  ];
  assert.deepEqual(sortedGoals(goals).map((goal) => goal.id), ['b', 'a', 'c']);
  assert.deepEqual(goalStats(goals), { total: 3, done: 1, open: 2, percent: 33 });
});

console.log('Merging backups');

await test('mergeContent adds new items without duplicating existing ones', () => {
  const current = normalizeContent(defaultContent());
  current.albums = [createAlbum({ id: 'keep', title: 'Mine' })];
  const incoming = normalizeContent(defaultContent());
  incoming.albums = [createAlbum({ id: 'keep', title: 'Mine' }), createAlbum({ id: 'new', title: 'Theirs' })];
  const merged = mergeContent(current, incoming);
  assert.equal(merged.albums.length, 2);
  assert.equal(merged.sections.length, current.sections.length, 'sections are not overwritten by a merge');
});

await test('mergeContent merges the gallery by photograph, not by collection', () => {
  const current = normalizeContent({ gallery: createGallery({ photos: [{ id: 'p1', mediaId: 'md_1' }] }) });
  const incoming = normalizeContent({ gallery: createGallery({ photos: [{ id: 'p1', mediaId: 'md_1' }, { id: 'p2', mediaId: 'md_2' }] }) });
  const merged = mergeContent(current, incoming);
  assert.equal(merged.gallery.photos.length, 2);
});

await test('replace mode swaps the document', () => {
  const merged = mergeContent(defaultContent(), normalizeContent({ albums: [createAlbum({ title: 'Only' })] }), { replace: true });
  assert.equal(merged.albums.length, 1);
});

console.log('Section state');

await test('empty sections are recognised from their own collection', () => {
  const content = normalizeContent({});
  const gallery = createSection('gallery');
  const memories = createSection('memories');
  const someday = createSection('someday');
  assert.equal(sectionIsEmpty(gallery, content), true);
  assert.equal(sectionIsEmpty(memories, content), true);
  assert.equal(sectionIsEmpty(someday, content), true);
  assert.equal(sectionIsEmpty(gallery, normalizeContent({ gallery: { photos: [{ mediaId: 'md_1' }] } })), false);
  assert.equal(sectionIsEmpty(memories, normalizeContent({ albums: [createAlbum()] })), false);
  assert.equal(sectionIsEmpty(someday, normalizeContent({ goals: [createGoal()] })), false);
});

await test('the default section rhythm is compact', () => {
  const content = defaultContent();
  assert.equal(content.site.theme.layout.sectionSpace, 80);
});

await test('older documents are tightened once, not repeatedly', () => {
  const legacy = normalizeContent({ schema: 3, site: { theme: { layout: { sectionSpace: 128 } } } });
  assert.equal(legacy.site.theme.layout.sectionSpace, 80);
  assert.equal(legacy.meta.designRevision, 2);
  const again = normalizeContent(legacy);
  assert.equal(again.site.theme.layout.sectionSpace, 80);
  const relaxed = normalizeContent({ meta: { designRevision: 2 }, site: { theme: { layout: { sectionSpace: 160 } } } });
  assert.equal(relaxed.site.theme.layout.sectionSpace, 160);
});

console.log(`\n${passed} checks passed${process.exitCode ? ' — with failures' : ''}.`);
