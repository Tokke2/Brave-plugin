import { emptyKnowledge } from './learning.js';
import { titleKey } from './clues.js';

export const COMMUNITY_URL = 'https://raw.githubusercontent.com/Tokke2/Brave-plugin/main/scenkoll/data/community.json';
export const COMMUNITY_CACHE_KEY = 'communityKnowledge';
const TTL = 24 * 60 * 60 * 1000;

// The remote file is a separate snapshot: it is never merged into local feedback.
export function parseCommunity(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.entries) || data.entries.length > 400) throw new Error('Invalid community data');
  const entries = data.entries.map(item => {
    if (!item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 70 || /[\r\n<>\[\]{}]|https?:|@/i.test(item.title) || !['movie', 'tv'].includes(item.kind)) throw new Error('Invalid community entry');
    const key = titleKey(item.title);
    if (!key) throw new Error('Invalid title');
    return { key, title: item.title, kind: item.kind, confirmations: 1, rejections: 0, tokens: [], updatedAt: 0 };
  });
  return { ...emptyKnowledge(), entries };
}

export async function getCommunityKnowledge({ store = chrome.storage.local, fetcher = fetch, now = Date.now() } = {}) {
  let cached;
  try { cached = (await store.get(COMMUNITY_CACHE_KEY))[COMMUNITY_CACHE_KEY]; } catch { cached = null; }
  if (cached && Number.isFinite(cached.at) && now >= cached.at && now - cached.at < TTL) {
    try { return parseCommunity(cached.data); } catch { /* fetch a fresh snapshot */ }
  }
  try {
    const response = await fetcher(COMMUNITY_URL, { signal: AbortSignal.timeout(7000), credentials: 'omit' });
    if (!response.ok) throw new Error('Community fetch failed');
    const text = await response.text();
    if (text.length > 200000) throw new Error('Community file too large');
    const data = JSON.parse(text);
    const result = parseCommunity(data);
    try { await store.set({ [COMMUNITY_CACHE_KEY]: { at: now, data } }); } catch { /* Använd den hämtade listan även när cachelagring misslyckas. */ }
    return result;
  } catch {
    try { return parseCommunity(cached?.data); } catch { return emptyKnowledge(); }
  }
}
