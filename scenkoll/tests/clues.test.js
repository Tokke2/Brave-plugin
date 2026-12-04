import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanText,
  normalizeTitle,
  titleKey,
  splitHashtag,
  extractHashtags,
  looksLikeTitle,
  extractFromText,
  rankCandidates,
  pickQuote,
  buildSearchQuery,
  summarizeClues
} from '../src/lib/clues.js';

test('cleanText tar bort länkar och emoji', () => {
  assert.equal(cleanText('Hej  🎬  från https://example.com/a?b=1  nu'), 'Hej från nu');
  assert.equal(cleanText(null), '');
});

test('normalizeTitle städar årtal, hashtaggar och skiljetecken', () => {
  assert.equal(normalizeTitle('  «The Matrix (1999)»  '), 'The Matrix');
  assert.equal(normalizeTitle('Interstellar 2014'), 'Interstellar');
  assert.equal(normalizeTitle('#TheDarkKnight #fyp'), '');
  assert.equal(normalizeTitle('Fight Club, part 2'), 'Fight Club');
  assert.equal(normalizeTitle('CON: NUL?'), 'CON: NUL');
});

test('splitHashtag delar kamel- och understreck', () => {
  assert.equal(splitHashtag('#TheDarkKnight'), 'The Dark Knight');
  assert.equal(splitHashtag('#fight_club'), 'fight club');
  assert.equal(splitHashtag('#interstellar'), 'Interstellar');
  assert.equal(extractHashtags('#fyp #TheMatrix #fyp').length, 2);
});

test('titleKey är oberoende av skiljetecken och diakritiska tecken', () => {
  assert.equal(titleKey('Amélie'), 'amelie');
  assert.equal(titleKey('Spider-Man: Into the Spider-Verse'), 'spider man into the spider verse');
  assert.equal(titleKey('The Matrix (1999)'), 'the matrix');
});

test('looksLikeTitle skiljer titlar från brus', () => {
  assert.equal(looksLikeTitle('The Matrix'), true);
  assert.equal(looksLikeTitle('Interstellar'), true);
  assert.equal(looksLikeTitle('Fight Club'), true);
  assert.equal(looksLikeTitle('#fyp'), false);
  assert.equal(looksLikeTitle('Vilken film är detta'), false);
  assert.equal(looksLikeTitle('Does anyone know'), false);
  assert.equal(looksLikeTitle('Follow for more'), false);
  assert.equal(looksLikeTitle('Credits to the owner'), false);
});

test('extractFromText hittar uttryckliga titlar och hashtaggar', () => {
  const found = extractFromText('This scene is from The Matrix (1999) #TheMatrix #fyp');
  assert.ok(found.some((item) => item.title === 'The Matrix' && item.weight >= 3));
  assert.ok(found.some((item) => item.title === 'The Matrix' && item.weight === 2));
});

test('extractFromText förstör inte ord som börjar på "In"', () => {
  const found = extractFromText('Interstellar (2014)');
  assert.ok(found.some((item) => item.title === 'Interstellar'));
  assert.ok(!found.some((item) => item.title === 'terstellar'));
});

test('repliker i undertexter misstas inte för titlar', () => {
  const found = extractFromText('Wake up, Neo. Follow the white rabbit.', {
    allowLineGuesses: false
  });
  assert.ok(!found.some((item) => item.title === 'Wake up'));
  assert.ok(!found.some((item) => item.title === 'Follow the white rabbit'));
});

test('rankCandidates sätter en titel som nämns i flera kommentarer först', () => {
  const clues = {
    title: 'vilken film är detta? #shorts',
    description: 'This scene is from The Matrix (1999) #TheMatrix #fyp',
    channel: 'Movie Scenes',
    hashtags: ['#TheMatrix', '#fyp', '#shorts'],
    comments: [
      'The Matrix (1999)',
      'It is from The Matrix!',
      'The Matrix obviously',
      'idk maybe Inception',
      'Does anyone know?',
      'Follow for more clips'
    ],
    captions: 'Wake up, Neo... Follow the white rabbit.',
    transcript: 'Wake up, Neo. Follow the white rabbit. The Matrix has you.'
  };
  const ranked = rankCandidates(clues);
  assert.equal(ranked[0].title, 'The Matrix');
  assert.equal(ranked[0].confidence, 'high');
  assert.equal(ranked[0].comments, 3);
  assert.ok(ranked[0].score > 10);
  assert.ok(!ranked.some((item) => item.title === 'Matrix'));
  assert.ok(!ranked.some((item) => item.title === 'The Matrix obviously'));
});

test('rankCandidates klarar enbart hashtaggar och enbart kommentarer', () => {
  const fromTags = rankCandidates({ hashtags: ['#TheDarkKnight', '#fyp'] });
  assert.equal(fromTags[0].title, 'The Dark Knight');

  const fromComments = rankCandidates({
    comments: ['Interstellar (2014)', 'Interstellar', 'This is Interstellar right?', 'no idea']
  });
  assert.equal(fromComments[0].title, 'Interstellar');
  assert.equal(fromComments.length, 1);
});

test('rankCandidates är tom när det inte finns några ledtrådar', () => {
  assert.deepEqual(rankCandidates({}), []);
  assert.deepEqual(rankCandidates({ title: 'följ för mer #fyp #viral', comments: ['idk'] }), []);
});

test('pickQuote väljer en replik och buildSearchQuery använder bästa gissningen', () => {
  const clues = {
    transcript: 'Wake up, Neo. Follow the white rabbit. The Matrix has you.',
    captions: 'Wake up, Neo',
    description: 'cool scene #fyp',
    comments: ['The Matrix']
  };
  assert.equal(pickQuote(clues), 'Follow the white rabbit');
  assert.equal(buildSearchQuery(clues, { title: 'The Matrix' }), '"The Matrix" film eller serie');
  assert.match(buildSearchQuery({ transcript: 'I am your father' }, null), /"I am your father" film eller serie/);
  assert.equal(
    pickQuote({ comments: ['Does anyone know the name of this movie?'], transcript: 'I am your father' }),
    'I am your father'
  );
  assert.ok(buildSearchQuery({}));
});

test('summarizeClues räknar ledtrådarna', () => {
  const summary = summarizeClues({
    comments: ['a', 'b'],
    hashtags: ['#fyp'],
    transcript: 'hello',
    captions: '',
    title: 'Ett klipp',
    description: '',
    frame: 'data:image/jpeg;base64,AAA'
  });
  assert.equal(summary.comments, 2);
  assert.equal(summary.hashtags, 1);
  assert.equal(summary.transcriptChars, 5);
  assert.equal(summary.hasFrame, true);
  assert.equal(summary.hasTranscript, true);
});
