import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SETTINGS,
  mergeSettings,
  normalizeTheme,
  getSettings,
  saveSettings,
  getHistory,
  addHistory,
  clearHistory
} from '../src/lib/settings.js';

test('mergeSettings ger kompletta standardvärden', () => {
  assert.deepEqual(mergeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(mergeSettings('skräp'), DEFAULT_SETTINGS);
});

test('mergeSettings rensar felaktiga värden', () => {
  const clean = mergeSettings({
    language: 'fr',
    theme: 'neon',
    tmdbKey: '  abc123  ',
    wikiLang: 'de',
    maxComments: 9999,
    autoLookup: false,
    verify: false
  });
  assert.equal(clean.language, 'auto');
  assert.equal(clean.theme, 'auto');
  assert.equal(clean.tmdbKey, 'abc123');
  assert.equal(clean.wikiLang, 'sv');
  assert.equal(clean.maxComments, 100);
  assert.equal(clean.autoLookup, false);
  assert.equal(clean.verify, false);
});

test('mergeSettings klämmer antal kommentarer och behåller giltiga val', () => {
  assert.equal(mergeSettings({ maxComments: 1 }).maxComments, 5);
  assert.equal(mergeSettings({ maxComments: 'abc' }).maxComments, DEFAULT_SETTINGS.maxComments);
  assert.equal(mergeSettings({ wikiLang: 'en' }).wikiLang, 'en');
  assert.equal(mergeSettings({ language: 'en', theme: 'dark' }).theme, 'dark');
});

test('normalizeTheme faller tillbaka på auto', () => {
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('auto'), 'auto');
  assert.equal(normalizeTheme('royal'), 'auto');
});

test('storage-funktionerna fungerar utan chrome (Node/test)', async () => {
  assert.deepEqual(await getSettings(), DEFAULT_SETTINGS);
  assert.equal((await saveSettings({ maxComments: 12 })).maxComments, 12);
  assert.deepEqual(await getHistory(), []);
  assert.equal((await addHistory({ title: 'The Matrix' })).length, 1);
  assert.deepEqual(await clearHistory(), []);
});

test('mergeSettings hanterar film/serie och inlärning', () => {
  assert.equal(DEFAULT_SETTINGS.searchTv, true);
  assert.equal(DEFAULT_SETTINGS.learning, true);
  assert.equal(mergeSettings({ searchTv: false }).searchTv, false);
  assert.equal(mergeSettings({ learning: false }).learning, false);
  assert.equal(mergeSettings({ learning: true, searchTv: true }).learning, true);
});
