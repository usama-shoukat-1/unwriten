/**
 * Layout guards — no browser required.
 *   node scripts/test-layout.mjs
 *
 * These assert the CSS contract that keeps the editor's right-hand settings
 * drawer from clipping its own cards. The bug they lock down (measured in a real
 * Chromium render before the fix):
 *
 *   .settings-body  { display: grid; flex: 1; overflow-y: auto }   <- definite height
 *   .disclosure     { overflow: hidden }                            <- min size 0
 *
 * With a definite-height grid, clipping cards are free to shrink, so every row
 * was squashed to fit the panel: a card measured 154px while holding 312px of
 * fields, scrollHeight === clientHeight (nothing to scroll to), and the inputs
 * below the fold were silently cut off. The drawer must therefore stay a flex
 * column of non-shrinking cards inside one scroll container.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(join(here, '..', 'src', 'styles', file), 'utf8');

const styles = {
  'base.css': read('base.css'),
  'editor.css': read('editor.css'),
  'site.css': read('site.css'),
};

let passed = 0;
const test = (name, fn) => {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(`      ${error.message}`);
    process.exitCode = 1;
  }
};

/** Every declaration body whose selector list contains `selector` exactly. */
function blocks(selector) {
  const found = [];
  for (const [file, css] of Object.entries(styles)) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /([^{}]+)\{([^{}]*)\}/g;
    let match;
    while ((match = rule.exec(clean))) {
      const selectors = match[1].split(',').map((part) => part.trim());
      if (selectors.includes(selector)) found.push({ file, body: match[2].replace(/\s+/g, ' ').trim() });
    }
  }
  return found;
}

function declarations(selector) {
  return blocks(selector).map((block) => block.body).join(' ');
}

function expectDeclaration(selector, property, value, { absent = false } = {}) {
  const body = declarations(selector);
  assert.ok(body, `no ${selector} rule found in any stylesheet`);
  const pattern = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i');
  const match = body.match(pattern);
  if (absent) {
    assert.equal(match, null, `${selector} must not declare ${property} (found "${match?.[1]?.trim()}")`);
    return;
  }
  assert.ok(match, `${selector} must declare ${property}`);
  assert.ok(
    match[1].toLowerCase().includes(value.toLowerCase()),
    `${selector} ${property} should include "${value}", found "${match[1].trim()}"`,
  );
}

console.log('Drawer layout');

test('the drawer body is a flex column that can shrink and scroll', () => {
  expectDeclaration('.settings-body', 'display', 'flex');
  expectDeclaration('.settings-body', 'flex-direction', 'column');
  expectDeclaration('.settings-body', 'min-height', '0');
  expectDeclaration('.settings-body', 'overflow-y', 'auto');
  expectDeclaration('.settings-body', 'box-sizing', 'border-box');
  assert.ok(
    !/display\s*:\s*grid/i.test(declarations('.settings-body')),
    '.settings-body must not be a grid: a definite-height grid squashes auto rows',
  );
});

test('the drawer body never pins its own height', () => {
  for (const block of blocks('.settings-body')) {
    assert.ok(!/(^|;)\s*(height|max-height)\s*:/i.test(block.body), `.settings-body in ${block.file} pins a height: ${block.body}`);
  }
});

test('cards inside the drawer body keep their natural height', () => {
  expectDeclaration('.settings-body > *', 'flex', '0 0 auto');
});

test('a disclosure card does not clip its own content', () => {
  expectDeclaration('.disclosure', 'overflow', '', { absent: true });
  expectDeclaration('.disclosure', 'height', '', { absent: true });
  expectDeclaration('.disclosure', 'max-height', '', { absent: true });
  expectDeclaration('.disclosure', 'position', '', { absent: true });
});

test('an open card body flows in a column with no fixed height', () => {
  expectDeclaration('.disclosure-body', 'display', 'flex');
  expectDeclaration('.disclosure-body', 'flex-direction', 'column');
  expectDeclaration('.disclosure-body', 'height', '', { absent: true });
  expectDeclaration('.disclosure-body', 'max-height', '', { absent: true });
  expectDeclaration('.disclosure-body', 'position', '', { absent: true });
});

test('the drawer itself is a fixed flex column with a non-shrinking head', () => {
  expectDeclaration('.settings-drawer', 'position', 'fixed');
  expectDeclaration('.settings-drawer', 'display', 'flex');
  expectDeclaration('.settings-drawer', 'flex-direction', 'column');
  expectDeclaration('.settings-head', 'flex', 'none');
});

test('no drawer-scoped rule re-introduces a clipped or floating card', () => {
  for (const selector of ['.settings-drawer .disclosure', '.settings-drawer .disclosure-body']) {
    for (const rule of blocks(selector)) {
      assert.ok(!/overflow\s*:\s*hidden/i.test(rule.body), `${selector} in ${rule.file} clips its content with overflow: hidden`);
      assert.ok(!/(^|;)\s*(height|max-height)\s*:/i.test(rule.body), `${selector} in ${rule.file} pins a height`);
      assert.ok(!/position\s*:\s*(absolute|fixed)/i.test(rule.body), `${selector} in ${rule.file} is taken out of flow`);
    }
  }
});

test('the drawer keeps a stable width across breakpoints', () => {
  assert.match(styles['editor.css'], /\.settings-drawer\s*\{[^}]*width:\s*396px/, 'desktop drawer width missing');
  assert.match(styles['editor.css'], /max-width:\s*1240px[^@]*\.settings-drawer\s*\{\s*width:\s*360px/, 'tablet drawer width missing');
  assert.match(styles['editor.css'], /max-width:\s*760px[^@]*\.settings-drawer\s*\{[^}]*width:\s*100%/, 'mobile drawer width missing');
});

test('the accordion reveal animates without touching layout height', () => {
  const css = styles['base.css'];
  const keyframes = css.match(/@keyframes disclosure-reveal\s*\{([\s\S]*?)\}\s*\}/);
  assert.ok(keyframes, 'disclosure-reveal keyframes missing');
  assert.ok(!/height|max-height|margin/i.test(keyframes[1]), 'the reveal must only animate opacity/transform, never height');
  assert.match(css, /prefers-reduced-motion: reduce/, 'reduced-motion fallback missing');
});

console.log(`\n${passed} layout guards passed.`);
if (process.exitCode) console.log('Layout guards failed.');
