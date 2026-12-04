/**
 * Panelen i verktygsfältet: läser klippet, visar gissningarna och ger
 * genvägar till vidare sökning. All dynamisk text sätts med textContent.
 */

import { resolveLang, t, applyI18n } from './lib/i18n.js';
import { detectSource } from './lib/sources.js';
import { buildSearchLinks } from './lib/movies.js';
import { getSettings, getHistory } from './lib/settings.js';
import { applyTheme, watchSystemTheme } from './lib/theme.js';

const els = {
  siteName: document.getElementById('site-name'),
  statusDot: document.getElementById('status-dot'),
  statusPill: document.getElementById('status-pill'),
  hint: document.getElementById('hint'),
  clipTitle: document.getElementById('clip-title'),
  openClip: document.getElementById('open-clip'),
  banner: document.getElementById('banner'),
  primary: document.getElementById('primary'),
  primaryLabel: document.getElementById('primary-label'),
  results: document.getElementById('results'),
  bestCard: document.getElementById('best-card'),
  othersWrap: document.getElementById('others-wrap'),
  others: document.getElementById('others'),
  empty: document.getElementById('empty'),
  links: document.getElementById('links'),
  summary: document.getElementById('summary'),
  learningLine: document.getElementById('learning-line'),
  manualText: document.getElementById('manual-text'),
  manualButton: document.getElementById('manual-button'),
  frameHint: document.getElementById('frame-hint'),
  frameThumb: document.getElementById('frame-thumb'),
  frameCopy: document.getElementById('frame-copy'),
  frameLens: document.getElementById('frame-lens'),
  history: document.getElementById('history'),
  openOptions: document.getElementById('open-options'),
  settingsLink: document.getElementById('settings-link')
};

const spinner = make('span', 'spinner');
spinner.hidden = true;
els.primary.prepend(spinner);

const state = {
  lang: 'sv',
  settings: null,
  tab: null,
  source: null,
  clues: null,
  result: null,
  frame: null,
  manualUrl: '',
  busy: false
};

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function showBanner(text, kind = 'info') {
  els.banner.textContent = text;
  els.banner.className = `banner ${kind}`;
  els.banner.hidden = false;
}

function hideBanner() {
  els.banner.hidden = true;
}

function openLink(url) {
  const value = String(url || '');
  if (!/^https:\/\//i.test(value)) return;
  chrome.runtime.sendMessage({ type: 'OPEN_LINK', url: value });
}

function addLinkButton(container, label, url) {
  const button = make('button', 'link-btn', label);
  button.type = 'button';
  button.addEventListener('click', () => openLink(url));
  container.append(button);
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isRestricted(url) {
  return /^(chrome|brave|edge|about|file|view-source|moz-extension|chrome-extension):/i.test(String(url || ''));
}

function renderStatus(mode) {
  const labels = {
    ready: t(state.lang, 'popup.status.ready'),
    unsupported: t(state.lang, 'popup.status.unsupported'),
    restricted: t(state.lang, 'popup.status.unsupported'),
    working: t(state.lang, 'popup.status.working'),
    done: t(state.lang, 'popup.status.done'),
    manual: t(state.lang, 'popup.status.manual')
  };
  const hints = {
    supported: t(state.lang, 'popup.hint.supported'),
    unsupported: t(state.lang, 'popup.hint.unsupported'),
    restricted: t(state.lang, 'popup.hint.restricted')
  };
  els.statusDot.className = 'status-dot';
  els.statusPill.className = 'pill';
  els.statusPill.textContent = labels[mode] || labels.ready;

  if (mode === 'working' || mode === 'done' || mode === 'manual') {
    els.statusDot.classList.add('ok');
    if (mode !== 'working') els.statusPill.classList.add('ok');
  }
  if (mode === 'unsupported' || mode === 'restricted') {
    els.statusDot.classList.add('warn');
  }

  if (mode === 'manual') {
    els.siteName.textContent = state.source?.label || t(state.lang, 'popup.status.manual');
    els.hint.textContent = hints.supported;
  } else if (mode === 'unsupported' || mode === 'restricted') {
    els.siteName.textContent = hostnameOf(state.tab?.url) || labels.unsupported;
    els.hint.textContent = mode === 'restricted' ? hints.restricted : hints.unsupported;
  } else {
    els.siteName.textContent = state.source?.label || hostnameOf(state.tab?.url) || labels.unsupported;
    els.hint.textContent = state.result
      ? t(state.lang, 'popup.summary', {
          comments: state.result.summary.comments,
          hashtags: state.result.summary.hashtags,
          captions: state.result.summary.hasTranscript
            ? t(state.lang, 'popup.yes')
            : t(state.lang, 'popup.no')
        })
      : hints.supported;
  }
}

function renderClip(clues) {
  const title = String(clues?.title || clues?.pageTitle || '').trim();
  els.clipTitle.textContent = title.slice(0, 120);
  els.clipTitle.hidden = !title;
  els.clipTitle.title = title.slice(0, 200);
}

function renderFrame(frame) {
  state.frame = frame || null;
  if (frame) {
    els.frameThumb.src = frame;
    els.frameThumb.hidden = false;
    els.frameHint.textContent = t(state.lang, 'popup.frameHint');
  } else {
    els.frameThumb.hidden = true;
    els.frameThumb.removeAttribute('src');
  }
}

function setBusy(busy) {
  state.busy = busy;
  spinner.hidden = !busy;
  els.primary.disabled = busy;
  els.manualButton.disabled = busy;
  els.primaryLabel.textContent = busy
    ? t(state.lang, 'popup.finding')
    : state.result ? t(state.lang, 'popup.again') : t(state.lang, 'popup.find');
}

function renderBest(candidate) {
  els.bestCard.replaceChildren();
  const head = make('div', 'movie-head');
  if (candidate.movie?.poster) {
    const poster = make('img', 'poster');
    poster.src = candidate.movie.poster;
    poster.alt = '';
    head.append(poster);
  } else {
    head.append(make('div', 'poster poster-placeholder', '🎬'));
  }

  const info = make('div', 'movie-info');
  info.append(make('span', 'eyebrow', t(state.lang, 'popup.best')));
  info.append(make('h2', 'movie-title', candidate.movie?.title || candidate.title));
  const meta = make('div', 'movie-meta');
  meta.append(make('span', 'pill accent', t(state.lang, `popup.confidence.${candidate.confidence}`)));
  const kind = candidate.movie?.kind || candidate.kind;
  meta.append(make('span', 'pill', t(state.lang, kind ? `popup.kind.${kind}` : 'popup.kind.unknown')));
  if (candidate.learned) {
    meta.append(make('span', 'pill learning-pill', t(state.lang, 'popup.learned')));
  }
  if (candidate.movie?.year) meta.append(make('span', 'muted', candidate.movie.year));
  if (candidate.movie) {
    meta.append(make('span', 'muted', t(state.lang, 'popup.verified', { source: candidate.movie.source })));
  }
  if (candidate.comments >= 2) {
    meta.append(make('span', 'muted', t(state.lang, 'popup.comments', { n: candidate.comments })));
  }
  info.append(meta);
  head.append(info);
  els.bestCard.append(head);

  if (candidate.movie?.overview) {
    els.bestCard.append(make('p', 'overview muted', candidate.movie.overview));
  }
  const actions = make('div', 'movie-actions');
  if (candidate.movie?.url) {
    addLinkButton(actions, candidate.movie.source === 'TMDb' ? 'TMDb' : 'Wikipedia', candidate.movie.url);
  }
  for (const link of buildSearchLinks(`"${candidate.title}" film eller serie`).slice(0, 5)) {
    addLinkButton(actions, link.label, link.url);
  }
  els.bestCard.append(actions);
  els.bestCard.append(buildFeedbackBox(candidate));
  els.bestCard.hidden = false;
}

/** Ritar "Stämmer svaret?" – den återkoppling som gör Scenkoll självlärande. */
function buildFeedbackBox(candidate) {
  if (state.settings?.learning === false) {
    const hidden = make('div', 'feedback-box', '');
    hidden.hidden = true;
    return hidden;
  }
  const box = make('div', 'feedback-box');
  box.append(make('span', 'feedback-ask', t(state.lang, 'popup.feedback.ask')));

  const form = make('div', 'feedback-form');
  form.hidden = true;
  const input = make('input', 'input');
  input.type = 'text';
  input.placeholder = t(state.lang, 'popup.feedback.placeholder');
  input.setAttribute('aria-label', t(state.lang, 'popup.feedback.placeholder'));
  const save = make('button', 'btn btn-secondary btn-sm', t(state.lang, 'popup.feedback.save'));
  save.type = 'button';
  form.append(input, save);

  const yes = make('button', 'link-btn', t(state.lang, 'popup.feedback.yes'));
  yes.type = 'button';
  const no = make('button', 'link-btn', t(state.lang, 'popup.feedback.no'));
  no.type = 'button';

  yes.addEventListener('click', () => void sendFeedback(candidate, true));
  no.addEventListener('click', () => {
    form.hidden = false;
    input.focus();
  });
  save.addEventListener('click', () => {
    const corrected = input.value.trim();
    if (!corrected) {
      input.focus();
      return;
    }
    void sendFeedback(candidate, false, corrected);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      save.click();
    }
  });

  box.append(yes, no, form);
  return box;
}

/** Skickar svaret till bakgrunden och ritar om med den nya kunskapen. */
async function sendFeedback(candidate, correct, correctedTitle = '') {
  if (state.busy || !state.clues) return;
  setBusy(true);
  const { frame, ...lightClues } = state.clues;
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'FEEDBACK',
      clues: lightClues,
      title: candidate.title,
      kind: candidate.movie?.kind || candidate.kind || '',
      correct,
      correctedTitle
    });
    if (!response?.ok || !response.result) throw new Error('feedback');
    renderResult(response.result);
    showBanner(t(state.lang, 'popup.feedback.thanks'), 'ok');
  } catch {
    showBanner(t(state.lang, 'popup.feedback.error'), 'error');
  } finally {
    setBusy(false);
  }
}

function renderResult(result) {
  state.result = result;
  els.results.hidden = false;
  els.links.replaceChildren();
  els.others.replaceChildren();

  const candidates = Array.isArray(result.candidates) ? result.candidates : [];
  if (candidates.length) {
    renderBest(candidates[0]);
    const rest = candidates.slice(1);
    els.othersWrap.hidden = rest.length === 0;
    for (const candidate of rest) {
      const row = make('div', 'guess-row');
      const left = make('div');
      left.append(make('span', 'guess-name', candidate.title));
      left.append(make('span', 'guess-note', t(state.lang, 'popup.mentions', { n: candidate.mentions })));
      row.append(left);
      const button = make('button', 'link-btn', 'Google');
      button.type = 'button';
      button.addEventListener('click', () =>
        openLink(buildSearchLinks(`"${candidate.title}" film eller serie`)[0].url)
      );
      row.append(button);
      els.others.append(row);
    }
    els.empty.hidden = true;
  } else {
    els.bestCard.hidden = true;
    els.othersWrap.hidden = true;
    els.empty.hidden = false;
  }

  for (const link of result.links || []) addLinkButton(els.links, link.label, link.url);
  els.summary.textContent = t(state.lang, 'popup.summary', {
    comments: result.summary?.comments ?? 0,
    hashtags: result.summary?.hashtags ?? 0,
    captions: result.summary?.hasTranscript
      ? t(state.lang, 'popup.yes')
      : t(state.lang, 'popup.no')
  });
  if (result.learning) {
    els.learningLine.textContent = t(state.lang, 'popup.learning', {
      n: result.learning.confirmations
    });
    els.learningLine.hidden = false;
  } else {
    els.learningLine.hidden = true;
  }

  if (result.note) showBanner(t(state.lang, result.note), 'info');
  else hideBanner();
  renderStatus('done');
  updateHistory();
}

async function updateHistory() {
  try {
    const history = await getHistory();
    if (history.length) {
      els.history.textContent = `${t(state.lang, 'popup.history')}: ${history[0].title}`;
    }
  } catch {
    // Historiken är inte kritisk.
  }
}

async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    const text = String(error?.message || error);
    if (!/Receiving end does not exist|Could not establish connection/i.test(text)) throw error;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['src/content.js'] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function runLookup(manualClues) {
  if (state.busy) return;
  setBusy(true);
  renderStatus('working');
  hideBanner();
  try {
    let clues = manualClues;
    if (!clues) {
      if (!state.tab?.id) throw new Error('errors.noTab');
      if (isRestricted(state.tab.url)) throw new Error('errors.restricted');
      const response = await sendToTab(state.tab.id, {
        type: 'COLLECT_CLUES',
        includeFrame: false, // PNG skapas först när användaren ber om en bildruta.
        maxComments: state.settings.maxComments
      });
      if (!response?.ok) throw new Error('errors.collect');
      clues = response.clues;
    }
    state.clues = clues;
    renderClip(clues);
    renderFrame(clues.frame);
    const result = await chrome.runtime.sendMessage({ type: 'LOOKUP', clues });
    if (!result?.ok) throw new Error('errors.lookup');
    renderResult(result);
  } catch (error) {
    const key = String(error?.message || error);
    showBanner(key.startsWith('errors.') ? t(state.lang, key) : t(state.lang, 'errors.lookup'), 'error');
    renderStatus(manualClues ? 'manual' : (state.source?.site ? 'ready' : 'unsupported'));
  } finally {
    setBusy(false);
  }
}

async function runManual() {
  const text = els.manualText.value.trim();
  if (!text) {
    els.manualText.focus();
    showBanner(t(state.lang, 'popup.manualPlaceholder'), 'info');
    return;
  }
  const urlMatch = text.match(/https?:\/\/[^\s]+/);
  state.source = detectSource(urlMatch?.[0] || '');
  state.manualUrl = state.source.canonicalUrl || state.source.url || '';
  els.openClip.hidden = !state.manualUrl;
  renderStatus('manual');
  await runLookup({
    url: state.source.url || '',
    pageTitle: '',
    title: '',
    description: '',
    channel: '',
    manual: text,
    hashtags: [],
    comments: [],
    captions: '',
    transcript: '',
    frame: null
  });
}

/** Gör en data-URL till en Blob utan fetch (CSP och clipboard kräver det). */
function dataUrlToBlob(dataUrl) {
  const [header, payload] = String(dataUrl).split(',', 2);
  if (!payload) throw new Error('Ogiltig bildruta');
  const mime = /:([\w/+.-]+);/.exec(header)?.[1] || 'image/png';
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function copyFrame() {
  let frame = state.frame;
  if (!frame && state.tab?.id && state.source?.site && !isRestricted(state.tab.url)) {
    try {
      const response = await sendToTab(state.tab.id, { type: 'CAPTURE_FRAME' });
      frame = response?.frame || null;
      renderFrame(frame);
    } catch {
      frame = null;
    }
  }
  if (!frame) {
    showBanner(t(state.lang, 'popup.frameNone'), 'info');
    return;
  }
  try {
    const blob = dataUrlToBlob(frame);
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob })
    ]);
    showBanner(t(state.lang, 'popup.frameCopied'), 'ok');
  } catch {
    showBanner(t(state.lang, 'popup.frameError'), 'error');
  }
}

async function init() {
  const settings = await getSettings();
  state.settings = settings;
  state.lang = resolveLang(settings.language, chrome.i18n?.getUILanguage?.() || navigator.language);
  applyI18n(document, state.lang);
  applyTheme(settings.theme);
  watchSystemTheme(() => {
    if (settings.theme === 'auto') applyTheme('auto');
  });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tab = tab || null;
  state.source = detectSource(tab?.url || '');
  renderFrame(null);
  setBusy(false);

  if (isRestricted(tab?.url)) {
    renderStatus('restricted');
  } else if (!state.source.site) {
    renderStatus('unsupported');
  } else {
    renderStatus('ready');
    if (settings.autoLookup) await runLookup();
  }
  await updateHistory();
}

els.primary.addEventListener('click', () => runLookup());
els.manualButton.addEventListener('click', () => runManual());
els.frameCopy.addEventListener('click', () => copyFrame());
els.frameLens.addEventListener('click', () => openLink('https://lens.google.com/'));
els.openOptions.addEventListener('click', () => chrome.runtime.openOptionsPage());
els.settingsLink.addEventListener('click', () => chrome.runtime.openOptionsPage());
els.openClip.addEventListener('click', () => openLink(state.manualUrl));

init().catch((error) => {
  console.error(error);
  showBanner(t('sv', 'errors.lookup'), 'error');
});
