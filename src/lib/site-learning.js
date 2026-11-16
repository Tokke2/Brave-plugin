export const SITE_LAYOUTS_KEY = 'siteLayoutLearning';

const MAX_HOSTS = 120;
const MAX_RULES_PER_HOST = 5;
const MAX_SELECTOR_LENGTH = 140;

export function siteLearningKey(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return host && host.length <= 253 ? host : '';
  } catch {
    return '';
  }
}

export function isStableLayoutSelector(value) {
  if (typeof value !== 'string' || !value || value.length > MAX_SELECTOR_LENGTH) return false;
  if (/[^a-zA-Z0-9_#.\-\[\]="'\s]/.test(value)) return false;
  if (/^(?:html|body)$/i.test(value) || /(?:[a-f0-9]{8,}|\d{5,})/i.test(value)) return false;
  return /^(?:article|main|\[role="main"\]|#[a-zA-Z_][\w-]*|(?:article|main|section|div)\.[a-zA-Z_-][\w-]*(?:\.[a-zA-Z_-][\w-]*){0,2})$/.test(value);
}

function cleanRule(rule) {
  if (!rule || !isStableLayoutSelector(rule.selector)) return null;
  const observations = Math.min(10000, Math.max(0, Math.floor(Number(rule.observations) || 0)));
  const quality = Number(rule.quality);
  if (!observations || !Number.isFinite(quality)) return null;
  return {
    selector: rule.selector,
    observations,
    quality: Math.min(1, Math.max(0, quality)),
    updatedAt: Math.max(0, Number(rule.updatedAt) || 0)
  };
}

export function preferredLayoutSelector(profile) {
  const rules = Array.isArray(profile?.rules) ? profile.rules.map(cleanRule).filter(Boolean) : [];
  const preferred = rules
    .filter((rule) => rule.observations >= 2 && rule.quality >= 0.45)
    .sort((a, b) => (b.observations * b.quality) - (a.observations * a.quality))[0];
  return preferred?.selector || '';
}

export function recordLayoutObservation(profiles, host, observation, now = Date.now()) {
  if (!host || host.length > 253 || !observation || !isStableLayoutSelector(observation.selector)) return profiles || {};
  const quality = Number(observation.quality);
  const textLength = Number(observation.textLength);
  if (!Number.isFinite(quality) || quality < 0.42 || !Number.isFinite(textLength) || textLength < 350) return profiles || {};

  const cleanProfiles = profiles && typeof profiles === 'object' && !Array.isArray(profiles) ? { ...profiles } : {};
  const current = cleanProfiles[host] && typeof cleanProfiles[host] === 'object' ? cleanProfiles[host] : {};
  const existingRules = Array.isArray(current.rules) ? current.rules.map(cleanRule).filter(Boolean) : [];
  const existing = existingRules.find((rule) => rule.selector === observation.selector);
  const count = Math.min(10000, (existing?.observations || 0) + 1);
  const average = existing
    ? ((existing.quality * existing.observations) + Math.min(1, Math.max(0, quality))) / count
    : Math.min(1, Math.max(0, quality));
  const rules = existingRules.filter((rule) => rule.selector !== observation.selector);
  rules.push({ selector: observation.selector, observations: count, quality: average, updatedAt: now });
  rules.sort((a, b) => (b.observations * b.quality) - (a.observations * a.quality));

  cleanProfiles[host] = {
    version: 1,
    observations: Math.min(10000, (Number(current.observations) || 0) + 1),
    updatedAt: now,
    rules: rules.slice(0, MAX_RULES_PER_HOST)
  };

  const hosts = Object.entries(cleanProfiles)
    .filter(([key, profile]) => /^[a-z0-9.-]{1,253}$/i.test(key) && profile && typeof profile === 'object')
    .sort((a, b) => (Number(b[1].updatedAt) || 0) - (Number(a[1].updatedAt) || 0))
    .slice(0, MAX_HOSTS);
  return Object.fromEntries(hosts);
}
