/**
 * Känner igen sidor med korta klipp och plockar ut videons id.
 * Ren modul utan chrome-beroenden – kan testas direkt med Node.
 */

export const SITE_LABELS = Object.freeze({
  youtube: 'YouTube Shorts',
  tiktok: 'TikTok',
  instagram: 'Instagram Reels'
});

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'youtu.be'
]);
const TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com'
]);
const INSTAGRAM_HOSTS = new Set(['instagram.com', 'm.instagram.com']);

function emptySource() {
  return {
    site: null,
    label: '',
    videoId: '',
    isShort: false,
    url: '',
    canonicalUrl: ''
  };
}

/**
 * @param {string} rawUrl
 * @returns {{site: string|null, label: string, videoId: string,
 *            isShort: boolean, url: string, canonicalUrl: string}}
 */
export function detectSource(rawUrl) {
  const result = emptySource();
  let url;
  try {
    url = new URL(String(rawUrl || '').trim());
  } catch {
    return result;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return result;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const path = url.pathname.replace(/\/+$/, '');
  result.url = url.href;

  if (YOUTUBE_HOSTS.has(host)) {
    result.site = 'youtube';
    const match = path.match(/^\/(?:shorts|clip|embed|live)\/([\w-]{5,})/);
    const shortsId = path.match(/^\/shorts\/([\w-]{5,})/);
    const id =
      host === 'youtu.be'
        ? (path.split('/')[1] || '').replace(/[^\w-]/g, '')
        : (shortsId?.[1] || match?.[1] || url.searchParams.get('v') || '');
    result.videoId = id;
    result.isShort = Boolean(shortsId) || host === 'youtu.be';
    result.canonicalUrl = shortsId?.[1]
      ? `https://www.youtube.com/shorts/${id}`
      : url.searchParams.get('v')
        ? `https://www.youtube.com/watch?v=${id}`
        : `https://${url.hostname}${path}`;
    result.label = SITE_LABELS.youtube;
    return result;
  }

  if (TIKTOK_HOSTS.has(host)) {
    result.site = 'tiktok';
    const match = path.match(/\/(?:video|v)\/(\d{5,})/);
    result.videoId = match?.[1] || '';
    result.isShort = true;
    result.canonicalUrl = `https://${url.hostname}${path}`;
    result.label = SITE_LABELS.tiktok;
    return result;
  }

  if (INSTAGRAM_HOSTS.has(host)) {
    result.site = 'instagram';
    const match = path.match(/^\/(?:reel|reels|p|tv)\/([\w.-]{3,})/);
    result.videoId = match?.[1] || '';
    result.isShort = /^\/(?:reel|reels)\//.test(path);
    result.canonicalUrl = `https://${url.hostname}${path}/`;
    result.label = SITE_LABELS.instagram;
    return result;
  }

  return result;
}

/** Sant om adressen tillhör en sajt tillägget kan läsa. */
export function isSupportedUrl(rawUrl) {
  return detectSource(rawUrl).site !== null;
}
