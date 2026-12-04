import test from 'node:test';
import assert from 'node:assert/strict';
import { safeArticleUrl } from '../src/lib/sanitize.js';
test('artikelläget accepterar endast absoluta http-adresser utan inloggning', () => {
  assert.equal(safeArticleUrl('https://example.com/a'), 'https://example.com/a');
  for (const value of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/x', '//evil.test/x', 'https://user:password@example.com/', 'garbage']) {
    assert.equal(safeArticleUrl(value), '');
  }
});
