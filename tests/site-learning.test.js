import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SITE_LAYOUTS_KEY,
  siteLearningKey,
  isStableLayoutSelector,
  preferredLayoutSelector,
  recordLayoutObservation
} from '../src/lib/site-learning.js';

test('site learning uses only the HTTP(S) host and groups www with the root host', () => {
  assert.equal(siteLearningKey('https://www.example.com/article/123?user=secret'), 'example.com');
  assert.equal(siteLearningKey('http://news.example.com/post'), 'news.example.com');
  assert.equal(siteLearningKey('chrome://settings'), '');
  assert.equal(siteLearningKey('not a URL'), '');
  assert.equal(SITE_LAYOUTS_KEY, 'siteLayoutLearning');
});

test('only simple stable selectors can be learned', () => {
  assert.equal(isStableLayoutSelector('article'), true);
  assert.equal(isStableLayoutSelector('#story-content'), true);
  assert.equal(isStableLayoutSelector('div.article-body'), true);
  assert.equal(isStableLayoutSelector('div.css-a81f092bc'), false);
  assert.equal(isStableLayoutSelector('body'), false);
  assert.equal(isStableLayoutSelector('div > p'), false);
  assert.equal(isStableLayoutSelector('div'), false);
});

test('a site selector is reused only after repeated high-quality observations', () => {
  const observation = { selector: 'div.story-body', quality: 0.82, textLength: 1800 };
  let profiles = {};
  profiles = recordLayoutObservation(profiles, 'example.com', observation, 100);
  assert.equal(preferredLayoutSelector(profiles['example.com']), '');

  profiles = recordLayoutObservation(profiles, 'example.com', observation, 200);
  assert.equal(preferredLayoutSelector(profiles['example.com']), 'div.story-body');
  assert.equal(profiles['example.com'].rules[0].observations, 2);
});

test('low-quality and content-bearing observations are not stored', () => {
  const before = {};
  const after = recordLayoutObservation(before, 'example.com', {
    selector: 'div.story-body', quality: 0.2, textLength: 100
  }, 100);
  assert.deepEqual(after, before);
});

test('site profiles are bounded and keep per-site selectors separate', () => {
  let profiles = {};
  profiles = recordLayoutObservation(profiles, 'one.example', {
    selector: 'article', quality: 0.8, textLength: 1200
  }, 1);
  profiles = recordLayoutObservation(profiles, 'two.example', {
    selector: 'main', quality: 0.8, textLength: 1200
  }, 2);
  assert.equal(preferredLayoutSelector(profiles['one.example']), '');
  assert.equal(preferredLayoutSelector(profiles['two.example']), '');
  assert.deepEqual(Object.keys(profiles).sort(), ['one.example', 'two.example']);
  assert.deepEqual(Object.keys(profiles['one.example'].rules[0]).sort(), ['observations', 'quality', 'selector', 'updatedAt']);

  for (let index = 0; index < 125; index += 1) {
    profiles = recordLayoutObservation(profiles, `site-${index}.example`, {
      selector: 'article', quality: 0.8, textLength: 1200
    }, index + 3);
  }
  assert.equal(Object.keys(profiles).length, 120);
  assert.equal(profiles['site-0.example'], undefined);
});
