/**
 * Local image endpoint tests — no browser, no Vite.
 *   node scripts/test-images.mjs
 *
 * Starts the exact handler the dev server mounts (scripts/local-images-plugin.mjs)
 * on a throwaway http server, pointed at a temp directory, and proves that an
 * upload becomes a real file on disk that can be deleted again.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  createImageFileServer,
  createImageHandler,
  extensionFor,
  safeBaseName,
  sniffKind,
} from './local-images-plugin.mjs';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 0)]);

let passed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(`      ${error.message}`);
    process.exitCode = 1;
  }
};

const dir = await mkdtemp(path.join(tmpdir(), 'unwritten-images-'));
const PORT_PREFIX = '/api/images';
const handler = createImageHandler({ targets: [dir] });

const server = createServer((req, res) => {
  if (!req.url.startsWith(PORT_PREFIX)) {
    res.statusCode = 404;
    res.end('not the image api');
    return;
  }
  req.url = req.url.slice(PORT_PREFIX.length) || '/';
  Promise.resolve(handler(req, res, () => {
    res.statusCode = 404;
    res.end('{}');
  })).catch((error) => {
    res.statusCode = 500;
    res.end(String(error));
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}${PORT_PREFIX}`;
const request = (url, options) => fetch(url, options);

console.log('Image endpoint');

await test('GET reports the store and how many pictures it holds', async () => {
  const response = await request(base);
  assert.equal(response.status, 200);
  const json = await response.json();
  assert.equal(json.ok, true);
  assert.equal(json.count, 0);
  assert.ok(json.dir);
});

let uploaded = null;

await test('POST writes an actual file into the image directory', async () => {
  const response = await request(base, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-file-name': encodeURIComponent('My Holiday (2).png') },
    body: PNG,
  });
  assert.equal(response.status, 201);
  const json = await response.json();
  assert.equal(json.ok, true);
  assert.match(json.url, /^images\/my-holiday-2-[a-z0-9]+-[a-f0-9]{6}\.png$/);
  const file = path.join(dir, json.name);
  const info = await stat(file);
  assert.equal(info.size, PNG.length);
  const onDisk = await readFile(file);
  assert.deepEqual(onDisk, PNG);
  uploaded = json;
});

await test('the same picture uploaded twice never overwrites the first file', async () => {
  const response = await request(base, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-file-name': 'duplicate.png' },
    body: PNG,
  });
  const json = await response.json();
  assert.equal(json.ok, true);
  if (json.name === uploaded.name) throw new Error('second upload reused the first file name');
  const files = await readdir(dir);
  assert.ok(files.length >= 2, 'expected two files on disk');
  await request(`${base}/${encodeURIComponent(json.name)}`, { method: 'DELETE' });
});

await test('jpeg bytes are recognised even when labelled loosely', async () => {
  const response = await request(base, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', 'x-file-name': 'loose.jpeg' },
    body: JPEG,
  });
  assert.equal(response.status, 201);
  const json = await response.json();
  assert.match(json.name, /\.jpg$/);
  await request(`${base}/${encodeURIComponent(json.name)}`, { method: 'DELETE' });
});

await test('a file that is not an image is refused and writes nothing', async () => {
  const before = (await readdir(dir)).length;
  const response = await request(base, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-file-name': 'fake.png' },
    body: Buffer.from('<script>alert(1)</script>not an image at all'),
  });
  assert.equal(response.status, 415);
  assert.equal((await readdir(dir)).length, before);
});

await test('a path-traversal file name cannot escape the image directory', async () => {
  const response = await request(base, {
    method: 'POST',
    headers: { 'content-type': 'image/png', 'x-file-name': encodeURIComponent('../../evil.png') },
    body: PNG,
  });
  assert.equal(response.status, 201);
  const json = await response.json();
  assert.ok(!json.name.includes('..'), 'name still contains a traversal');
  assert.ok(!json.name.includes('/'), 'name still contains a slash');
  const escaped = path.resolve(dir, '..', '..', 'evil.png');
  await assert.rejects(stat(escaped), 'a file escaped the image directory');
  await request(`${base}/${encodeURIComponent(json.name)}`, { method: 'DELETE' });
});

await test('DELETE removes the file from disk', async () => {
  const file = path.join(dir, uploaded.name);
  assert.ok((await stat(file)).isFile());
  const response = await request(`${base}/${encodeURIComponent(uploaded.name)}`, { method: 'DELETE' });
  assert.equal(response.status, 200);
  await assert.rejects(stat(file));
});

await test('DELETE refuses traversal names and leaves the project alone', async () => {
  const response = await request(`${base}/${encodeURIComponent('../package.json')}`, { method: 'DELETE' });
  assert.equal(response.status, 400);
  const projectFile = path.join(process.cwd(), 'package.json');
  assert.ok((await stat(projectFile)).isFile(), 'the project package.json was touched');
});

console.log('\nNames and sniffing');

await test('file names are slugged, never trusted', () => {
  assert.equal(safeBaseName('My Holiday (2).JPG'), 'my-holiday-2');
  assert.equal(safeBaseName('../../etc/passwd'), 'passwd');
  assert.equal(safeBaseName('..\\..\\win\\evil.png'), 'evil');
  assert.equal(safeBaseName(''), 'photograph');
  assert.equal(safeBaseName('Ünïcode Näme.png'), 'unicode-name');
});

await test('extensions follow the content type before the file name', () => {
  assert.equal(extensionFor('image/webp', 'photo.jpg'), 'webp');
  assert.equal(extensionFor('image/png; charset=binary', 'x'), 'png');
  assert.equal(extensionFor('', 'photo.jpeg'), 'jpg');
  assert.equal(extensionFor('application/octet-stream', 'photo.exe'), '');
});

await test('magic bytes identify the real format', () => {
  assert.equal(sniffKind(PNG), 'image/png');
  assert.equal(sniffKind(JPEG), 'image/jpeg');
  assert.equal(sniffKind(Buffer.from('RIFF????WEBPxxxx')), 'image/webp');
  assert.equal(sniffKind(Buffer.from('not an image at all')), null);
  assert.equal(sniffKind(Buffer.alloc(0)), null);
});

/* ------------------------------------------------------------------ */
/* Serving the files themselves                                        */
/* ------------------------------------------------------------------ */

console.log('\nImage file server');

const filesDir = await mkdtemp(path.join(tmpdir(), 'unwritten-files-'));
const fileServer = createServer((req, res) => {
  Promise.resolve(
    createImageFileServer({ targets: [filesDir] })(req, res, () => {
      res.statusCode = 404;
      res.end('fallthrough');
    }),
  ).catch((error) => {
    res.statusCode = 500;
    res.end(String(error));
  });
});
await new Promise((resolve) => fileServer.listen(0, '127.0.0.1', resolve));
const fileBase = `http://127.0.0.1:${fileServer.address().port}`;

await writeFile(path.join(filesDir, 'first.png'), PNG);

await test('a stored photograph is served with the right type and no cache', async () => {
  const response = await fetch(`${fileBase}/images/first.png`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cache-control'), 'no-cache');
  assert.equal((await response.arrayBuffer()).byteLength, PNG.length);
});

await test('a photograph written after the server started is served at once', async () => {
  // Vite's static handler answers with index.html here; this route reads disk.
  await writeFile(path.join(filesDir, 'just-uploaded.webp'), Buffer.from('RIFF????WEBPxxxx'));
  const response = await fetch(`${fileBase}/images/just-uploaded.webp`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/webp');
  assert.equal(await response.text(), 'RIFF????WEBPxxxx');
});

await test('HEAD answers headers without a body', async () => {
  const response = await fetch(`${fileBase}/images/first.png`, { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-length'), String(PNG.length));
  assert.equal((await response.arrayBuffer()).byteLength, 0);
});

await test('missing files, traversal and unknown types fall through untouched', async () => {
  for (const url of ['/images/missing.png', '/images/..%2Fsecret.png', '/images/notes.txt', '/images/nested/photo.png']) {
    const response = await fetch(`${fileBase}${url}`);
    assert.equal(response.status, 404, `${url} should not be handled`);
    assert.equal(await response.text(), 'fallthrough');
  }
});

await new Promise((resolve) => fileServer.close(resolve));
await rm(filesDir, { recursive: true, force: true });

await new Promise((resolve) => server.close(resolve));
await rm(dir, { recursive: true, force: true });

console.log(`\n${passed} image endpoint checks passed.`);
if (process.exitCode) console.log('Image endpoint checks failed.');
