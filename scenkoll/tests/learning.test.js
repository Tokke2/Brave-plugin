import test from 'node:test';
import assert from 'node:assert/strict';

import {
  emptyKnowledge,
  normalizeKnowledge,
  clueTokens,
  tokenOverlap,
  learn,
  countLookup,
  applyLearning,
  mergeKnowledge,
  exportKnowledge,
  importKnowledge,
  learningStats,
  getKnowledge,
  saveKnowledge,
  clearKnowledge
} from '../src/lib/learning.js';

const clues = {
  title: 'Vilken film är detta?',
  description: 'This scene is from The Matrix (1999) #TheMatrix',
  hashtags: ['#TheMatrix', '#fyp'],
  comments: ['The Matrix', 'idk'],
  transcript: 'Follow the white rabbit',
  url: 'https://www.youtube.com/shorts/abc123'
};

test('emptyKnowledge och normalizeKnowledge rensar skräp', () => {
  assert.deepEqual(emptyKnowledge(), {
    version: 1,
    entries: [],
    stats: { lookups: 0, confirmations: 0, corrections: 0 }
  });
  const clean = normalizeKnowledge({
    entries: [
      { title: 'The Matrix', confirmations: 99, rejections: -5, tokens: ['matrix', 'matrix', ''] },
      null,
      { title: '' }
    ],
    stats: { lookups: '12', confirmations: 4 }
  });
  assert.equal(clean.entries.length, 1);
  assert.equal(clean.entries[0].key, 'the matrix');
  assert.equal(clean.entries[0].rejections, 0);
  assert.deepEqual(clean.entries[0].tokens, ['matrix']);
  assert.equal(clean.stats.lookups, 12);
  assert.deepEqual(normalizeKnowledge('skräp'), emptyKnowledge());
});

test('clueTokens plockar stabila ord utan URL:er och brus', () => {
  const tokens = clueTokens(clues);
  assert.ok(tokens.includes('matrix'));
  assert.ok(tokens.includes('rabbit'));
  assert.ok(!tokens.includes('https'));
  assert.ok(!tokens.includes('fyp'));
  assert.ok(!tokens.includes('this'));
  assert.ok(tokens.length <= 18);
  assert.equal(tokenOverlap(['matrix', 'rabbit'], ['matrix', 'scene']), 1);
  assert.equal(tokenOverlap([], ['matrix']), 0);
});

test('learn sparar bekräftelse och ledtrådar', () => {
  const knowledge = learn(emptyKnowledge(), {
    clues,
    title: 'The Matrix',
    kind: 'movie',
    correct: true
  });
  assert.equal(knowledge.entries.length, 1);
  assert.equal(knowledge.entries[0].confirmations, 1);
  assert.equal(knowledge.entries[0].kind, 'movie');
  assert.ok(knowledge.entries[0].tokens.includes('matrix'));
  assert.equal(knowledge.stats.confirmations, 1);
  assert.equal(countLookup(knowledge).stats.lookups, 1);
});

test('learn sparar en rättelse som ny titel och underkänner gissningen', () => {
  const knowledge = learn(emptyKnowledge(), {
    clues,
    title: 'Inception',
    correct: false,
    correctedTitle: 'The Matrix'
  });
  assert.equal(knowledge.stats.corrections, 1);
  const rejected = knowledge.entries.find((entry) => entry.key === 'inception');
  const corrected = knowledge.entries.find((entry) => entry.key === 'the matrix');
  assert.equal(rejected.rejections, 1);
  assert.equal(rejected.confirmations, 0);
  assert.equal(corrected.confirmations, 1);
});

test('applyLearning väger upp bekräftade och ned underkända titlar', () => {
  const candidates = [
    { key: 'inception', title: 'Inception', score: 10, comments: 0 },
    { key: 'the matrix', title: 'The Matrix', score: 4, comments: 1, kind: 'movie' }
  ];
  const knowledge = {
    version: 1,
    entries: [
      { key: 'the matrix', title: 'The Matrix', kind: 'tv', confirmations: 3, rejections: 0, tokens: ['matrix', 'rabbit'], updatedAt: 1 },
      { key: 'inception', title: 'Inception', kind: 'movie', confirmations: 0, rejections: 2, tokens: [], updatedAt: 1 }
    ],
    stats: { lookups: 0, confirmations: 3, corrections: 0 }
  };
  const ranked = applyLearning(candidates, knowledge, clues);
  assert.equal(ranked[0].title, 'The Matrix');
  assert.equal(ranked[0].learned, true);
  assert.equal(ranked[0].kind, 'tv');
  assert.ok(ranked[0].score > 4);
  const inception = ranked.find((item) => item.key === 'inception');
  assert.ok(inception.score < 10);
  assert.deepEqual(applyLearning(candidates, emptyKnowledge(), clues).map((item) => item.title),
    applyLearning(candidates, emptyKnowledge(), clues).map((item) => item.title));
});

test('mergeKnowledge slår ihop två baser', () => {
  const a = learn(emptyKnowledge(), { clues, title: 'The Matrix', correct: true });
  const b = learn(emptyKnowledge(), { clues, title: 'The Matrix', correct: true });
  b.entries.push({ key: 'severance', title: 'Severance', kind: 'tv', confirmations: 2, rejections: 0, tokens: ['office'], updatedAt: 2 });
  const merged = mergeKnowledge(a, b);
  assert.equal(merged.entries.length, 2);
  const matrix = merged.entries.find((entry) => entry.key === 'the matrix');
  assert.equal(matrix.confirmations, 2);
  assert.equal(merged.stats.confirmations, 2);
});

test('export/import roundtrip och felhantering', () => {
  const knowledge = learn(emptyKnowledge(), { clues, title: 'The Matrix', correct: true });
  const json = exportKnowledge(knowledge);
  const parsed = JSON.parse(json);
  assert.equal(parsed.app, 'Scenkoll');
  assert.equal(parsed.type, 'knowledge');
  const result = importKnowledge(json);
  assert.equal(result.ok, true);
  assert.equal(result.knowledge.entries[0].title, 'The Matrix');
  assert.equal(importKnowledge('inte json').ok, false);
  assert.equal(importKnowledge('{}').ok, false);
});

test('learningStats och storage fungerar utan chrome (Node)', async () => {
  const knowledge = learn(emptyKnowledge(), { clues, title: 'The Matrix', correct: true });
  const stats = learningStats(knowledge);
  assert.equal(stats.titles, 1);
  assert.equal(stats.confirmedTitles, 1);
  assert.equal(stats.confirmations, 1);
  assert.equal(stats.topTitle, 'The Matrix');
  assert.deepEqual(await getKnowledge(), emptyKnowledge());
  assert.equal((await saveKnowledge(knowledge)).entries.length, 1);
  assert.deepEqual(await clearKnowledge(), emptyKnowledge());
});

test('skrivfel rapporteras och kön återhämtar sig för nästa uppdatering', async () => {
  const { updateKnowledge } = await import('../src/lib/learning.js');
  let value = emptyKnowledge();
  let fail = true;
  globalThis.chrome = {storage: {local: {
    get: async () => ({knowledge: value}),
    set: async (obj) => { if (fail) { fail = false; throw Error('storage unavailable'); } value = obj.knowledge; }
  }}};
  try {
    await assert.rejects(updateKnowledge(current => countLookup(current)), /storage unavailable/);
    const result = await updateKnowledge(current => countLookup(current));
    assert.equal(result.stats.lookups, 1);
  } finally { delete globalThis.chrome; }
});
