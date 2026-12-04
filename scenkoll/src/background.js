/**
 * Bakgrundstjänst (service worker) för Scenkoll.
 *
 * Tar emot råa ledtrådar, väger in inlärda svar, rangordnar troliga titlar,
 * bekräftar dem mot TMDb (filmer **och** TV-serier) eller Wikipedia och
 * bygger länkar för vidare sökning. Ingen videoinspelning och ingen
 * uppladdning av filmer sker någonstans.
 */

import { detectSource } from './lib/sources.js';
import {
  rankCandidates,
  pickQuote,
  buildSearchQuery,
  summarizeClues
} from './lib/clues.js';
import {
  buildSearchLinks,
  wikiPageUrl,
  bestTmdbMatch,
  titlesMatch,
  guessKindFromWikiTitle,
  attachMovie,
  sortCandidates
} from './lib/movies.js';
import {
  getKnowledge,
  updateKnowledge,
  countLookup,
  applyLearning,
  learn,
  learningStats
} from './lib/learning.js';
import { getSettings, mergeSettings, addHistory } from './lib/settings.js';
import { getCommunityKnowledge } from './lib/community.js';

const TIMEOUT_MS = 7000;

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function stripHtml(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .trim()
    .slice(0, 220);
}

/** Verifierar gissningarna mot TMDb – både /search/movie och /search/tv. */
async function verifyTmdb(candidates, key, searchTv) {
  const tasks = candidates.slice(0, 4).map(async (candidate) => {
    const kinds = searchTv ? ['movie', 'tv'] : ['movie'];
    const attempts = await Promise.allSettled(
      kinds.map(async (kind) => {
        const url = `https://api.themoviedb.org/3/search/${kind}?api_key=${encodeURIComponent(key)}` +
          `&query=${encodeURIComponent(candidate.title)}&language=sv-SE` +
          '&include_adult=false&page=1';
        const data = await fetchJson(url);
        return bestTmdbMatch(data?.results, candidate.title, kind);
      })
    );
    const matches = attempts
      .filter((result) => result.status === 'fulfilled' && result.value)
      .map((result) => result.value);
    // Filmer först vid lika träff, därefter flest röster.
    matches.sort((a, b) =>
      Number(a.kind === 'tv') - Number(b.kind === 'tv') ||
      (b.rating || 0) - (a.rating || 0)
    );
    return [candidate.key, matches[0] || null];
  });

  const settled = await Promise.allSettled(tasks);
  const found = new Map();
  let failed = false;
  for (const result of settled) {
    if (result.status === 'rejected') failed = true;
    else if (result.value[1]) found.set(result.value[0], result.value[1]);
  }
  return { found, failed: failed && found.size === 0 };
}

/** Nyckelfritt alternativ: leta upp både filmer och serier i Wikipedias sök-API. */
async function verifyWikipedia(candidates, lang) {
  const language = lang === 'en' ? 'en' : 'sv';
  const tasks = candidates.slice(0, 3).map(async (candidate) => {
    const url = `https://${language}.wikipedia.org/w/api.php?action=query&list=search` +
      `&srsearch=${encodeURIComponent(`${candidate.title} (film OR tv-serie OR serie)`)}` +
      '&srlimit=5&format=json&origin=*';
    const data = await fetchJson(url);
    const hits = data?.query?.search || [];
    const hit = hits.find((page) => titlesMatch(page.title, candidate.title));
    if (!hit) return [candidate.key, null];
    return [
      candidate.key,
      {
        title: hit.title,
        kind: guessKindFromWikiTitle(hit.title),
        year: '',
        overview: stripHtml(hit.snippet),
        poster: '',
        url: wikiPageUrl(hit.title, language),
        source: 'Wikipedia'
      }
    ];
  });
  const settled = await Promise.allSettled(tasks);
  const found = new Map();
  for (const result of settled) {
    if (result.status === 'fulfilled' && result.value[1]) {
      found.set(result.value[0], result.value[1]);
    }
  }
  return found;
}

/** Huvudflödet: inlärning → rangordna → verifiera → bygg länkar. */
export async function lookup(clues, settings, options = {}) {
  const config = mergeSettings(settings || (await getSettings()));
  const raw = clues && typeof clues === 'object' ? clues : {};
  let candidates = rankCandidates(raw, 6);

  let knowledge = null;
  if (config.learning) {
    knowledge = await getKnowledge();
    if (config.communityLearning) {
      candidates = applyLearning(candidates, await getCommunityKnowledge(), raw);
    }
    candidates = applyLearning(candidates, knowledge, raw);
    if (options.countLookup !== false) {
      await updateKnowledge((current) => countLookup(current));
    }
  }

  const quote = pickQuote(raw);
  const query = buildSearchQuery(raw, candidates[0]);
  const links = buildSearchLinks(query, quote);

  let verifiedWith = 'none';
  let note = '';
  let movies = new Map();

  if (config.verify && candidates.length) {
    if (config.tmdbKey) {
      const tmdb = await verifyTmdb(candidates, config.tmdbKey, config.searchTv);
      movies = tmdb.found;
      if (movies.size) {
        verifiedWith = 'TMDb';
      } else {
        if (tmdb.failed) note = 'note.tmdbFailed';
        const wiki = await verifyWikipedia(candidates, config.wikiLang);
        if (wiki.size) {
          movies = wiki;
          verifiedWith = 'Wikipedia';
        }
      }
    } else {
      const wiki = await verifyWikipedia(candidates, config.wikiLang);
      if (wiki.size) {
        movies = wiki;
        verifiedWith = 'Wikipedia';
      }
      note = 'note.tmdbMissing';
    }
  } else if (!config.verify) {
    note = 'note.noVerify';
  }

  const finalCandidates = sortCandidates(attachMovie(candidates, movies));
  const source = detectSource(raw.url);
  const payload = {
    ok: true,
    at: Date.now(),
    source,
    query,
    quote,
    links,
    candidates: finalCandidates,
    summary: summarizeClues(raw),
    verifiedWith,
    note,
    searched: { movie: true, tv: config.searchTv !== false },
    learning: config.learning ? learningStats(knowledge) : null
  };

  if (finalCandidates[0]) {
    addHistory({
      url: source.canonicalUrl || raw.url || '',
      title: finalCandidates[0].title,
      kind: finalCandidates[0].movie?.kind || finalCandidates[0].kind || '',
      clipTitle: String(raw.title || raw.pageTitle || '').slice(0, 120)
    }).catch((error) => console.warn('Kunde inte spara historik', error));
  }

  return payload;
}

/** Sparar tumme upp/ner och gör ett nytt uppslag med den färska kunskapen. */
async function handleFeedback(message) {
  if (!message?.title || !message?.clues) return { ok: false, error: 'Ogiltig återkoppling.' };
  const settings = await getSettings();
  // Respektera "Använd inlärning": spara inget alls när den är avstängd.
  if (!settings.learning) {
    const result = await lookup(message.clues, settings, { countLookup: false });
    return { ok: true, result, stats: null };
  }
  const knowledge = await updateKnowledge((current) => learn(current, message));
  const result = await lookup(message.clues, settings, { countLookup: false });
  return { ok: true, result, stats: learningStats(knowledge) };
}

/** Testar en TMDb-nyckel från inställningssidan. */
async function testTmdbKey(key) {
  if (!key) return { ok: false, reason: 'missing' };
  try {
    const url = `https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(key)}`;
    const data = await fetchJson(url);
    return { ok: Boolean(data?.images?.base_url) };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

/** Öppnar bara https-länkar som tillägget självt har byggt. */
function openLink(url) {
  const value = String(url || '');
  if (!/^https:\/\/[\w.-]+\//i.test(value)) return { ok: false };
  chrome.tabs.create({ url: value });
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return;
  switch (message.type) {
    case 'LOOKUP':
      lookup(message.clues)
        .then(sendResponse, (error) => sendResponse({ ok: false, error: String(error?.message || error) }));
      return true;
    case 'FEEDBACK':
      handleFeedback(message)
        .then(sendResponse, (error) => sendResponse({ ok: false, error: String(error?.message || error) }));
      return true;
    case 'TEST_TMDB':
      testTmdbKey(message.key)
        .then(sendResponse, (error) => sendResponse({ ok: false, reason: String(error?.message || error) }));
      return true;
    case 'GET_KNOWLEDGE':
      getKnowledge()
        .then((knowledge) => sendResponse({ ok: true, knowledge, stats: learningStats(knowledge) }))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true;
    case 'OPEN_LINK':
      sendResponse(openLink(message.url));
      return false;
    default:
      return false;
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'scenkoll-selection',
      title: 'Scenkoll: sök på markerad text',
      contexts: ['selection']
    });
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== 'scenkoll-selection') return;
  const text = String(info.selectionText || '').trim().slice(0, 200);
  if (!text) return;
  openLink(buildSearchLinks(`"${text}" film eller serie`)[0].url);
});
