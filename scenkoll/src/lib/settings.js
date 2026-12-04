/**
 * Inställningar och senaste uppslag för "Scenkoll".
 * Allt sparas lokalt i chrome.storage.local. De rena funktionerna går att
 * köra i Node (chrome används bara när en storage-funktion anropas).
 */

export const SETTINGS_KEY = 'settings';
export const HISTORY_KEY = 'history';
const HISTORY_LIMIT = 10;

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  language: 'auto', // 'auto' | 'sv' | 'en'
  theme: 'auto', // 'auto' | 'light' | 'dark'
  tmdbKey: '', // valfri egen API-nyckel (v3 auth)
  wikiLang: 'sv', // 'sv' | 'en'
  maxComments: 40,
  autoLookup: true,
  verify: true,
  searchTv: true, // sök även i TMDb:s TV-databas
  communityLearning: false, // frivillig hämtning från GitHub
  learning: true // använd inlärd kunskap och spara återkoppling
});

export const LANGUAGES = ['auto', 'sv', 'en'];
export const THEMES = ['auto', 'light', 'dark'];

export function normalizeTheme(value) {
  return THEMES.includes(value) ? value : DEFAULT_SETTINGS.theme;
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

/** Rensar importerade/lagrade värden och fyller på med standardvärden. */
export function mergeSettings(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    version: DEFAULT_SETTINGS.version,
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_SETTINGS.language,
    theme: normalizeTheme(source.theme),
    tmdbKey: typeof source.tmdbKey === 'string' ? source.tmdbKey.trim().slice(0, 120) : '',
    wikiLang: source.wikiLang === 'en' ? 'en' : 'sv',
    maxComments: clamp(source.maxComments, 5, 100, DEFAULT_SETTINGS.maxComments),
    autoLookup: source.autoLookup !== false,
    verify: source.verify !== false,
    searchTv: source.searchTv !== false,
    communityLearning: source.communityLearning === true,
    learning: source.learning !== false
  };
}

function local() {
  // I Node (tester) finns inget chrome – rena funktioner fungerar ändå.
  return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
}

export async function getSettings() {
  const store = local();
  if (!store) return mergeSettings(null);
  const stored = await store.get(SETTINGS_KEY);
  const settings = mergeSettings(stored?.[SETTINGS_KEY]);
  if (!stored?.[SETTINGS_KEY]) await store.set({ [SETTINGS_KEY]: settings });
  return settings;
}

export async function saveSettings(settings) {
  const clean = mergeSettings(settings);
  const store = local();
  if (store) await store.set({ [SETTINGS_KEY]: clean });
  return clean;
}

export async function getHistory() {
  const store = local();
  if (!store) return [];
  const stored = await store.get(HISTORY_KEY);
  return Array.isArray(stored?.[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
}

export async function addHistory(entry) {
  const current = await getHistory();
  const next = [{ ...entry, at: Date.now() }, ...current].slice(0, HISTORY_LIMIT);
  const store = local();
  if (store) await store.set({ [HISTORY_KEY]: next });
  return next;
}

export async function clearHistory() {
  const store = local();
  if (store) await store.set({ [HISTORY_KEY]: [] });
  return [];
}
