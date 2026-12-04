/**
 * Innehållsskript – samlar bara in text som redan finns på sidan.
 *
 * Skriptet injiceras på begäran från popupen (activeTab) och är medvetet
 * fristående (klassiskt skript, inga importer). All analys görs i
 * bakgrundstjänsten med de rena modulerna i src/lib/.
 */

(() => {
  if (window.__whichMovieInjected) return;
  window.__whichMovieInjected = true;

  const CAPTION_SELECTOR = [
    '.ytp-caption-segment',
    '.caption-segment',
    '.player-captions-text',
    '[data-e2e="video-caption"]',
    '[class*="caption-segment"]'
  ].join(',');

  const captionLines = [];
  const seenCaptions = new Set();

  function tidy(value, max = 2500) {
    return String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  }

  function noteCaption(node) {
    const text = tidy(node.textContent || '', 200);
    if (!text || text.length < 2 || seenCaptions.has(text)) return;
    seenCaptions.add(text);
    captionLines.push(text);
    if (captionLines.length > 60) seenCaptions.delete(captionLines.shift());
  }

  function scanCaptions(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll(CAPTION_SELECTOR).forEach(noteCaption);
  }

  // Samla undertexter en kort stund efter ett aktivt uppslag, inte för alltid.
  let observer = null;
  let observerTimer = null;
  function observeCaptionsBriefly() {
    scanCaptions(document);
    if (!observer) {
      try {
        observer = new MutationObserver((mutations) => {
          if (document.hidden) return;
          for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
              if (node.nodeType === 1) {
                if (node.matches?.(CAPTION_SELECTOR)) noteCaption(node);
                scanCaptions(node);
              } else if (node.nodeType === 3 && node.parentNode?.matches?.(CAPTION_SELECTOR)) {
                noteCaption(node.parentNode);
              }
            }
          }
        });
        observer.observe(document.documentElement, { childList: true, subtree: true });
      } catch { observer = null; }
    }
    clearTimeout(observerTimer);
    observerTimer = setTimeout(() => { observer?.disconnect(); observer = null; }, 30000);
  }

  function firstText(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (!element) continue;
      const text = tidy(element.getAttribute('content') || element.textContent || '');
      if (text) return text;
    }
    return '';
  }

  function allText(selectors, limit = 3000) {
    const parts = [];
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach((element) => {
        const text = tidy(element.getAttribute('content') || element.textContent || '', 1200);
        if (text && !parts.includes(text)) parts.push(text);
      });
    }
    return parts.join(' \n ').slice(0, limit);
  }

  /** Hittar ett JSON-objekt som tilldelats en variabel i sidans egna skript. */
  function assignedJson(name) {
    for (const script of document.scripts) {
      const text = script.textContent || '';
      const nameIndex = text.indexOf(name);
      if (nameIndex === -1) continue;
      const start = text.indexOf('{', nameIndex);
      if (start === -1) continue;
      let depth = 0;
      let inString = false;
      let escaped = false;
      for (let i = start; i < text.length; i += 1) {
        const char = text[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === '\\') escaped = true;
          else if (char === '"') inString = false;
          continue;
        }
        if (char === '"') inString = true;
        else if (char === '{') depth += 1;
        else if (char === '}') {
          depth -= 1;
          if (depth === 0) {
            try {
              return JSON.parse(text.slice(start, i + 1));
            } catch {
              break;
            }
          }
        }
      }
    }
    return null;
  }

  function captionTracks() {
    const player = assignedJson('ytInitialPlayerResponse');
    const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (Array.isArray(tracks) && tracks.length) return tracks;
    for (const script of document.scripts) {
      const match = (script.textContent || '').match(/"captionTracks"\s*:\s*(\[[\s\S]*?\])/);
      if (!match) continue;
      try {
        return JSON.parse(match[1]);
      } catch {
        // Fortsätt till nästa skript.
      }
    }
    return [];
  }

  /** Hämtar hela undertextspåret för YouTube-klipp (om sidan exponerar det). */
  async function youtubeTranscript() {
    const tracks = captionTracks();
    if (!tracks.length) return '';
    const language = String(navigator.language || 'en').slice(0, 2).toLowerCase();
    const track =
      tracks.find((item) => item.languageCode === language) ||
      tracks.find((item) => String(item.languageCode || '').startsWith(language)) ||
      tracks.find((item) => item.kind !== 'asr') ||
      tracks[0];
    if (!track?.baseUrl) return '';
    const url = `${track.baseUrl}${track.baseUrl.includes('fmt=') ? '' : '&fmt=json3'}`;
    const response = await fetch(url, { credentials: 'include' });
    if (!response.ok) return '';
    const data = await response.json();
    if (!Array.isArray(data.events)) return '';
    return tidy(
      data.events
        .map((event) => (event.segs || []).map((segment) => segment.utf8 || '').join(''))
        .join(' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"'),
      8000
    );
  }

  function commentsFromInitialData(limit) {
    const data = assignedJson('ytInitialData');
    const found = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object' || found.length >= limit) return;
      if (node.commentRenderer) {
        const content = node.commentRenderer.contentText || {};
        const text = tidy(
          content.simpleText ||
            (Array.isArray(content.runs) ? content.runs.map((run) => run.text || '').join('') : ''),
          500
        );
        if (text) found.push(text);
      }
      for (const key of Object.keys(node)) {
        const value = node[key];
        if (value && typeof value === 'object') walk(value);
      }
    };
    walk(data);
    return found;
  }

  function comments(limit) {
    const texts = [];
    const selectors = [
      'ytd-comment-thread-renderer #content-text',
      'ytd-comment-renderer #content-text',
      '#content-text',
      'yt-formatted-string.comment-text',
      '[data-e2e="comment-item"] p',
      '[data-e2e="comment-text"]',
      '[class*="comment"] [class*="text"]',
      'div[data-testid="post-comment"] span'
    ];
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach((element) => {
        const text = tidy(element.textContent || '', 500);
        if (text && text.length > 2 && !texts.includes(text)) texts.push(text);
      });
      if (texts.length >= limit) break;
    }
    for (const text of commentsFromInitialData(limit)) {
      if (text && !texts.includes(text)) texts.push(text);
      if (texts.length >= limit) break;
    }
    return texts.slice(0, limit);
  }

  /** Fångar en bildruta ur videon för omvänd bildsökning. */
  function captureFrame() {
    const videos = Array.from(document.querySelectorAll('video'));
    const video = videos.find((item) => item.readyState >= 2 && item.videoWidth > 0) || videos[0];
    if (!video || !video.videoWidth || !video.videoHeight) return null;
    const canvas = document.createElement('canvas');
    // Behåll proportionerna, undvik uppskalning och begränsa minnet även för stående video.
    const factor = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight),
      Math.sqrt(1280 * 720 / (video.videoWidth * video.videoHeight)));
    canvas.width = Math.max(1, Math.round(video.videoWidth * factor));
    canvas.height = Math.max(1, Math.round(video.videoHeight * factor));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      // PNG: Chrome tillåter bara image/png i ClipboardItem (Google Lens-steget).
      return canvas.toDataURL('image/png');
    } catch {
      // Cross-origin-video gör canvas "tainted" – då får klara sig utan bild.
      return null;
    }
  }

  async function collect(options = {}) {
    observeCaptionsBriefly();
    const limit = Math.max(5, Math.min(100, Number(options.maxComments) || 40));
    const pageTitle = tidy(document.title, 300)
      .replace(/\s*[-|•]\s*(YouTube|TikTok|Instagram)\s*$/i, '');
    const metaTitle = firstText([
      'meta[property="og:title"]',
      'meta[name="title"]',
      'meta[itemprop="name"]'
    ]);
    const domTitle = firstText([
      'ytd-reel-player-header-renderer h2',
      'ytd-watch-metadata #title',
      '#title yt-formatted-string',
      '[data-e2e="browse-video-desc"] h1',
      'h1.ytd-video-primary-info-renderer',
      'main h1'
    ]);
    const description = allText([
      'meta[property="og:description"]',
      'meta[name="description"]',
      '#description-inline-expander',
      'ytd-video-description',
      '#description',
      '[data-e2e="browse-video-desc"]',
      '[data-e2e="video-desc"]',
      'div[data-testid="post-caption"]',
      '[class*="Caption"]'
    ]);
    const channel = firstText([
      'meta[itemprop="author"]',
      '[itemprop="author"] [itemprop="name"]',
      'ytd-channel-name #text',
      '[data-e2e="browse-username"]',
      'header a[href^="/@"]'
    ]);
    const commentTexts = comments(limit);
    const combined = [pageTitle, metaTitle, domTitle, description, ...commentTexts].join(' ');
    const hashtags = [...new Set(combined.match(/#[\p{L}\p{N}_]{2,40}/gu) || [])].slice(0, 40);
    let transcript = '';
    try {
      transcript = await youtubeTranscript();
    } catch {
      transcript = '';
    }

    return {
      url: location.href,
      pageTitle,
      title: domTitle || metaTitle || pageTitle,
      description,
      channel,
      hashtags,
      comments: commentTexts,
      transcript,
      captions: tidy(captionLines.slice(-40).join(' '), 4000),
      frame: options.includeFrame === false ? null : captureFrame(),
      collectedAt: Date.now()
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'PING') {
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === 'COLLECT_CLUES') {
      collect(message)
        .then((clues) => sendResponse({ ok: true, clues }))
        .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
      return true;
    }
    if (message?.type === 'CAPTURE_FRAME') {
      sendResponse({ ok: true, frame: captureFrame() });
      return false;
    }
    return false;
  });
})();
