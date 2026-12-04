/**
 * Länkar och mediedata för både **filmer** och **TV-serier**.
 * Håller ihop sök-URL:er och normalisering av titlar från TMDb/Wikipedia.
 * Ren modul utan chrome-beroenden.
 */

/** Samma jämförelsenyckel som i clues.js, men fristående så modulen är ren. */
export function matchKey(value) {
  return String(value ?? '')
    .replace(/\s*\((?:19|20)\d{2}\)\s*$/u, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Två titlar anses lika om nycklarna är lika eller den ena innehåller den andra. */
export function titlesMatch(a, b) {
  const left = matchKey(a);
  const right = matchKey(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  return shorter.length >= 5 && longer.startsWith(`${shorter} `);
}

function quote(value) {
  return encodeURIComponent(String(value || '').trim().slice(0, 220));
}

/**
 * Bygger länkarna som användaren kan öppna för att bekräfta en gissning.
 * Både film- och serie-källor finns med.
 * @param {string} query Huvudsökningen, t.ex. `"The Matrix" film eller serie`.
 * @param {string} [extra] En replik eller titel att söka separat.
 */
export function buildSearchLinks(query, extra = '') {
  const q = String(query || '').trim() || 'vilken film eller serie';
  const plain = q.replace(/["«»]/g, '');
  const extraQuery = String(extra || '').trim();
  const links = [
    {
      id: 'google',
      label: 'Google',
      url: `https://www.google.com/search?q=${quote(`${q} (film OR tv-serie)`)}`
    },
    {
      id: 'imdb',
      label: 'IMDb',
      url: `https://www.imdb.com/find/?q=${quote(plain)}&s=tt`
    },
    {
      id: 'tmdb',
      label: 'TMDb',
      url: `https://www.themoviedb.org/search?query=${quote(plain)}`
    },
    {
      id: 'tmdb-tv',
      label: 'TMDb: serier',
      url: `https://www.themoviedb.org/search/tv?query=${quote(plain)}`
    },
    {
      id: 'wikipedia',
      label: 'Wikipedia',
      url: `https://sv.wikipedia.org/w/index.php?search=${quote(plain)}`
    },
    {
      id: 'reddit',
      label: 'Reddit',
      url: `https://www.reddit.com/search/?q=${quote(q)}`
    },
    {
      id: 'youtube',
      label: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${quote(q)}`
    }
  ];
  if (extraQuery && matchKey(extraQuery) !== matchKey(q)) {
    links.splice(1, 0, {
      id: 'quote',
      label: 'Sök repliken',
      url: `https://www.google.com/search?q=${quote(`"${extraQuery}" (film OR tv-serie)`)}`
    });
  }
  return links;
}

/** Länk till en Wikipediasida. */
export function wikiPageUrl(title, lang = 'sv') {
  const language = lang === 'en' ? 'en' : 'sv';
  return `https://${language}.wikipedia.org/wiki/${encodeURIComponent(
    String(title || '').trim().replace(/\s+/g, '_')
  )}`;
}

/** Länk till en film eller serie på themoviedb.org. */
export function tmdbPageUrl(id, kind = 'movie') {
  const section = kind === 'tv' ? 'tv' : 'movie';
  return `https://www.themoviedb.org/${section}/${encodeURIComponent(String(id))}`;
}

/** Affisch-URL från TMDb:s poster_path. */
export function posterUrl(path) {
  if (!path || !/^[\w/.-]+$/.test(String(path))) return '';
  return `https://image.tmdb.org/t/p/w185${String(path).startsWith('/') ? '' : '/'}${path}`;
}

/** Gissar om en Wikipediasida beskriver en TV-serie. */
export function guessKindFromWikiTitle(title) {
  return /\b(?:tv.?serie|television series|tv series|web series|serien)\b/i.test(String(title || ''))
    ? 'tv'
    : 'movie';
}

/** Plockar ut det vi vill visa i panelen ur ett TMDb-sökresultat. */
export function mediaFromTmdb(result, kind = 'movie') {
  if (!result || typeof result !== 'object') return null;
  const title = String(result.title || result.name || result.original_title || result.original_name || '').trim();
  if (!title) return null;
  const date = String(result.release_date || result.first_air_date || '').slice(0, 4);
  return {
    title,
    kind,
    year: /^(19|20)\d{2}$/.test(date) ? date : '',
    overview: String(result.overview || '').trim().slice(0, 280),
    poster: posterUrl(result.poster_path),
    url: tmdbPageUrl(result.id, kind),
    rating: typeof result.vote_average === 'number' ? result.vote_average : null,
    source: 'TMDb'
  };
}

/** Bakåtkompatibelt alias för filmer. */
export function movieFromTmdb(result) {
  return mediaFromTmdb(result, 'movie');
}

/** Hitta bästa träffen i en TMDb-svarlista (film eller serie) för en kandidat. */
export function bestTmdbMatch(results, candidateTitle, kind = 'movie') {
  if (!Array.isArray(results)) return null;
  const wanted = matchKey(candidateTitle);
  if (!wanted) return null;
  for (const result of results.slice(0, 8)) {
    // Exakt träff krävs – "The Matrix Reloaded" får inte bekräfta "The Matrix".
    if (
      matchKey(result?.title) === wanted ||
      matchKey(result?.name) === wanted ||
      matchKey(result?.original_title) === wanted ||
      matchKey(result?.original_name) === wanted
    ) {
      return mediaFromTmdb(result, kind);
    }
  }
  return null;
}

/** Sätter ihop verifierad mediedata med rangordnade gissningar. */
export function attachMovie(candidates, movies) {
  return candidates.map((candidate) => {
    const movie = movies.get(candidate.key);
    if (!movie) return candidate;
    return {
      ...candidate,
      score: Math.round((candidate.score + (movie.source === 'TMDb' ? 3 : 1.5)) * 10) / 10,
      confidence: 'high',
      kind: movie.kind || candidate.kind || 'movie',
      movie
    };
  });
}

/** Sorterar om efter att verifieringen och inlärningen gett bonuspoäng. */
export function sortCandidates(candidates) {
  return [...candidates].sort((a, b) =>
    (b.score - a.score) ||
    Number(Boolean(b.movie)) - Number(Boolean(a.movie)) ||
    Number(Boolean(b.learned)) - Number(Boolean(a.learned)) ||
    (b.comments - a.comments) ||
    (a.title.length - b.title.length)
  );
}
