/**
 * Delade stöd-länkar för alla tillägg i Brave-plugin.
 *
 * KOPIERA INTE FÖR HAND: filen synkas till varje tilläggs src/lib/support.js
 * med `npm run support:sync`. Ändra länkarna här (och i STOD.md) om de ändras.
 */

export const SUPPORT_LINKS = Object.freeze({
  paypal: 'https://paypal.me/Rickard3dPrint',
  kofi: 'https://ko-fi.com/tokke2',
  support: 'https://github.com/Tokke2/Brave-plugin/blob/main/STOD.md',
  repository: 'https://github.com/Tokke2/Brave-plugin',
  issues: 'https://github.com/Tokke2/Brave-plugin/issues'
});

/**
 * Öppnar en stöd-länk i en ny flik.
 * @param {keyof typeof SUPPORT_LINKS | `https://${string}`} key
 */
export function openSupportLink(key) {
  const value = SUPPORT_LINKS[key] ||
    (typeof key === 'string' && /^https:\/\//i.test(key) ? key : '');
  if (!value) return false;
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url: value });
  } else if (typeof window !== 'undefined') {
    window.open(value, '_blank', 'noopener');
  }
  return true;
}

/** Kopplar de tre knapparna i ett Stöd-kort. */
export function bindSupportButtons(doc = document) {
  const ids = {
    paypal: 'support-paypal',
    kofi: 'support-kofi',
    more: 'support-more'
  };
  for (const [key, id] of Object.entries(ids)) {
    doc.getElementById(id)?.addEventListener('click', () => openSupportLink(key === 'more' ? 'support' : key));
  }
}
