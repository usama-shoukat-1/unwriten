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
import {
  goalStats,
  sortedGoals,
  autoChaptersFromMemories,
  filterAlbums,
  chapterPhotos,
  sortedMemories,
  memoryCoverPhoto,
  memoryStory,
  memoryFlowStory,
  memoryExcerpt,
  memoryPhotoCount,
  adjacentMemories,
} from '../src/model/selectors.js';
import { groupStoryBlocks, storyFromPhotos, syncStoryWithPhotos } from '../src/model/story.js';
import { createNote, filedNotes, goalProgress, isPartial, lastFiledAt, nextGoalOrder, setNoteCompleted } from '../src/features/goals/goalOps.js';
import {
  addPhotoRecords,
  duplicateMemory,
  insertStoryText,
  removePhoto,
  setCoverPhoto,
  setStory,
} from '../src/features/memories/memoryOps.js';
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

await test('new notes are appended to the notebook', () => {
  const goals = [createGoal({ id: 'a', order: 2 }), createGoal({ id: 'b', order: 7 })];
  const note = createNote('  Learn to sail  ', goals);
  assert.equal(note.title, 'Learn to sail');
  assert.equal(note.order, 8);
  assert.equal(note.completed, false);
  assert.equal(note.priority, 'normal');
  assert.equal(createNote('   ', goals).title, 'Untitled note');
  assert.equal(nextGoalOrder([]), 1);
});

await test('ticking files a note under done and unticking restores its progress', () => {
  const note = createGoal({ id: 'g', title: 'Sail', progress: 40 });
  const filed = setNoteCompleted(note, true, '2026-03-02T10:00:00.000Z');
  assert.equal(filed.completed, true);
  assert.equal(filed.completedAt, '2026-03-02T10:00:00.000Z');
  assert.equal(filed.progress, 100);
  assert.equal(goalProgress(filed), 100);

  const reopened = setNoteCompleted(filed, false);
  assert.equal(reopened.completed, false);
  assert.equal(reopened.completedAt, null);
  assert.equal(reopened.progress, 40, 'reopening must not flatten progress to 100 or 90');
});

await test('the done drawer lists the most recently filed note first', () => {
  const goals = [
    setNoteCompleted(createGoal({ id: 'old', title: 'Old' }), true, '2025-01-01T00:00:00.000Z'),
    createGoal({ id: 'open', title: 'Open' }),
    setNoteCompleted(createGoal({ id: 'new', title: 'New' }), true, '2026-05-05T00:00:00.000Z'),
  ];
  assert.deepEqual(filedNotes(goals).map((goal) => goal.id), ['new', 'old']);
  assert.equal(lastFiledAt(goals), '2026-05-05T00:00:00.000Z');
  assert.equal(lastFiledAt([createGoal({ id: 'x' })]), null);
  assert.equal(isPartial(createGoal({ id: 'p', progress: 30 })), true);
  assert.equal(isPartial(createGoal({ id: 'q', progress: 100 })), false);
  assert.equal(isPartial(setNoteCompleted(createGoal({ id: 'r', progress: 30 }), true)), false);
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


console.log('\nMemories — the page model');

const threePhotos = () => [
  createPhoto({ mediaId: 'md_a', caption: 'First light' }),
  createPhoto({ mediaId: 'md_b' }),
  createPhoto({ mediaId: 'md_c' }),
];

await test('a new memory is empty, custom and imposes no category', () => {
  const memory = createMemory();
  assert.equal(memory.category, '');
  assert.equal(memory.title, 'Untitled memory');
  assert.equal(memory.storyLayout, 'editorial');
  assert.deepEqual(memory.story, []);
  assert.equal(memory.excerpt, '');
  assert.equal(memory.photos.length, 0);
});

await test('the story keeps paragraphs and photographs in order', () => {
  const photos = threePhotos();
  const memory = normalizeContent({
    memories: [
      {
        ...createMemory({ photos }),
        story: [
          { type: 'text', text: 'We left before the sun.' },
          { type: 'photo', photoId: photos[1].id, size: 'half' },
          { type: 'photo', photoId: photos[2].id, size: 'half' },
          { type: 'text', text: 'And then the rain.' },
        ],
      },
    ],
  }).memories[0];
  assert.equal(memory.story.length, 4);
  assert.equal(memory.story[1].size, 'half');
  assert.equal(memory.story[3].text, 'And then the rain.');
});

await test('invalid sizes and layouts fall back instead of breaking the page', () => {
  const photos = threePhotos();
  const memory = normalizeContent({
    memories: [
      {
        ...createMemory({ photos }),
        storyLayout: 'collage-of-chaos',
        story: [{ type: 'photo', photoId: photos[0].id, size: 'gigantic' }],
      },
    ],
  }).memories[0];
  assert.equal(memory.storyLayout, 'editorial');
  assert.equal(memory.story[0].size, 'wide');
});

await test('photographs deleted from a memory leave the page flow too', () => {
  const photos = threePhotos();
  const raw = {
    ...createMemory({ photos }),
    story: [
      { type: 'photo', photoId: photos[0].id, size: 'wide' },
      { type: 'text', text: 'kept' },
      { type: 'photo', photoId: 'ph_missing', size: 'full' },
    ],
  };
  const memory = normalizeContent({ memories: [raw] }).memories[0];
  assert.deepEqual(memory.story.map((block) => block.type), ['photo', 'text']);
});

await test('old memories without a story get a designed rhythm', () => {
  const photos = threePhotos();
  const memory = createMemory({ photos });
  const story = memoryStory(memory);
  assert.equal(story.length, 2, 'the cover is not repeated in the flow');
  assert.equal(story[0].photoId, photos[1].id);
  assert.ok(story.every((block) => block.type === 'photo' && block.size));
});

await test('the cover is the hero, never repeated in the flow', () => {
  const photos = threePhotos();
  const memory = createMemory({ photos, coverPhotoId: photos[1].id, story: [
    { id: 'b1', type: 'photo', photoId: photos[0].id, size: 'wide' },
    { id: 'b2', type: 'text', text: 'between' },
    { id: 'b3', type: 'photo', photoId: photos[1].id, size: 'full' },
    { id: 'b4', type: 'photo', photoId: photos[2].id, size: 'third' },
  ] });
  const flow = memoryFlowStory(memory);
  assert.deepEqual(flow.map((block) => block.type), ['photo', 'text', 'photo']);
  assert.equal(memoryCoverPhoto(memory).id, photos[1].id);
});

await test('half and third photographs are grouped into rows', () => {
  const photo = (id) => ({ id, type: 'photo', photoId: id, size: 'half' });
  const groups = groupStoryBlocks([
    photo('a'), photo('b'), photo('c'),
    { id: 't', type: 'text', text: 'x', size: null },
  ]);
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

await test('a card line prefers the custom excerpt, then the story without markup', () => {
  const withExcerpt = createMemory({ excerpt: 'A short line', description: '<p>Long story</p>' });
  assert.equal(memoryExcerpt(withExcerpt), 'A short line');
  const without = createMemory({ description: '<p>First <b>light</b> &amp; silence.</p>' });
  assert.equal(memoryExcerpt(without), 'First light & silence.');
});

await test('uploading photographs adds them to the page and sets a cover', () => {
  const memory = addPhotoRecords(createMemory({ photos: [] }), [{ id: 'md_1' }, { id: 'md_2' }]);
  assert.equal(memory.photos.length, 2);
  assert.equal(memory.coverPhotoId, memory.photos[0].id);
  assert.equal(memory.story.filter((block) => block.type === 'photo').length, 2);
  assert.equal(memoryPhotoCount(memory), 2);
});

await test('removing the cover photograph promotes another and clears its blocks', () => {
  let memory = addPhotoRecords(createMemory(), [{ id: 'md_1' }, { id: 'md_2' }]);
  const removed = memory.photos[0].id;
  memory = removePhoto(memory, removed);
  assert.equal(memory.photos.length, 1);
  assert.notEqual(memory.coverPhotoId, removed);
  assert.ok(memory.story.every((block) => block.photoId !== removed));
});

await test('setting an unknown cover is ignored', () => {
  const memory = addPhotoRecords(createMemory(), [{ id: 'md_1' }]);
  assert.equal(setCoverPhoto(memory, 'ph_nope').coverPhotoId, memory.photos[0].id);
  assert.equal(setCoverPhoto(memory, memory.photos[0].id).coverPhotoId, memory.photos[0].id);
});

await test('a paragraph can be written between two photographs', () => {
  const memory = addPhotoRecords(createMemory(), [{ id: 'md_1' }, { id: 'md_2' }]);
  const { memory: next, blockId } = insertStoryText(memory, 0);
  assert.equal(next.story.length, 3);
  assert.equal(next.story[1].type, 'text');
  assert.equal(next.story[1].id, blockId);
});

await test('duplicating a memory is fully independent', () => {
  const base = addPhotoRecords(
    createMemory({ coverPhotoId: null, title: 'Original', story: [] }),
    [{ id: 'md_1' }, { id: 'md_2' }],
  );
  const chosenCover = base.photos[1].id;
  const withCover = setCoverPhoto(base, chosenCover);
  const copy = duplicateMemory(withCover);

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
  const memory = addPhotoRecords(createMemory(), [{ id: 'md_1' }, { id: 'md_2' }, { id: 'md_3' }]);
  const reversed = [...memory.story].reverse();
  const next = setStory(memory, reversed);
  assert.deepEqual(next.story.map((block) => block.id), reversed.map((block) => block.id));
  assert.equal(memoryStory(next).length, 3);
});

await test('storyFromPhotos and syncStoryWithPhotos never lose a photograph', () => {
  const photos = threePhotos().map((photo) => ({ ...photo }));
  assert.equal(storyFromPhotos(photos).length, 3);
  assert.equal(storyFromPhotos(photos, { excludePhotoId: photos[0].id }).length, 2);
  const synced = syncStoryWithPhotos([{ id: 't', type: 'text', text: 'hello' }], photos);
  assert.equal(synced.length, 4);
  assert.equal(synced[0].type, 'text');
});

await test('previous and next memories follow the diary order', () => {
  const content = normalizeContent({
    memories: [
      createMemory({ id: 'm1', title: 'Older', date: '2020-01-01' }),
      createMemory({ id: 'm2', title: 'Middle', date: '2021-01-01' }),
      createMemory({ id: 'm3', title: 'Newer', date: '2022-01-01' }),
    ],
  });
  assert.deepEqual(sortedMemories(content).map((memory) => memory.id), ['m3', 'm2', 'm1']);
  const middle = adjacentMemories(content, 'm2');
  assert.equal(middle.previous.id, 'm3');
  assert.equal(middle.next.id, 'm1');
  assert.equal(middle.index, 1);
  assert.equal(adjacentMemories(content, 'nope').previous, null);
});

await test('hidden memories stay out of the diary but in the archive', () => {
  const content = normalizeContent({
    memories: [
      createMemory({ id: 'shown', date: '2021-01-01' }),
      createMemory({ id: 'hidden', date: '2022-01-01', visible: false }),
    ],
  });
  assert.deepEqual(sortedMemories(content).map((memory) => memory.id), ['shown']);
  assert.equal(content.memories.length, 2);
  assert.equal(adjacentMemories(content, 'hidden').previous, null);
});

console.log(`\n${passed} checks passed${process.exitCode ? ' — with failures' : ''}.`);
