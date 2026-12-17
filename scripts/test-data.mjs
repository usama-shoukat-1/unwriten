/**
 * Data-layer tests — no browser required.
 *   node scripts/test-data.mjs
 * Covers normalisation, legacy migration, backup merging and selectors.
 */
import assert from 'node:assert/strict';
import {
  normalizeContent,
  defaultContent,
  createSection,
  createAlbum,
  createMemory,
  createPhoto,
  createGoal,
  createThought,
} from '../src/model/schema.js';
import { mapLegacyData, looksLikeLegacy, buildMigrationPlan } from '../src/services/migration.js';
import { mergeContent, interpretBackup } from '../src/services/backup.js';
import { goalStats, sortedGoals, autoChaptersFromMemories, filterAlbums, chapterPhotos } from '../src/model/selectors.js';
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
  assert.equal(formatCount(1, 'memory'), '1 memory');
  assert.equal(formatCount(2, 'memory'), '2 memories');
  assert.equal(formatCount(2, 'entry'), '2 entries');
  assert.equal(formatCount(0, 'album'), '0 albums');
  assert.equal(formatCount(3, 'album'), '3 albums');
  assert.equal(formatCount(7, 'photograph'), '7 photographs');
  assert.equal(formatCount(4, 'chapter'), '4 chapters');
  assert.equal(formatCount(2, 'day'), '2 days');
  assert.equal(formatCount(2, 'story'), '2 stories');
});

console.log('Schema');

await test('default content has the six original sections and a theme', () => {
  const content = defaultContent();
  assert.equal(content.schema, 3);
  assert.deepEqual(
    content.sections.map((s) => s.type),
    ['hero', 'gallery', 'memories', 'journey', 'thoughts', 'someday'],
  );
  assert.ok(content.site.theme.colors.bg);
  assert.equal(new Set(content.sections.map((s) => s.slug)).size, content.sections.length);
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
});

console.log('Legacy migration');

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

await test('one legacy moment becomes one memory with its photograph', () => {
  assert.equal(mapped.report.moments, 1);
  assert.equal(mapped.content.memories.length, 1);
  const memory = mapped.content.memories[0];
  assert.equal(memory.title, 'A morning in the mountains');
  assert.equal(memory.location, 'Chamonix');
  assert.equal(memory.date, '2021-07-14');
  assert.equal(memory.photos.length, 1, 'the linked photograph is attached');
  assert.ok(memory.photos[0].mediaId, 'photo has a media id');
  assert.ok(mapped.mediaFiles.some((file) => file.dataUrl === PNG), 'photo data is carried over for restore');
  assert.equal(memory.tags.length, 2);
});

await test('thoughts and goals survive migration', () => {
  assert.equal(mapped.content.thoughts.length, 1);
  assert.equal(mapped.content.thoughts[0].title, 'On slowness');
  assert.equal(mapped.content.goals.length, 1);
  assert.equal(mapped.content.goals[0].title, 'Learn to sail');
  assert.equal(mapped.content.goals[0].priority, 'high');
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
  const memory = plan.content.memories[0];
  assert.equal(memory.photos.length, 3);
  assert.equal(memory.photos.filter((photo) => photo.mediaId).length, 2);
  assert.equal(memory.photos.find((photo) => photo.url)?.url, 'https://example.com/remote.jpg');
  assert.equal(memory.coverPhotoId, memory.photos[0].id);
});

await test('legacy ids are namespaced so they cannot collide with new entries', () => {
  const plan = mapLegacyData({ moments: [{ id: 'abc', title: 'x', date: '2020-01-01' }] });
  assert.match(plan.content.memories[0].id, /^lg_/);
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
  assert.equal(interpreted.report.memories, 1);
  assert.equal(interpreted.mediaFiles.length, 1);
});

console.log('Merge & selectors');

await test('mergeContent adds new items without duplicating existing ones', () => {
  const current = normalizeContent(defaultContent());
  current.memories = [createMemory({ id: 'keep', title: 'Mine' })];
  const incoming = normalizeContent(defaultContent());
  incoming.memories = [createMemory({ id: 'keep', title: 'Mine' }), createMemory({ id: 'new', title: 'Theirs' })];
  const merged = mergeContent(current, incoming);
  assert.equal(merged.memories.length, 2);
  assert.equal(merged.sections.length, current.sections.length, 'sections are not overwritten by a merge');
});

await test('replace mode swaps the document', () => {
  const merged = mergeContent(defaultContent(), normalizeContent({ albums: [createAlbum({ title: 'Only' })] }), { replace: true });
  assert.equal(merged.albums.length, 1);
});

await test('goals sort by open state, priority then order', () => {
  const goals = [
    createGoal({ id: 'a', title: 'Done', completed: true, priority: 'high', order: 1 }),
    createGoal({ id: 'b', title: 'Low', priority: 'low', order: 0 }),
    createGoal({ id: 'c', title: 'High', priority: 'high', order: 5 }),
  ];
  const sorted = sortedGoals(goals);
  assert.equal(sorted[0].id, 'c');
  assert.equal(sorted[sorted.length - 1].id, 'a');
  assert.deepEqual(goalStats(goals), { total: 3, done: 1, open: 2, percent: 33 });
});

await test('automatic chapters group memories by year', () => {
  const content = normalizeContent({});
  content.memories = [
    createMemory({ title: 'A', date: '2021-05-01' }),
    createMemory({ title: 'B', date: '2021-08-01' }),
    createMemory({ title: 'C', date: '2019-01-01' }),
  ];
  const chapters = autoChaptersFromMemories(content);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].dateLabel, '2021');
  assert.equal(chapters[0].photoIds ?? chapters[0].memories.length, 2);
});

await test('album filtering matches categories, tags and search text', () => {
  const albums = [
    createAlbum({ title: 'Mountains', categories: ['Travel'], tags: ['alps'], photos: [] }),
    createAlbum({ title: 'Rooms', categories: ['Interiors'], photos: [] }),
  ];
  assert.equal(filterAlbums(albums, { category: 'travel' }).length, 1);
  assert.equal(filterAlbums(albums, { query: 'alps' }).length, 1);
  assert.equal(filterAlbums(albums).length, 2);
});

await test('chapter photographs combine direct photos and linked memory photos', () => {
  const content = normalizeContent({});
  const photo = createPhoto({ mediaId: 'md_1' });
  content.memories = [createMemory({ id: 'mem1', photos: [photo] })];
  const photos = chapterPhotos({ photoIds: ['md_2'], memoryIds: ['mem1'] }, content);
  assert.equal(photos.length, 2);
});

await test('normalising a photo keeps legacy url references', () => {
  const memory = createMemory({ photos: [{ mediaId: null, url: 'https://example.com/a.jpg', caption: 'legacy' }] });
  const content = normalizeContent({ memories: [memory] });
  assert.equal(content.memories[0].photos[0].url, 'https://example.com/a.jpg');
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
