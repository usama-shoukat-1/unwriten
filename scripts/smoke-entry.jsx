/**
 * End-to-end smoke test in a simulated browser (jsdom + fake IndexedDB).
 *   npm run smoke
 *
 * It renders the real app, enters Edit Mode, adds a section, changes the
 * theme, saves, reopens the archive from storage, and opens content managers.
 * It is not a substitute for a visual check, but it proves the wiring works.
 */
import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:5173/#/',
  pretendToBeVisual: true,
});

const { window } = dom;
const define = (name, value) => {
  try {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  } catch {
    /* some globals are read-only in Node — leave them alone */
  }
};

define('window', window);
define('document', window.document);
define('navigator', window.navigator);
define('location', window.location);
define('history', window.history);
define('HTMLElement', window.HTMLElement);
define('Element', window.Element);
define('Node', window.Node);
define('Event', window.Event);
define('MouseEvent', window.MouseEvent);
define('KeyboardEvent', window.KeyboardEvent);
define('CustomEvent', window.CustomEvent);
define('HashChangeEvent', window.HashChangeEvent || class HashChangeEvent extends window.Event {});
define('getComputedStyle', window.getComputedStyle.bind(window));
define('localStorage', window.localStorage);
define('self', window);
globalThis.IS_REACT_ACT_ENVIRONMENT = false;

window.matchMedia = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent() {
    return false;
  },
});

class IO {
  constructor(callback) {
    this.callback = callback;
  }
  observe(target) {
    this.callback([{ isIntersecting: true, target }], this);
  }
  unobserve() {}
  disconnect() {}
}
window.IntersectionObserver = IO;
define('IntersectionObserver', IO);

window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
URL.createObjectURL = () => 'blob:mock-url';
URL.revokeObjectURL = () => {};
window.URL.createObjectURL = URL.createObjectURL;
window.URL.revokeObjectURL = URL.revokeObjectURL;
const { readFile } = await import('node:fs/promises');
const { resolve: resolvePath } = await import('node:path');

define('fetch', async (input) => {
  const url = String(input);
  try {
    const file = resolvePath('public', url.replace(/^\.?\//, ''));
    const buffer = await readFile(file);
    return new Response(buffer, { status: 200, headers: { 'content-type': url.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' } });
  } catch {
    return new Response('', { status: 404 });
  }
});

// jsdom has no canvas pipeline; provide a deterministic stand-in so image
// compression and thumbnailing can be exercised end to end.
define('createImageBitmap', async () => ({ width: 1200, height: 1500, close() {} }));
class FakeOffscreenCanvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }
  getContext() {
    return { drawImage() {}, imageSmoothingQuality: 'high' };
  }
  convertToBlob({ type } = {}) {
    return Promise.resolve(new Blob(['fake-image-bytes'], { type: type || 'image/webp' }));
  }
}
define('OffscreenCanvas', FakeOffscreenCanvas);
window.fetch = globalThis.fetch;

const errors = [];
window.addEventListener('error', (event) => errors.push(event.error || event.message));
const originalError = console.error;
console.error = (...args) => {
  const text = args.map(String).join(' ');
  if (text.includes('not wrapped in act')) return; // harmless in this harness
  errors.push(text);
  originalError(...args);
};

let passed = 0;
let failed = 0;
const results = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(label, predicate, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const value = predicate();
      if (value) return value;
    } catch {
      /* keep waiting */
    }
    await sleep(40);
  }
  const snapshot = {
    modals: [...document.querySelectorAll('.modal-title')].map((node) => node.textContent),
    mediaTiles: document.querySelectorAll('.media-tile').length,
    emptiness: [...document.querySelectorAll('.empty-title')].map((node) => node.textContent),
    buttons: [...document.querySelectorAll('.modal-panel button')].map((node) => node.textContent.trim()).slice(0, 14),
  };
  throw new Error(`Timed out waiting for: ${label} :: ${JSON.stringify(snapshot)}`);
}

function check(name, fn) {
  try {
    fn();
    passed += 1;
    results.push(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    results.push(`  ✗ ${name}\n      ${error.message}`);
  }
}

// Same as check(), but awaits the body. Never call an async test with check():
// the rejection would escape and the test would silently pass.
async function checkAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    results.push(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    results.push(`  ✗ ${name}\n      ${error.message}`);
  }
}

const byText = (selector, text) =>
  [...document.querySelectorAll(selector)].find((node) => (node.textContent || '').trim().toLowerCase().includes(text.toLowerCase()));

const click = async (node) => {
  if (!node) throw new Error('Cannot click a missing element');
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  await sleep(120);
};

const typeInto = async (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(60);
};

/* ------------------------------------------------------------------ */

/** Put fake media records straight into IndexedDB (no canvas in jsdom). */
async function seedMedia(ids) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('unwritten-archive', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('content')) database.createObjectStore('content');
      if (!database.objectStoreNames.contains('media')) database.createObjectStore('media', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('meta')) database.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite');
    ids.forEach((id) => {
      tx.objectStore('media').put({
        id,
        name: `${id}.webp`,
        type: 'image/webp',
        kind: 'image',
        width: 1200,
        height: 1500,
        size: 2048,
        createdAt: new Date().toISOString(),
        blob: new Blob(['x'], { type: 'image/webp' }),
        thumb: new Blob(['x'], { type: 'image/webp' }),
      });
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const { createRoot } = await import('react-dom/client');
const React = await import('react');
const { App } = await import('../src/App.jsx');
const { normalizeContent } = await import('../src/model/schema.js');

const root = createRoot(document.getElementById('root'));
root.render(React.createElement(App));

console.log('Smoke test: THE UNWRITTEN\n');

try {
  await waitFor('archive to open', () => document.body.textContent.includes('THE UNWRITTEN'));
  check('site renders after loading from storage', () => {
    if (!document.querySelector('.site-header')) throw new Error('header missing');
    if (!document.querySelector('.site-main')) throw new Error('main missing');
  });

  await waitFor('welcome overlay', () => byText('button', 'Start editing'));
  check('first run shows the welcome overlay', () => {
    if (!document.querySelector('.welcome-panel')) throw new Error('welcome panel missing');
  });
  check('scroll reveals are opt-in, not required for visibility', () => {
    if (document.documentElement.dataset.reveal !== 'on') throw new Error('reveal flag was not enabled');
  });
  check('an image-less hero shows the archive index', () => {
    const index = document.querySelector('.hero-index');
    if (!index) throw new Error('hero index missing');
    if (index.querySelectorAll('.hero-index-row').length < 3) throw new Error('hero index has too few entries');
  });
  check('empty sections collapse to a compact intro, not a heading plus a blank', () => {
    const quiet = document.querySelectorAll('.section.is-empty-quiet');
    if (quiet.length < 4) throw new Error(`expected compact empty sections, found ${quiet.length}`);
  });
  check('empty sections show a designed empty state', () => {
    const plates = document.querySelectorAll('.empty-plate');
    if (plates.length < 4) throw new Error(`expected at least 4 empty plates, found ${plates.length}`);
    const text = [...plates].map((plate) => plate.textContent).join(' ');
    if (!/album/i.test(text) || !/memory/i.test(text)) throw new Error('empty states do not explain their content');
  });

  await click(byText('button', 'Start editing'));
  await waitFor('editor bar', () => document.querySelector('.editor-bar'));
  check('Edit Mode opens the visual editor', () => {
    if (!document.querySelector('.editor-sidebar')) throw new Error('sidebar missing');
    if (!document.querySelector('.editor-tabs')) throw new Error('tabs missing');
  });
  check('editing shows the real section headings again', () => {
    const quiet = document.querySelectorAll('.section.is-empty-quiet');
    if (quiet.length) throw new Error(`${quiet.length} sections are still in visitor empty mode`);
  });
  check('sections are editable on the canvas', () => {
    const bars = document.querySelectorAll('.section-edit-bar');
    if (bars.length < 5) throw new Error(`expected section toolbars, found ${bars.length}`);
  });

  // Add a custom section through the Sections panel
  await click(byText('.editor-tab', 'Sections'));
  await waitFor('sections panel', () => byText('h3', 'Sections'));
  const countBefore = document.querySelectorAll('[data-section-id]').length;
  await click(byText('.editor-panel button', '+ Add'));
  await waitFor('add section sheet', () => byText('.add-section-label', 'Custom section'));
  await click(byText('.add-section-card', 'Custom section'));
  await sleep(200);
  check('a custom section can be added', () => {
    const countAfter = document.querySelectorAll('[data-section-id]').length;
    if (countAfter !== countBefore + 1) throw new Error(`section count ${countBefore} → ${countAfter}`);
  });

  // Undo / redo
  await click(document.querySelector('[aria-label="Undo (Ctrl+Z)"]'));
  await sleep(150);
  check('undo removes the section again', () => {
    const count = document.querySelectorAll('[data-section-id]').length;
    if (count !== countBefore) throw new Error(`expected ${countBefore}, found ${count}`);
  });
  await click(document.querySelector('[aria-label="Redo (Ctrl+Shift+Z)"]'));
  await sleep(150);
  check('redo restores it', () => {
    const count = document.querySelectorAll('[data-section-id]').length;
    if (count !== countBefore + 1) throw new Error(`expected ${countBefore + 1}, found ${count}`);
  });

  // Theme preset
  await click(byText('.editor-tab', 'Design'));
  await waitFor('design panel', () => byText('.preset-label', 'Gallery Paper'));
  await click(byText('.preset-label', 'Gallery Paper'));
  await sleep(200);
  check('theme presets change live design tokens', () => {
    const bg = document.documentElement.style.getPropertyValue('--bg');
    if (bg.trim().toLowerCase() !== '#f4f1ea') throw new Error(`--bg is ${bg}`);
  });

  // Home page live preview reflects inline text edits
  const headline = document.querySelector('.hero-title');
  check('hero headline is editable inline', () => {
    if (!headline) throw new Error('hero headline missing');
    const editable = document.querySelector('.hero-title textarea, textarea.hero-title');
    if (!editable) throw new Error('inline input not rendered for the headline');
  });

  // Save
  await click(byText('.editor-bar-right button', 'Save'));
  await waitFor('saved state', () => document.body.textContent.includes('All changes saved'), 9000);
  check('save persists the draft', () => {
    const mirror = JSON.parse(localStorage.getItem('unwritten:content-mirror') || 'null');
    if (!mirror) throw new Error('no local mirror written');
    if (mirror.sections.length !== countBefore + 1) throw new Error('saved sections do not match the editor');
    if (mirror.site.theme.colors.bg !== '#f4f1ea') throw new Error('theme was not persisted');
  });

  // Preview mode
  await click(byText('.editor-bar-right button', 'Preview'));
  await sleep(200);
  check('preview hides every editing control', () => {
    if (document.querySelector('.editor-sidebar')) throw new Error('sidebar still visible in preview');
    if (document.querySelector('.section-edit-bar')) throw new Error('section toolbars still visible in preview');
    if (!document.querySelector('.site-header')) throw new Error('site header missing in preview');
  });
  await click(byText('.editor-bar button', 'Back to editing'));
  await sleep(200);
  check('leaving preview returns to editing', () => {
    if (!document.querySelector('.editor-sidebar')) throw new Error('sidebar did not return');
  });

  // Content managers
  await click(byText('.editor-tab', 'Archive'));
  await waitFor('archive panel', () => byText('.manager-launch-row', 'Memories albums'));
  await click(byText('.manager-launch-row', 'Memories albums'));
  await waitFor('album manager', () => byText('button', '+ New album'));
  await click(byText('button', '+ New album'));
  await waitFor('album editor', () => document.querySelector('.album-studio-modal'));

  const albumPanel = () => document.querySelector('.album-studio-modal .modal-panel');

  // An album holds as many photographs as the owner gives it, from the library.
  await seedMedia(['md_smoke_1', 'md_smoke_2', 'md_smoke_3']);
  await click(byText('.album-studio-modal button', 'From library'));
  await waitFor('media picker tiles', () => document.querySelectorAll('.media-tile').length >= 2);
  const tiles = [...document.querySelectorAll('.media-tile')];
  await click(tiles[0]);
  await click(tiles[1]);
  await click(byText('.media-picker-foot button', 'photographs'));
  await sleep(300);
  check('an album can hold multiple photographs', () => {
    const blocks = document.querySelectorAll('.album-studio-modal .studio-block.is-photo');
    if (blocks.length !== 2) throw new Error(`composer lists ${blocks.length} photographs, expected 2`);
  });

  const albumTitleInput = document.querySelector('.album-studio-modal .studio-col--side input.input');
  await typeInto(albumTitleInput, 'Smoke test album');
  check('the studio title is editable', () => {
    if (!(albumPanel()?.textContent || '').includes('Smoke test album')) throw new Error('title did not update the studio');
  });

  const typeIntoArea = async (area, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(area, value);
    area.dispatchEvent(new window.Event('input', { bubbles: true }));
    await sleep(80);
  };
  const dragBlock = async (fromRow, toRow) => {
    const transfer = {
      effectAllowed: '',
      dropEffect: '',
      data: {},
      setData(key, value) {
        this.data[key] = value;
      },
      getData(key) {
        return this.data[key] || '';
      },
    };
    const fire = (node, type) => {
      const event = new window.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: transfer });
      node.dispatchEvent(event);
    };
    fire(fromRow.querySelector('.studio-grip'), 'dragstart');
    await sleep(60);
    fire(toRow, 'dragover');
    await sleep(40);
    fire(toRow, 'drop');
    await sleep(160);
  };

  await click(byText('.studio-add-row button', 'Paragraph at the end'));
  await waitFor('a paragraph block in the composer', () => document.querySelector('.album-studio-modal .studio-block.is-text textarea'));
  await typeIntoArea(document.querySelector('.album-studio-modal .studio-block.is-text textarea'), 'A paragraph written between the photographs.');
  check('paragraphs can be written between photographs', () => {
    const blocks = document.querySelectorAll('.album-studio-modal .studio-block');
    if (blocks.length !== 3) throw new Error(`${blocks.length} blocks, expected 3`);
    if (!document.querySelector('.album-studio-modal .studio-block.is-text textarea')?.value.includes('between the photographs')) {
      throw new Error('paragraph text was not stored');
    }
  });

  const secondPhotoBlock = document.querySelectorAll('.album-studio-modal .studio-block.is-photo')[1];
  const fullSize = [...secondPhotoBlock.querySelectorAll('.studio-size')].find((node) => node.textContent.trim() === 'Full');
  await click(fullSize);
  check('a photograph can be given its own weight', () => {
    if (!fullSize.classList.contains('is-active')) throw new Error('size choice not applied');
  });

  await dragBlock(
    document.querySelectorAll('.album-studio-modal .studio-block')[2],
    document.querySelectorAll('.album-studio-modal .studio-block')[0],
  );
  check('blocks reorder by dragging', () => {
    const first = document.querySelectorAll('.album-studio-modal .studio-block')[0];
    if (!first.classList.contains('is-text')) throw new Error('the paragraph did not move to the top');
  });

  const coverChoices = [...document.querySelectorAll('.album-studio-modal .studio-cover')];
  await click(coverChoices[1]);
  check('any photograph can be the cover', () => {
    const active = document.querySelector('.album-studio-modal .studio-cover.is-active');
    if (!active) throw new Error('no active cover');
    if (!active.querySelector('.studio-cover-no')?.textContent.includes('02')) throw new Error('second photograph was not chosen');
  });

  await click(document.querySelector('.album-studio-modal .studio-block.is-photo [aria-label="Remove from this album"]'));
  check('a photograph can be removed from the album', () => {
    if (document.querySelectorAll('.album-studio-modal .studio-block.is-photo').length !== 1) throw new Error('photograph was not removed');
    if (!document.querySelector('.album-studio-modal .studio-block.is-text')?.textContent.includes('between the photographs')) {
      throw new Error('removing a photograph also destroyed the paragraph');
    }
  });

  await click(byText('.album-studio-modal .studio-drop button', 'From library'));
  await waitFor('library picker again', () => document.querySelectorAll('.media-tile').length >= 1);
  await click(document.querySelector('.media-tile'));
  await click(byText('.media-picker-foot button', 'photograph'));
  await sleep(250);
  check('a photograph can be added back to the album', () => {
    if (document.querySelectorAll('.album-studio-modal .studio-block.is-photo').length !== 2) throw new Error('photograph was not added back');
  });

  for (const doneButton of [...document.querySelectorAll('.modal-foot button')].filter((node) => node.textContent.trim() === 'Done')) {
    await click(doneButton);
  }
  await sleep(250);

  await click(byText('.editor-bar-right button', 'Save'));
  await waitFor('second save', () => document.body.textContent.includes('All changes saved'), 9000);
  check('albums are persisted with the document', () => {
    const mirror = JSON.parse(localStorage.getItem('unwritten:content-mirror') || 'null');
    if (!mirror.albums.some((album) => album.title === 'Smoke test album')) throw new Error('album missing from saved document');
  });
  check('the composed album page is stored with the document', () => {
    const mirror = JSON.parse(localStorage.getItem('unwritten:content-mirror') || 'null');
    const album = mirror.albums.find((item) => item.title === 'Smoke test album');
    if (!album) throw new Error('the album was not saved');
    if (album.photos.length !== 2) throw new Error(`saved with ${album.photos.length} photographs`);
    if (!album.story?.some((block) => block.type === 'text' && block.text.includes('between the photographs'))) {
      throw new Error('the paragraph between photographs was not saved');
    }
    if (!album.story?.some((block) => block.type === 'photo' && block.size === 'full')) throw new Error('the chosen weight was not saved');
    if (!album.photos.some((photo) => photo.id === album.coverPhotoId)) throw new Error('the chosen cover was not saved');
  });

  // ...and duplicated then removed again, without touching anything else
  await click(byText('.manager-launch-row', 'Memories albums'));
  await waitFor('album manager reopened', () => byText('button', '+ New album'));
  const smokeRow = [...document.querySelectorAll('.album-manager-list .manager-row')].find((row) =>
    row.textContent.includes('Smoke test album'),
  );
  check('the written album appears in the archive with its facts', () => {
    if (!smokeRow) throw new Error('album missing from the manager');
    if (!smokeRow.textContent.includes('2 photographs')) throw new Error('photograph count wrong');
    if (!smokeRow.textContent.includes('1 paragraph')) throw new Error('paragraph count wrong');
  });

  await click(smokeRow.querySelector('[aria-label="Duplicate album"]'));
  await sleep(300);
  for (const doneButton of [...document.querySelectorAll('.modal-foot button')].filter((node) => node.textContent.trim() === 'Done')) {
    await click(doneButton);
  }
  await sleep(200);
  check('an album can be duplicated', () => {
    const rows = [...document.querySelectorAll('.album-manager-list .manager-row')];
    if (!rows.some((row) => row.textContent.includes('Smoke test album (copy)'))) throw new Error('no copy in the manager');
  });

  const copyRow = [...document.querySelectorAll('.album-manager-list .manager-row')].find((row) => row.textContent.includes('(copy)'));
  await click(copyRow.querySelector('[aria-label="Delete album"]'));
  await waitFor('delete confirmation', () => byText('.modal-foot button', 'Delete album'));
  await click(byText('.modal-foot button', 'Delete album'));
  await sleep(300);
  check('the duplicate can be deleted and the original survives', () => {
    const rows = [...document.querySelectorAll('.album-manager-list .manager-row')];
    if (rows.some((row) => row.textContent.includes('(copy)'))) throw new Error('copy was not deleted');
    if (!rows.some((row) => row.textContent.includes('Smoke test album'))) throw new Error('the original was deleted too');
  });
  await click(document.querySelector('.modal-close'));
  await sleep(200);

  // Sample content runs the real import pipeline (fetch → compress → store)
  await click(byText('.editor-tab', 'Archive'));
  await waitFor('sample button', () => byText('button', 'Add sample content'));
  await click(byText('button', 'Add sample content'));
  await sleep(2500);
  check('sample content is ingested through the media pipeline', () => {
    const text = document.body.textContent || '';
    if (!text.includes('Sample content added')) throw new Error('sample content was not added');
  });
  await click(byText('.editor-bar-right button', 'Save'));
  await waitFor('save after sample', () => document.body.textContent.includes('All changes saved'), 12000);
  check('sample albums and gallery photographs are stored with real media', () => {
    const mirror = JSON.parse(localStorage.getItem('unwritten:content-mirror') || 'null');
    const album = mirror.albums.find((item) => item.sample && item.photos.length >= 3);
    if (!album) throw new Error('no sample album with photographs');
    if (!album.photos.every((photo) => photo.mediaId)) throw new Error('sample photographs have no media ids');
    const wall = mirror.gallery?.photos || [];
    if (wall.length < 5) throw new Error(`the sample gallery holds ${wall.length} photographs`);
    if ('memories' in mirror) throw new Error('the document still has a second album collection');
  });

  // Someday is a task list: write a task, tick it, un-tick it, delete it
  window.location.hash = '#/';
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  await sleep(250);
  const notebook = await waitFor('someday notebook', () => document.querySelector('.someday-notebook'));
  check('the notebook renders tasks with live progress', () => {
    if (document.querySelector('.goal-item, .goal-card, .goal-list')) throw new Error('the old goal markup is still rendered');
    if (!notebook.querySelector('.someday-add-input')) throw new Error('no line to write on');
    if (!notebook.querySelector('.someday-meter-track[role="progressbar"]')) throw new Error('no live progress bar');
    const percent = notebook.querySelector('.someday-percent')?.textContent || '';
    const total = notebook.querySelectorAll('.someday-line.is-task').length;
    const done = notebook.querySelectorAll('.someday-line.is-task.is-done').length;
    const expected = total ? Math.round((done / total) * 100) : 0;
    if (Number.parseInt(percent, 10) !== expected) throw new Error(`progress reads ${percent}, expected ${expected}%`);
  });

  const taskLines = () => [...notebook.querySelectorAll('.someday-line.is-task')];
  const percentNow = () => Number.parseInt(notebook.querySelector('.someday-percent')?.textContent || '0', 10);
  const before = taskLines().length;

  await typeInto(notebook.querySelector('.someday-add-input'), 'Smoke task');
  notebook.querySelector('.someday-add').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor('task added to the page', () => taskLines().some((line) => line.textContent.includes('Smoke task')));
  check('a task is written straight onto the page', () => {
    if (taskLines().length !== before + 1) throw new Error(`expected ${before + 1} tasks, found ${taskLines().length}`);
    if (notebook.querySelector('.someday-add-input').value !== '') throw new Error('the writing line was not cleared');
  });

  const smokeLine = taskLines().find((line) => line.textContent.includes('Smoke task'));
  const percentBefore = percentNow();
  await click(smokeLine.querySelector('.someday-box'));
  await waitFor('task ticked', () => {
    const line = taskLines().find((node) => node.textContent.includes('Smoke task'));
    return line?.classList.contains('is-done');
  });
  check('ticking a task completes it and moves the progress bar', () => {
    const line = taskLines().find((node) => node.textContent.includes('Smoke task'));
    if (!line.querySelector('.someday-tick.is-drawn')) throw new Error('the tick was not drawn');
    if (!line.textContent.toLowerCase().includes('done')) throw new Error('no done stamp on the task');
    if (!(percentNow() > percentBefore)) throw new Error(`progress did not move: ${percentBefore}% → ${percentNow()}%`);
  });

  await click(taskLines().find((node) => node.textContent.includes('Smoke task')).querySelector('.someday-box'));
  await waitFor('task reopened', () => {
    const line = taskLines().find((node) => node.textContent.includes('Smoke task'));
    return line && !line.classList.contains('is-done');
  });
  check('un-ticking a task restores its line', () => {
    if (percentNow() !== percentBefore) throw new Error('progress did not return');
  });

  await click(taskLines().find((line) => line.textContent.includes('Smoke task')).querySelector('[aria-label^="Delete"]'));
  await waitFor('delete task confirmation', () => byText('.modal-foot button', 'Delete task'));
  await click(byText('.modal-foot button', 'Delete task'));
  await sleep(250);
  check('a test task can be deleted again without touching the others', () => {
    const text = notebook.textContent || '';
    if (text.includes('Smoke task')) throw new Error('the test task is still there');
    if (taskLines().length !== before) throw new Error(`expected ${before} tasks back, found ${taskLines().length}`);
  });

  // Every content manager opens without errors
  for (const label of ['Gallery photographs', 'Memories albums', 'Thoughts', 'Someday tasks', 'Journey chapters']) {
    await click(byText('.manager-launch-row', label));
    await waitFor(`manager: ${label}`, () => document.querySelector('.modal-panel .modal-title'));
    check(`manager opens: ${label}`, () => {
      const title = document.querySelector('.modal-panel .modal-title')?.textContent || '';
      if (!title) throw new Error('empty manager title');
    });
    await click(document.querySelector('.modal-close'));
    await sleep(180);
  }

  // Backup dialog
  await click(byText('button', 'Open backup tools'));
  await waitFor('backup dialog', () => document.querySelector('.modal-panel .modal-title'));
  check('backup tools open', () => {
    const text = document.querySelector('.modal-panel')?.textContent || '';
    if (!/backup/i.test(text)) throw new Error('backup dialog content missing');
  });
  await click(document.querySelector('.modal-close'));
  await sleep(180);

  // Section settings drawer
  await click([...document.querySelectorAll('[data-role="section-toolbar"] .section-edit-action')].find((node) => node.textContent.trim() === 'Edit'));
  await waitFor('section settings drawer', () => document.querySelector('aside.settings-drawer'));
  check('section settings open with layout and background controls', () => {
    const text = document.querySelector('aside.settings-drawer')?.textContent || '';
    if (!/Background|Layout|Container|Spacing/.test(text)) throw new Error(`settings content unexpected: ${text.slice(0, 120)}`);
  });
  const drawer = document.querySelector('aside.settings-drawer');
  const drawerBody = drawer.querySelector('.settings-body');
  const cards = () => [...drawerBody.querySelectorAll(':scope > .disclosure')];

  check('drawer is a head + one scrolling body, and every card is a direct child of the body', () => {
    if (!drawer.querySelector(':scope > .settings-head')) throw new Error('drawer head missing or nested');
    if (drawer.querySelectorAll(':scope > .settings-body').length !== 1) throw new Error('expected exactly one settings body');
    if (drawer.querySelector('.settings-head .settings-body')) throw new Error('settings head contains the body');
    if (!cards().length) throw new Error('no cards in the drawer body');
    const strays = [...drawerBody.children].filter((node) => !node.classList.contains('disclosure') && !node.classList.contains('settings-danger'));
    if (strays.length) throw new Error(`unexpected direct children: ${strays.map((n) => n.className).join(', ')}`);
    if (!drawerBody.querySelector(':scope > .settings-danger')) throw new Error('danger row missing');
  });

  await checkAsync('every settings card opens and closes on its own', async () => {
    const list = cards();
    if (list.length < 3) throw new Error(`expected several cards, saw ${list.length}`);
    for (const card of list) {
      const head = card.querySelector(':scope > .disclosure-head');
      if (!head) throw new Error('card without a head');
      if (head.getAttribute('aria-expanded') === 'true') await click(head);
      await sleep(30);
      if (head.getAttribute('aria-expanded') !== 'false') throw new Error('card did not close');
      if (card.querySelector(':scope > .disclosure-body')) throw new Error('closed card still renders a body');
      await click(head);
      await sleep(30);
      if (head.getAttribute('aria-expanded') !== 'true') throw new Error('card did not open');
      if (!card.querySelector(':scope > .disclosure-body')) throw new Error('open card has no body');
      // An open card is the last thing in its own box: nothing else is rendered inside it.
      const body = card.querySelector(':scope > .disclosure-body');
      if (body.parentElement !== card) throw new Error('body escaped its card');
      await click(head);
      await sleep(30);
    }
  });

  await checkAsync('all settings cards can stay open at once without losing their content', async () => {
    for (const card of cards()) {
      const head = card.querySelector(':scope > .disclosure-head');
      if (head.getAttribute('aria-expanded') !== 'true') await click(head);
    }
    await sleep(60);
    const list = cards();
    const open = list.filter((card) => card.classList.contains('is-open'));
    if (open.length !== list.length) throw new Error(`only ${open.length}/${list.length} cards open`);
    if (drawerBody.querySelectorAll('.disclosure-body').length !== list.length) throw new Error('body count does not match open cards');
    for (const card of list) {
      const body = card.querySelector(':scope > .disclosure-body');
      if (!body || !body.children.length) throw new Error('open card rendered an empty body');
      // No card may carry an inline height that could clip it.
      if (card.style.height || card.style.maxHeight) throw new Error('card has an inline height');
      if (body.style.height || body.style.maxHeight) throw new Error('card body has an inline height');
    }
  });

  check('every control in the drawer is rendered, labelled and enabled', () => {
    const controls = [...drawerBody.querySelectorAll('input:not([type="hidden"]), textarea, select')];
    if (controls.length < 8) throw new Error(`expected at least 8 controls, saw ${controls.length}`);
    const ids = new Set();
    for (const control of controls) {
      if (control.disabled) throw new Error(`disabled control ${control.id}`);
      if (control.closest('[aria-hidden="true"]')) throw new Error('control inside an aria-hidden node');
      if (control.id) {
        if (ids.has(control.id)) throw new Error(`duplicate control id ${control.id}`);
        ids.add(control.id);
        const label = drawerBody.querySelector(`label[for="${control.id}"]`);
        if (!label) throw new Error(`control ${control.id} has no label`);
        if (label.closest('.disclosure') !== control.closest('.disclosure')) throw new Error('label and control live in different cards');
      }
      const card = control.closest('.disclosure');
      if (!card || !card.classList.contains('is-open')) throw new Error('control rendered inside a collapsed card');
    }
    const buttons = [...drawerBody.querySelectorAll('button')];
    if (buttons.length < 1) throw new Error('drawer has no buttons');
  });

  await checkAsync('drawer cards keep document order when toggled repeatedly', async () => {
    const before = cards().map((card) => card.querySelector('.disclosure-head').textContent.trim());
    for (let i = 0; i < 2; i += 1) {
      const head = cards()[0].querySelector('.disclosure-head');
      await click(head);
      await sleep(20);
      await click(head);
      await sleep(20);
    }
    const after = cards().map((card) => card.querySelector('.disclosure-head').textContent.trim());
    if (before.join('|') !== after.join('|')) throw new Error('card order changed after toggling');
  });

  await click(document.querySelector('[aria-label="Close settings"]'));
  await sleep(200);

  // Exit editing and navigate
  await click(byText('.editor-bar-right button', 'Done'));
  await waitFor('editor closed', () => !document.querySelector('.editor-bar'));
  check('leaving Edit Mode returns the public site', () => {
    if (!document.querySelector('.site-header')) throw new Error('header did not come back');
    if (document.querySelector('.editor-sidebar')) throw new Error('sidebar still mounted');
  });

  window.location.hash = '#/s/gallery';
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  await sleep(300);
  check('section pages route correctly', () => {
    const title = document.querySelector('.page-title');
    if (!title) throw new Error('no page header');
  });
  check('a focused page states its title and intro exactly once', () => {
    const mastheads = document.querySelectorAll('.page-header');
    if (mastheads.length !== 1) throw new Error(`expected one masthead, saw ${mastheads.length}`);
    const titles = [...document.querySelectorAll('h1, h2')].filter((node) => /^(Photographs|Gallery)$/i.test(node.textContent.trim()));
    if (titles.length !== 1) throw new Error(`page title repeated ${titles.length}x`);
    // The same copy must not come back as a section head inside the page body.
    if (document.querySelector('.section-head')) throw new Error('section head repeated inside a focused page');
    const masthead = document.querySelector('.page-header');
    const eyebrow = masthead.querySelector('.eyebrow')?.textContent.trim().toLowerCase();
    const copy = [...document.querySelectorAll('.section-focused .eyebrow, .section-focused .section-title')]
      .map((node) => node.textContent.trim().toLowerCase())
      .filter(Boolean);
    if (eyebrow && copy.includes(eyebrow)) throw new Error(`eyebrow "${eyebrow}" repeated in the page body`);
    if (document.querySelector('.section-focused a[href="#/s/gallery"], .section-focused a[href="/s/gallery"]')) throw new Error('page links to itself');
  });
  check('a focused page carries its navigation position', () => {
    const index = document.querySelector('.page-header .page-index');
    if (!index) throw new Error('page index missing');
    if (!/^\d{2}$/.test(index.textContent.trim())) throw new Error(`unexpected page index "${index.textContent}"`);
    const navLinks = [...document.querySelectorAll('.nav-links a')].map((node) => node.textContent.trim().toLowerCase());
    const position = navLinks.indexOf('gallery');
    if (position < 0) throw new Error('gallery link missing from the navigation');
    if (Number(index.textContent.trim()) !== position + 2) throw new Error('page index does not match the navigation order');
  });
  check('the gallery is a flat wall of photographs, with no album chips', () => {
    if (document.querySelector('.photo-wall')) {
      if (document.querySelector('.section-focused .filter-bar .chip')) throw new Error('the gallery still shows album filters');
      if (document.querySelector('.section-focused .album-card')) throw new Error('the gallery still shows album cards');
    }
    if (!document.querySelector('.empty-plate, .photo-wall, .wall-item')) throw new Error('the gallery renders nothing');
  });
  await checkAsync('focused pages do not leak their masthead into other pages', async () => {
    for (const slug of ['memories', 'journey', 'thoughts', 'someday']) {
      window.location.hash = `#/s/${slug}`;
      window.dispatchEvent(new window.HashChangeEvent('hashchange'));
      await sleep(220);
      if (document.querySelectorAll('.page-header').length !== 1) throw new Error(`${slug}: masthead count wrong`);
      if (document.querySelector('.section-head')) throw new Error(`${slug}: section head repeated`);
      if (!document.querySelector('.page-title')) throw new Error(`${slug}: no page title`);
    }
  });

  window.location.hash = '#/';
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  await sleep(200);
  check('home renders the hero again', () => {
    if (!document.querySelector('.hero')) throw new Error('hero missing');
  });

  // Persistence across a reload, reading IndexedDB directly (mirror removed)
  const saved = JSON.parse(localStorage.getItem('unwritten:content-mirror'));
  root.unmount();
  localStorage.removeItem('unwritten:content-mirror');
  const { createLocalAdapter } = await import('../src/services/localAdapter.js');
  const { getMediaRecord } = await import('../src/services/media.js');
  const fresh = createLocalAdapter();
  const reloadedRaw = await fresh.loadContent();
  const reloaded = normalizeContent(reloadedRaw.content);
  check('the document reloads from IndexedDB without the localStorage mirror', () => {
    if (reloadedRaw.source !== 'indexeddb') throw new Error(`content came from ${reloadedRaw.source}`);
    if (reloaded.sections.length !== saved.sections.length) throw new Error('section mismatch');
    if (!reloaded.albums.some((album) => album.title === 'Smoke test album')) throw new Error('album lost on reload');
  });
  const record = await getMediaRecord(saved.albums.find((album) => album.sample)?.photos?.[0]?.mediaId);
  check('photographs reload from IndexedDB as blobs', () => {
    if (!record) throw new Error('media record missing');
    if (!record.blob) throw new Error('media record has no blob');
    if (!record.thumb) throw new Error('media record has no thumbnail');
  });

  // No IntersectionObserver (an old browser, or a failed polyfill): the page
  // must still show its content, and must not opt in to hidden reveals.
  delete globalThis.IntersectionObserver;
  delete window.IntersectionObserver;
  document.getElementById('root').innerHTML = '';
  const fallbackRoot = createRoot(document.getElementById('root'));
  fallbackRoot.render(React.createElement(App));
  await waitFor('fallback render', () => document.querySelector('.site-main .section'));
  check('without IntersectionObserver the site still renders visibly', () => {
    if (document.documentElement.dataset.reveal) throw new Error('reveal opt-in should stay off without an observer');
    const sections = document.querySelectorAll('.site-main .section');
    if (!sections.length) throw new Error('no sections rendered');
    if (!document.querySelector('.hero-title')) throw new Error('hero missing');
    if (document.body.textContent.includes('Something went wrong')) throw new Error('error boundary was triggered');
  });
  fallbackRoot.unmount();
} catch (error) {
  failed += 1;
  results.push(`  ✗ fatal: ${error.message}\n      ${(error.stack || '').split('\n').slice(1, 4).join('\n      ')}`);
}

console.log(results.join('\n'));
if (errors.length) {
  console.log('\nRuntime errors captured:');
  errors.slice(0, 12).forEach((error) => console.log(`  · ${String(error).slice(0, 400)}`));
}
console.log(`\n${passed} passed, ${failed} failed${errors.length ? `, ${errors.length} runtime error(s)` : ''}.`);
process.exit(failed || errors.length ? 1 : 0);
