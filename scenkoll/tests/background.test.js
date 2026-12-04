import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Smoke-test av hela uppslagsflödet: film + TV-serie, Wikipedia, TMDb och
 * inlärning. chrome och fetch mockas så att tjänsten kan köras i Node.
 */

const store = new Map();
const noop = () => {};

globalThis.chrome = {
  runtime: {
    onMessage: { addListener: noop },
    onInstalled: { addListener: noop }
  },
  contextMenus: {
    removeAll: (callback) => callback(),
    create: noop,
    onClicked: { addListener: noop }
  },
  tabs: { create: noop },
  storage: {
    local: {
      async get(key) {
        return store.has(key) ? { [key]: store.get(key) } : {};
      },
      async set(object) {
        for (const [key, value] of Object.entries(object)) store.set(key, value);
      }
    }
  }
};

globalThis.fetch = async (url) => {
  const target = String(url);
  let body = {};
  if (target.includes('/search/tv')) {
    body = {
      results: [
        {
          id: 94997,
          name: 'Severance',
          first_air_date: '2022-02-18',
          overview: 'Ett märkligt kontor.',
          poster_path: '/sev.jpg'
        }
      ]
    };
  } else if (target.includes('themoviedb.org')) {
    body = {
      results: [
        {
          id: 603,
          title: 'The Matrix',
          release_date: '1999-03-31',
          overview: 'En hacker får veta något märkligt.',
          poster_path: '/matrix.jpg',
          vote_average: 8.2
        }
      ]
    };
  } else if (target.includes('wikipedia.org')) {
    body = {
      query: {
        search: [{ title: 'The Matrix (film)', snippet: ' amerikansk <b>film</b> från 1999' }]
      }
    };
  }
  return { ok: true, status: 200, json: async () => body };
};

const { lookup } = await import('../src/background.js');

const clues = {
  url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
  title: 'vilken film är detta? #shorts',
  description: 'This scene is from The Matrix (1999) #TheMatrix #fyp',
  channel: 'Movie Scenes',
  hashtags: ['#TheMatrix', '#fyp'],
  comments: ['The Matrix (1999)', 'It is from The Matrix!', 'The Matrix obviously', 'no idea'],
  captions: 'Wake up, Neo',
  transcript: 'Follow the white rabbit. The Matrix has you.',
  frame: null
};

const baseSettings = {
  verify: false,
  tmdbKey: '',
  wikiLang: 'sv',
  language: 'auto',
  theme: 'auto',
  maxComments: 40,
  autoLookup: true,
  searchTv: true,
  learning: false,
  version: 1
};

test('lookup rangordnar gissningar och bygger söklänkar utan verifiering', async () => {
  store.clear();
  const result = await lookup(clues, baseSettings);
  assert.equal(result.ok, true);
  assert.equal(result.source.site, 'youtube');
  assert.equal(result.candidates[0].title, 'The Matrix');
  assert.equal(result.candidates[0].confidence, 'high');
  assert.equal(result.verifiedWith, 'none');
  assert.equal(result.note, 'note.noVerify');
  assert.ok(result.links.some((link) => link.id === 'google'));
  assert.ok(result.links.some((link) => link.id === 'tmdb-tv'));
  assert.ok(result.links.some((link) => link.id === 'quote'));
  assert.equal(result.summary.comments, 4);
  assert.equal(result.quote, 'Follow the white rabbit');
  assert.deepEqual(result.searched, { movie: true, tv: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(store.get('history')[0].title, 'The Matrix');
});

test('lookup bekräftar gissningen via Wikipedia när nyckel saknas', async () => {
  store.clear();
  const result = await lookup(clues, { ...baseSettings, verify: true });
  assert.equal(result.verifiedWith, 'Wikipedia');
  assert.equal(result.candidates[0].movie.source, 'Wikipedia');
  assert.equal(result.candidates[0].movie.kind, 'movie');
  assert.match(result.candidates[0].movie.url, /^https:\/\/sv\.wikipedia\.org\/wiki\//);
  assert.equal(result.note, 'note.tmdbMissing');
});

test('lookup använder TMDb film-databasen när en nyckel finns', async () => {
  store.clear();
  const result = await lookup(clues, { ...baseSettings, verify: true, tmdbKey: 'testnyckel' });
  assert.equal(result.verifiedWith, 'TMDb');
  assert.equal(result.candidates[0].movie.title, 'The Matrix');
  assert.equal(result.candidates[0].movie.kind, 'movie');
  assert.equal(result.candidates[0].movie.year, '1999');
  assert.equal(result.candidates[0].movie.poster, 'https://image.tmdb.org/t/p/w185/matrix.jpg');
  assert.equal(result.candidates[0].confidence, 'high');
});

test('lookup hittar en TV-serie i /search/tv', async () => {
  store.clear();
  const tvClues = {
    url: 'https://www.tiktok.com/@clips/video/7345678901234567890',
    title: 'vilken serie är detta?',
    description: 'ur serien Severance (2022) #Severance #fyp',
    hashtags: ['#Severance', '#fyp'],
    comments: ['Severance', 'Severance (2022)', 'It is Severance'],
    captions: '',
    transcript: ''
  };
  const result = await lookup(tvClues, { ...baseSettings, verify: true, tmdbKey: 'testnyckel' });
  assert.equal(result.verifiedWith, 'TMDb');
  const best = result.candidates[0];
  assert.equal(best.title, 'Severance');
  assert.equal(best.movie.kind, 'tv');
  assert.equal(best.movie.year, '2022');
  assert.match(best.movie.url, /themoviedb\.org\/tv\//);
  assert.equal(result.source.site, 'tiktok');
});

test('inlärd kunskap väger upp en bekräftad titel', async () => {
  store.clear();
  store.set('knowledge', {
    version: 1,
    entries: [
      {
        key: 'the matrix',
        title: 'The Matrix',
        kind: 'movie',
        confirmations: 3,
        rejections: 0,
        tokens: ['matrix', 'scene', 'rabbit'],
        updatedAt: Date.now()
      }
    ],
    stats: { lookups: 5, confirmations: 3, corrections: 0 }
  });
  const result = await lookup(clues, { ...baseSettings, learning: true });
  assert.equal(result.candidates[0].title, 'The Matrix');
  assert.equal(result.candidates[0].learned, true);
  assert.equal(result.learning.confirmations, 3);
  assert.equal(store.get('knowledge').stats.lookups, 6);
});

test('lookup klarar tomma ledtrådar och sparar historik', async () => {
  store.clear();
  const result = await lookup({}, baseSettings);
  assert.equal(result.ok, true);
  assert.deepEqual(result.candidates, []);
  assert.ok(result.query);
  assert.ok(result.links.length > 0);
  // Ingen gissning = ingen historikpost.
  assert.equal(store.get('history'), undefined);
});
