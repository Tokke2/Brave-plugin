import test from 'node:test';
import assert from 'node:assert/strict';

import { detectSource, isSupportedUrl, SITE_LABELS } from '../src/lib/sources.js';

test('känner igen YouTube Shorts och plockar ut videoid', () => {
  const source = detectSource('https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share');
  assert.equal(source.site, 'youtube');
  assert.equal(source.videoId, 'dQw4w9WgXcQ');
  assert.equal(source.isShort, true);
  assert.equal(source.label, SITE_LABELS.youtube);
  assert.equal(source.canonicalUrl, 'https://www.youtube.com/shorts/dQw4w9WgXcQ');
});

test('känner igen vanliga YouTube-länkar och youtu.be', () => {
  const watch = detectSource('https://www.youtube.com/watch?v=abc123&t=4');
  assert.equal(watch.site, 'youtube');
  assert.equal(watch.videoId, 'abc123');
  assert.equal(watch.isShort, false);
  assert.equal(watch.canonicalUrl, 'https://www.youtube.com/watch?v=abc123');

  const short = detectSource('https://youtu.be/xyz12345');
  assert.equal(short.site, 'youtube');
  assert.equal(short.videoId, 'xyz12345');
  assert.equal(short.isShort, true);
});

test('känner igen TikTok, även kortlänkar', () => {
  const video = detectSource('https://www.tiktok.com/@movie.clips/video/7345678901234567890?lang=sv');
  assert.equal(video.site, 'tiktok');
  assert.equal(video.videoId, '7345678901234567890');
  assert.equal(video.isShort, true);
  assert.equal(video.canonicalUrl, 'https://www.tiktok.com/@movie.clips/video/7345678901234567890');

  const short = detectSource('https://vm.tiktok.com/ZMhABCDEF/');
  assert.equal(short.site, 'tiktok');
  assert.equal(short.isShort, true);
});

test('känner igen Instagram Reels men inte andra sidor', () => {
  const reel = detectSource('https://www.instagram.com/reel/Cx123abc/');
  assert.equal(reel.site, 'instagram');
  assert.equal(reel.videoId, 'Cx123abc');
  assert.equal(reel.isShort, true);
  assert.equal(detectSource('https://www.instagram.com/').site, 'instagram');
  assert.equal(detectSource('https://example.com/shorts/abc').site, null);
});

test('avvisar ogiltiga och interna adresser', () => {
  for (const url of ['', 'inte en adress', 'chrome://extensions', 'file:///tmp/a.html', 'ftp://youtube.com/a']) {
    assert.equal(detectSource(url).site, null);
    assert.equal(isSupportedUrl(url), false);
  }
  assert.equal(isSupportedUrl('https://m.youtube.com/shorts/abcdefghijk'), true);
});
