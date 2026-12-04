import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** Roten + alla undermappar med ett eget manifest.json. */
function extensionDirs() {
  const dirs = ['.'];
  for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    if (fs.existsSync(path.join(ROOT, entry.name, 'manifest.json'))) dirs.push(entry.name);
  }
  return dirs;
}

test('stödmodulen är synkad till alla tillägg', () => {
  const template = read('templates/support.js');
  const dirs = extensionDirs();
  assert.ok(dirs.length >= 2, 'minst två tillägg ska finnas');
  for (const dir of dirs) {
    const file = path.join(dir, 'src/lib/support.js');
    assert.equal(read(file), template, `${file} behöver npm run support:sync`);
  }
});

test('alla tillägg har stödavsnitt i README och kort i inställningarna', () => {
  for (const dir of extensionDirs()) {
    const readme = read(path.join(dir, 'README.md'));
    assert.ok(readme.includes('<!-- STOD:START -->'), `${dir}/README.md saknar stödavsnitt`);
    assert.ok(readme.includes('paypal.me/Rickard3dPrint'));
    assert.ok(readme.includes('ko-fi.com/tokke2'));
    const options = read(path.join(dir, 'src/options.html'));
    assert.ok(options.includes('<!-- STOD:KORT:START -->'), `${dir}/src/options.html saknar stödkort`);
    assert.ok(options.includes('support-paypal'));
    assert.ok(options.includes('support-kofi'));
    const popup = read(path.join(dir, 'src/popup.html'));
    assert.ok(popup.includes('support-link'), `${dir}/src/popup.html saknar stödlänk`);
  }
});

test('STOD.md är anpassad för repot och innehåller båda länkarna', () => {
  const support = read('STOD.md');
  assert.match(support, /Apache-2\.0/);
  assert.match(support, /Windows/); // hjälpavsnittet nämner Windows bland plattformarna
  assert.ok(support.includes('https://paypal.me/Rickard3dPrint'));
  assert.ok(support.includes('https://ko-fi.com/tokke2'));
  assert.ok(support.includes('scenkoll/README.md'));
  assert.ok(support.includes('npm run support:sync'));
});

test('båda tilläggen har support-nycklarna på svenska och engelska', async () => {
  for (const file of ['src/lib/i18n.js', 'scenkoll/src/lib/i18n.js']) {
    const { STRINGS } = await import(new URL(`../${file}`, import.meta.url).href);
    for (const key of ['support.title', 'support.paypal', 'support.kofi', 'support.link']) {
      assert.ok(STRINGS.sv[key], `${file} saknar ${key} (sv)`);
      assert.ok(STRINGS.en[key], `${file} saknar ${key} (en)`);
    }
  }
});
