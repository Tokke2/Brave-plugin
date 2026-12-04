import test from 'node:test';
import assert from 'node:assert/strict';

import { STRINGS, resolveLang, t } from '../src/lib/i18n.js';

test('resolveLang följer inställning eller webbläsarspråk', () => {
  assert.equal(resolveLang('sv', 'en-US'), 'sv');
  assert.equal(resolveLang('en', 'sv-SE'), 'en');
  assert.equal(resolveLang('auto', 'sv-SE'), 'sv');
  assert.equal(resolveLang('auto', 'de-DE'), 'en');
  assert.equal(resolveLang('fr'), 'en');
});

test('t slår upp text och ersätter platshållare', () => {
  assert.equal(t('sv', 'popup.find'), 'Hitta filmen');
  assert.equal(t('en', 'popup.find'), 'Find the movie');
  assert.equal(t('sv', 'popup.mentions', { n: 3 }), '3 ledtrådar');
  assert.equal(t('sv', 'nyckel.som.saknas'), 'nyckel.som.saknas');
});

test('båda språken har samma nycklar', () => {
  assert.deepEqual(Object.keys(STRINGS.sv).sort(), Object.keys(STRINGS.en).sort());
});
