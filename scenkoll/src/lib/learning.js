/**
 * Självlärande: Scenkoll blir bättre ju mer den används.
 *
 * Varje gång du bekräftar eller rättar en gissning sparas en liten, anonym
 * kunskapspost lokalt: titeln, om det är en film eller serie, samt några ord
 * ur klippets text (aldrig hela sidor, URL:er eller personuppgifter). Vid
 * nästa uppslag vägs de inlärda titlarna upp och tidigare felaktiga svar ned.
 *
 * Kunskapen kan exporteras som JSON och importeras av någon annan – på så
 * sätt kan en grupp dela en gemensam kunskapsbas utan server, konto eller
 * telemetri. Allt är rena funktioner utom storage-hjälparna längst ned.
 */

import { cleanText, titleKey } from './clues.js';
import { sortCandidates } from './movies.js';

export const KNOWLEDGE_KEY = 'knowledge';
export const MAX_ENTRIES = 400;
export const MAX_TOKENS = 18;

const STOP = new Set(
  `från eller den det att och som med för detta denna vilken vem vad när hur varför
   this that these those with from into what which who where when why how about
   movie film serie series show scene clip shorts short viral fyp foryou edit
   comments comment please help anyone know name title year just like more
   klipp finns här där också bara någon något efter före över under sedan`
    .split(/\s+/)
    .filter(Boolean)
);

export function emptyKnowledge() {
  return {
    version: 1,
    entries: [],
    stats: { lookups: 0, confirmations: 0, corrections: 0 }
  };
}

function clampCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(999, Math.max(0, Math.round(number))) : 0;
}

function cleanTokens(value) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .map((token) => String(token || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
        .filter((token) => token.length >= 3 && token.length <= 24)
    )
  ].slice(0, MAX_TOKENS);
}

/** Rensar importerad/lagrad kunskap och fyller på med standardvärden. */
export function normalizeKnowledge(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const entries = (Array.isArray(source.entries) ? source.entries : [])
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const key = titleKey(item.key || item.title);
      const title = cleanText(item.title).slice(0, 70);
      if (!key || !title) return null;
      return {
        key,
        title,
        kind: item.kind === 'tv' ? 'tv' : 'movie',
        confirmations: clampCount(item.confirmations),
        rejections: clampCount(item.rejections),
        tokens: cleanTokens(item.tokens),
        updatedAt: Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : Date.now()
      };
    })
    .filter(Boolean)
    .sort((a, b) =>
      (b.confirmations - b.rejections) - (a.confirmations - a.rejections) ||
      b.updatedAt - a.updatedAt
    )
    .slice(0, MAX_ENTRIES);

  const stats = source.stats && typeof source.stats === 'object' ? source.stats : {};
  return {
    version: 1,
    entries,
    stats: {
      lookups: clampCount(stats.lookups),
      confirmations: clampCount(stats.confirmations),
      corrections: clampCount(stats.corrections)
    }
  };
}

/** Några stabila ord ur klippets text – ingen fullständig sida eller URL. */
export function clueTokens(clues) {
  const data = clues && typeof clues === 'object' ? clues : {};
  const comments = Array.isArray(data.comments) ? data.comments.slice(0, 6) : [];
  const hashtags = Array.isArray(data.hashtags) ? data.hashtags.slice(0, 12) : [];
  const text = [
    data.title,
    data.description,
    data.manual,
    data.captions,
    data.transcript,
    data.channel,
    ...comments,
    ...hashtags
  ]
    .filter((part) => typeof part === 'string')
    .join(' ')
    .replace(/#([\p{L}\p{N}_]+)/gu, '$1')
    .slice(0, 4000);

  const words = cleanText(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4 && word.length <= 24 && !/^\d+$/.test(word) && !STOP.has(word));
  return [...new Set(words)].slice(0, MAX_TOKENS);
}

/** Hur många ledtrådsord som återkommer mellan två klipp. */
export function tokenOverlap(left, right) {
  const a = new Set(cleanTokens(left));
  const b = new Set(cleanTokens(right));
  let hits = 0;
  for (const token of a) if (b.has(token)) hits += 1;
  return hits;
}

function cloneKnowledge(knowledge) {
  return normalizeKnowledge(knowledge);
}

function findOrCreate(knowledge, key, title, kind) {
  let entry = knowledge.entries.find((item) => item.key === key);
  if (!entry) {
    entry = {
      key,
      title: cleanText(title).slice(0, 70),
      kind: kind === 'tv' ? 'tv' : 'movie',
      confirmations: 0,
      rejections: 0,
      tokens: [],
      updatedAt: Date.now()
    };
    knowledge.entries.push(entry);
  }
  return entry;
}

/**
 * Sparar ett svar från användaren.
 * @param {object} knowledge
 * @param {{clues: object, title: string, kind?: string, correct: boolean,
 *          correctedTitle?: string}} feedback
 */
export function learn(knowledge, feedback) {
  const next = cloneKnowledge(knowledge);
  const data = feedback && typeof feedback === 'object' ? feedback : {};
  const key = titleKey(data.title);
  if (!key) return next;
  const tokens = clueTokens(data.clues);
  const entry = findOrCreate(next, key, data.title, data.kind);

  if (data.correct) {
    entry.confirmations = clampCount(entry.confirmations + 1);
    if (data.kind) entry.kind = data.kind === 'tv' ? 'tv' : 'movie';
    next.stats.confirmations = clampCount(next.stats.confirmations + 1);
  } else {
    entry.rejections = clampCount(entry.rejections + 1);
    const correctedKey = titleKey(data.correctedTitle);
    if (correctedKey && correctedKey !== key) {
      const corrected = findOrCreate(next, correctedKey, data.correctedTitle, data.kind);
      corrected.confirmations = clampCount(corrected.confirmations + 1);
      corrected.tokens = [...new Set([...corrected.tokens, ...tokens])].slice(0, MAX_TOKENS);
      corrected.updatedAt = Date.now();
      next.stats.corrections = clampCount(next.stats.corrections + 1);
    }
  }
  entry.tokens = [...new Set([...entry.tokens, ...tokens])].slice(0, MAX_TOKENS);
  entry.updatedAt = Date.now();

  // Behåll de mest använda posterna om listan blir för lång.
  next.entries = next.entries
    .sort((a, b) =>
      (b.confirmations - b.rejections) - (a.confirmations - a.rejections) ||
      b.updatedAt - a.updatedAt
    )
    .slice(0, MAX_ENTRIES);
  return next;
}

/** Räknar ett uppslag (används för statistiken i inställningarna). */
export function countLookup(knowledge) {
  const next = cloneKnowledge(knowledge);
  next.stats.lookups = clampCount(next.stats.lookups + 1);
  return next;
}

/**
 * Väger in inlärd kunskap i gissningarna: bekräftade titlar upp,
 * tidigare underkända ned.
 */
export function applyLearning(candidates, knowledge, clues) {
  const list = Array.isArray(candidates) ? candidates : [];
  const clean = normalizeKnowledge(knowledge);
  if (!clean.entries.length) return sortCandidates(list);
  const tokens = clueTokens(clues);

  const adjusted = list.map((candidate) => {
    const entry = clean.entries.find((item) => item.key === candidate.key);
    if (!entry) return candidate;
    const hits = tokenOverlap(entry.tokens, tokens);
    const confirmed = entry.confirmations;
    const rejected = entry.rejections;
    let delta = 0;
    if (confirmed > 0) {
      delta += Math.min(4, 1.5 + confirmed * 0.8) + Math.min(2, hits * 0.7);
    }
    if (rejected > confirmed) {
      delta -= Math.min(4, (rejected - confirmed) * 2);
    }
    return {
      ...candidate,
      score: Math.round((candidate.score + delta) * 10) / 10,
      learned: confirmed > 0 && delta > 0,
      kind: entry.kind || candidate.kind || 'movie',
      learningHits: hits
    };
  });
  return sortCandidates(adjusted);
}

/** Slår ihop två kunskapsbaser (t.ex. vid import). */
export function mergeKnowledge(base, incoming) {
  const result = cloneKnowledge(base);
  const other = cloneKnowledge(incoming);
  for (const entry of other.entries) {
    const target = findOrCreate(result, entry.key, entry.title, entry.kind);
    target.confirmations = clampCount(target.confirmations + entry.confirmations);
    target.rejections = clampCount(target.rejections + entry.rejections);
    target.tokens = [...new Set([...target.tokens, ...entry.tokens])].slice(0, MAX_TOKENS);
    target.updatedAt = Math.max(target.updatedAt, entry.updatedAt);
    if (entry.confirmations > 0) target.kind = entry.kind;
  }
  result.stats.lookups = clampCount(result.stats.lookups + other.stats.lookups);
  result.stats.confirmations = clampCount(result.stats.confirmations + other.stats.confirmations);
  result.stats.corrections = clampCount(result.stats.corrections + other.stats.corrections);
  result.entries = result.entries
    .sort((a, b) =>
      (b.confirmations - b.rejections) - (a.confirmations - a.rejections) ||
      b.updatedAt - a.updatedAt
    )
    .slice(0, MAX_ENTRIES);
  return result;
}

/** Kunskap som delbar JSON-fil. */
export function exportKnowledge(knowledge) {
  return JSON.stringify(
    { app: 'Scenkoll', type: 'knowledge', version: 1, knowledge: normalizeKnowledge(knowledge) },
    null,
    2
  );
}

/** Läser en kunskapsfil. Returnerar alltid ett normaliserat objekt vid lyckat resultat. */
export function importKnowledge(text) {
  try {
    const parsed = JSON.parse(String(text));
    const raw = parsed?.knowledge ?? parsed;
    const knowledge = normalizeKnowledge(raw);
    if (!knowledge.entries.length && !knowledge.stats.confirmations) {
      return { ok: false, error: 'Tom kunskapsfil.' };
    }
    return { ok: true, knowledge };
  } catch {
    return { ok: false, error: 'Filen kunde inte läsas som kunskaps-JSON.' };
  }
}

export function learningStats(knowledge) {
  const clean = normalizeKnowledge(knowledge);
  return {
    titles: clean.entries.length,
    confirmedTitles: clean.entries.filter((entry) => entry.confirmations > 0).length,
    lookups: clean.stats.lookups,
    confirmations: clean.stats.confirmations,
    corrections: clean.stats.corrections,
    topTitle: clean.entries[0]?.title || ''
  };
}

/* ------------------------------------------------------------------ */
/* Storage (används bara i tillägget; rena funktionerna ovan testas i Node) */
/* ------------------------------------------------------------------ */

function local() {
  return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
}

export async function getKnowledge() {
  const store = local();
  if (!store) return emptyKnowledge();
  const stored = await store.get(KNOWLEDGE_KEY);
  return normalizeKnowledge(stored?.[KNOWLEDGE_KEY]);
}

export async function saveKnowledge(knowledge) {
  const clean = normalizeKnowledge(knowledge);
  const store = local();
  if (store) await store.set({ [KNOWLEDGE_KEY]: clean });
  return clean;
}

export async function clearKnowledge() {
  const store = local();
  if (store) await store.set({ [KNOWLEDGE_KEY]: emptyKnowledge() });
  return emptyKnowledge();
}

let writeQueue = Promise.resolve();

/** Seriekopplade skrivningar så att flera svar inte skriver över varandra. */
export function updateKnowledge(mutator) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const current = await getKnowledge();
    const draft = await mutator(cloneKnowledge(current));
    return saveKnowledge(draft || current);
  });
  // Ett misslyckat försök ska rapporteras, men inte blockera nästa skrivning.
  writeQueue = operation.catch(() => {});
  return operation;
}
