/**
 * Inställningssidan: TMDb-nyckel, film/serie, självlärande, tema och historik.
 */

import { resolveLang, t, applyI18n } from './lib/i18n.js';
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  getHistory,
  clearHistory
} from './lib/settings.js';
import {
  getKnowledge,
  updateKnowledge,
  clearKnowledge,
  mergeKnowledge,
  exportKnowledge,
  importKnowledge,
  learningStats
} from './lib/learning.js';
import { applyTheme, watchSystemTheme } from './lib/theme.js';
import { bindSupportButtons } from './lib/support.js';

const els = {
  banner: document.getElementById('banner'),
  saveFlash: document.getElementById('save-flash'),
  tmdbKey: document.getElementById('tmdb-key'),
  tmdbHelp: document.getElementById('tmdb-help'),
  testKey: document.getElementById('test-key'),
  tmdbFeedback: document.getElementById('tmdb-feedback'),
  wikiLang: document.getElementById('wiki-lang'),
  maxComments: document.getElementById('max-comments'),
  autoLookup: document.getElementById('auto-lookup'),
  verify: document.getElementById('verify'),
  searchTv: document.getElementById('search-tv'),
  learning: document.getElementById('learning'),
  communityLearning: document.getElementById('community-learning'),
  learningCount: document.getElementById('learning-count'),
  learningStats: document.getElementById('learning-stats'),
  learningExport: document.getElementById('learning-export'),
  learningImport: document.getElementById('learning-import'),
  learningClear: document.getElementById('learning-clear'),
  learningFile: document.getElementById('learning-file'),
  language: document.getElementById('language'),
  theme: document.getElementById('theme'),
  historyCount: document.getElementById('history-count'),
  clearHistory: document.getElementById('clear-history'),
  reset: document.getElementById('reset'),
  save: document.getElementById('save')
};

let lang = 'sv';
let settings = DEFAULT_SETTINGS;

function showBanner(text, kind = 'ok') {
  els.banner.textContent = text;
  els.banner.className = `banner ${kind}`;
  els.banner.hidden = false;
}

function flash() {
  els.saveFlash.textContent = t(lang, 'options.saved');
  els.saveFlash.hidden = false;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    els.saveFlash.hidden = true;
  }, 2200);
}

function populate(data) {
  els.tmdbKey.value = data.tmdbKey || '';
  els.wikiLang.value = data.wikiLang;
  els.maxComments.value = String(data.maxComments);
  els.autoLookup.checked = data.autoLookup;
  els.verify.checked = data.verify;
  els.searchTv.checked = data.searchTv;
  els.learning.checked = data.learning;
  els.communityLearning.checked = data.communityLearning;
  els.language.value = data.language;
  els.theme.value = data.theme;
}

function readForm() {
  return {
    ...settings,
    tmdbKey: els.tmdbKey.value.trim(),
    wikiLang: els.wikiLang.value === 'en' ? 'en' : 'sv',
    maxComments: Number(els.maxComments.value),
    autoLookup: els.autoLookup.checked,
    verify: els.verify.checked,
    searchTv: els.searchTv.checked,
    learning: els.learning.checked,
    communityLearning: els.communityLearning.checked,
    language: els.language.value,
    theme: els.theme.value
  };
}

async function updateHistoryCount() {
  const history = await getHistory();
  els.historyCount.textContent = t(lang, 'options.data.count', { n: history.length });
}

async function updateLearningStats() {
  const knowledge = await getKnowledge();
  const stats = learningStats(knowledge);
  els.learningCount.textContent = t(lang, 'options.learning.count', { n: stats.confirmedTitles });
  els.learningStats.textContent = t(lang, 'options.learning.stats', {
    confirmations: stats.confirmations,
    corrections: stats.corrections,
    titles: stats.titles,
    lookups: stats.lookups
  });
}

function openLink(url) {
  chrome.runtime.sendMessage({ type: 'OPEN_LINK', url });
}

async function save() {
  settings = await saveSettings(readForm());
  applyTheme(settings.theme);
  populate(settings);
  flash();
  showBanner(t(lang, 'options.saved'), 'ok');
}

async function testKey() {
  const key = els.tmdbKey.value.trim();
  if (!key) {
    els.tmdbFeedback.textContent = t(lang, 'options.tmdb.missing');
    return;
  }
  els.tmdbFeedback.textContent = '…';
  els.testKey.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: 'TEST_TMDB', key });
    els.tmdbFeedback.textContent = result?.ok
      ? t(lang, 'options.tmdb.ok')
      : t(lang, 'options.tmdb.fail');
  } catch {
    els.tmdbFeedback.textContent = t(lang, 'options.tmdb.fail');
  } finally {
    els.testKey.disabled = false;
  }
}

function exportLearning() {
  void (async () => {
    const json = exportKnowledge(await getKnowledge());
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'scenkoll-kunskap.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  })();
}

async function importLearning(file) {
  if (!file) return;
  try {
    const result = importKnowledge(await file.text());
    if (!result.ok) {
      showBanner(t(lang, 'options.learning.importFailed'), 'error');
      return;
    }
    await updateKnowledge((current) => mergeKnowledge(current, result.knowledge));
    await updateLearningStats();
    showBanner(t(lang, 'options.learning.imported'), 'ok');
  } catch {
    showBanner(t(lang, 'options.learning.importFailed'), 'error');
  }
}

async function init() {
  settings = await getSettings();
  lang = resolveLang(settings.language, chrome.i18n?.getUILanguage?.() || navigator.language);
  applyI18n(document, lang);
  applyTheme(settings.theme);
  watchSystemTheme(() => {
    if (settings.theme === 'auto') applyTheme('auto');
  });
  populate(settings);
  await updateHistoryCount();
  await updateLearningStats();
}

els.save.addEventListener('click', () => save().catch(() => showBanner(t(lang, 'errors.lookup'), 'error')));
els.testKey.addEventListener('click', () => testKey());
els.tmdbHelp.addEventListener('click', () => openLink('https://www.themoviedb.org/settings/api'));
els.theme.addEventListener('change', () => applyTheme(els.theme.value));
els.clearHistory.addEventListener('click', async () => {
  await clearHistory();
  await updateHistoryCount();
  showBanner(t(lang, 'options.data.cleared'), 'ok');
});
els.reset.addEventListener('click', async () => {
  settings = await saveSettings(DEFAULT_SETTINGS);
  applyI18n(document, lang);
  applyTheme(settings.theme);
  populate(settings);
  await updateHistoryCount();
  await updateLearningStats();
  showBanner(t(lang, 'options.resetDone'), 'ok');
});
els.learningExport.addEventListener('click', exportLearning);
els.learningImport.addEventListener('click', () => els.learningFile.click());
els.learningFile.addEventListener('change', () => {
  const file = els.learningFile.files?.[0];
  els.learningFile.value = '';
  void importLearning(file);
});
els.learningClear.addEventListener('click', async () => {
  await clearKnowledge();
  await updateLearningStats();
  showBanner(t(lang, 'options.learning.cleared'), 'ok');
});

init().catch((error) => {
  console.error(error);
  showBanner(t('sv', 'errors.lookup'), 'error');
});

// Delade donationslänkar (synkas med npm run support:sync).
bindSupportButtons();
