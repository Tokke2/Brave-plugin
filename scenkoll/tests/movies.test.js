import test from 'node:test';
import assert from 'node:assert/strict';

import {
  matchKey,
  titlesMatch,
  buildSearchLinks,
  wikiPageUrl,
  tmdbPageUrl,
  posterUrl,
  movieFromTmdb,
  mediaFromTmdb,
  guessKindFromWikiTitle,
  bestTmdbMatch,
  attachMovie,
  sortCandidates
} from '../src/lib/movies.js';

test('matchKey och titlesMatch hanterar årtal och diakritiska tecken', () => {
  assert.equal(matchKey('The Matrix (1999)'), 'the matrix');
  assert.equal(matchKey('Amélie'), 'amelie');
  assert.equal(titlesMatch('The Matrix', 'the matrix (1999)'), true);
  assert.equal(titlesMatch('Amélie', 'Amelie'), true);
  assert.equal(titlesMatch('The Matrix', 'Matrix Reloaded'), false);
  assert.equal(titlesMatch('', 'The Matrix'), false);
});

test('buildSearchLinks bygger giltiga och kodade länkar', () => {
  const links = buildSearchLinks('"The Matrix" film', 'I know kung fu');
  const google = links.find((link) => link.id === 'google');
  assert.ok(google.url.startsWith('https://www.google.com/search?q='));
  assert.ok(!google.url.includes(' '));
  assert.ok(links.some((link) => link.id === 'imdb'));
  assert.ok(links.some((link) => link.id === 'tmdb'));
  assert.ok(links.some((link) => link.id === 'wikipedia'));
  assert.ok(links.some((link) => link.id === 'quote'));
  for (const link of links) assert.match(link.url, /^https:\/\//);
  assert.ok(!buildSearchLinks('"The Matrix" film').some((link) => link.id === 'quote'));
});

test('wikiPageUrl och tmdbPageUrl bygger rätt adresser', () => {
  assert.equal(wikiPageUrl('The Matrix', 'sv'), 'https://sv.wikipedia.org/wiki/The_Matrix');
  assert.equal(wikiPageUrl('Fight Club', 'en'), 'https://en.wikipedia.org/wiki/Fight_Club');
  assert.equal(tmdbPageUrl(603), 'https://www.themoviedb.org/movie/603');
});

test('posterUrl accepterar bara rimliga sökvägar', () => {
  assert.equal(posterUrl('/abc123.jpg'), 'https://image.tmdb.org/t/p/w185/abc123.jpg');
  assert.equal(posterUrl('abc123.jpg'), 'https://image.tmdb.org/t/p/w185/abc123.jpg');
  assert.equal(posterUrl('https://evil.example/a.jpg'), '');
  assert.equal(posterUrl(''), '');
});

test('movieFromTmdb mappar om TMDb-svaret', () => {
  const movie = movieFromTmdb({
    id: 603,
    title: 'The Matrix',
    release_date: '1999-03-31',
    overview: 'A hacker learns something strange.',
    poster_path: '/matrix.jpg',
    vote_average: 8.2
  });
  assert.equal(movie.title, 'The Matrix');
  assert.equal(movie.year, '1999');
  assert.equal(movie.url, 'https://www.themoviedb.org/movie/603');
  assert.equal(movie.poster, 'https://image.tmdb.org/t/p/w185/matrix.jpg');
  assert.equal(movie.source, 'TMDb');
  assert.equal(movieFromTmdb(null), null);
  assert.equal(movieFromTmdb({}), null);
});

test('bestTmdbMatch väljer rätt träff', () => {
  const results = [
    { id: 1, title: 'The Matrix Reloaded', release_date: '2003-05-15' },
    { id: 2, title: 'The Matrix', original_title: 'The Matrix', release_date: '1999-03-31' }
  ];
  assert.equal(bestTmdbMatch(results, 'The Matrix').title, 'The Matrix');
  assert.equal(bestTmdbMatch(results, 'Amélie'), null);
});

test('attachMovie och sortCandidates lyfter verifierade gissningar', () => {
  const candidates = [
    { key: 'other', title: 'Other', score: 8, comments: 0 },
    { key: 'the matrix', title: 'The Matrix', score: 5, comments: 3 }
  ];
  const movie = { title: 'The Matrix', year: '1999', source: 'TMDb' };
  const withMovie = attachMovie(candidates, new Map([['the matrix', movie]]));
  assert.equal(withMovie[1].movie, movie);
  assert.equal(withMovie[1].confidence, 'high');
  assert.equal(withMovie[1].score, 8);
  assert.equal(sortCandidates(withMovie)[0].title, 'The Matrix');
});

test('TV-serier får egen typ, länk och datum', () => {
  const show = {
    id: 94997,
    name: 'Severance',
    original_name: 'Severance',
    first_air_date: '2022-02-18',
    overview: 'A strange workplace.',
    poster_path: '/sev.jpg'
  };
  const movie = movieFromTmdb(show);
  assert.equal(movie.title, 'Severance');
  assert.equal(movie.kind, 'movie');

  const asTv = mediaFromTmdb(show, 'tv');
  assert.equal(asTv.kind, 'tv');
  assert.equal(asTv.year, '2022');
  assert.equal(asTv.url, 'https://www.themoviedb.org/tv/94997');
  assert.equal(tmdbPageUrl(94997, 'tv'), 'https://www.themoviedb.org/tv/94997');
});

test('bestTmdbMatch hittar en TV-träff med name/original_name', () => {
  const results = [
    { id: 1, name: 'Severance: Season 1' },
    { id: 2, name: 'Severance', first_air_date: '2022-02-18' }
  ];
  const found = bestTmdbMatch(results, 'Severance', 'tv');
  assert.equal(found.title, 'Severance');
  assert.equal(found.kind, 'tv');
  assert.equal(found.year, '2022');
  assert.equal(bestTmdbMatch(results, 'The Matrix', 'tv'), null);
});

test('guessKindFromWikiTitle känner igen TV-serier', () => {
  assert.equal(guessKindFromWikiTitle('Severance (TV-serie)'), 'tv');
  assert.equal(guessKindFromWikiTitle('Breaking Bad (television series)'), 'tv');
  assert.equal(guessKindFromWikiTitle('The Matrix (film)'), 'movie');
});

test('buildSearchLinks innehåller en separat TV-serie-länk', () => {
  const links = buildSearchLinks('"Severance" film eller serie');
  const tv = links.find((link) => link.id === 'tmdb-tv');
  assert.ok(tv.url.startsWith('https://www.themoviedb.org/search/tv?query='));
  assert.ok(links.find((link) => link.id === 'google').url.includes('tv-serie'));
});
