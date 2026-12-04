import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommunity, getCommunityKnowledge, COMMUNITY_CACHE_KEY } from '../src/lib/community.js';
import { parseIssue, addIssue } from '../../scripts/community-knowledge.mjs';

const body = '### Titel\n\nSeverance\n\n### Typ\n\nTV-serie\n\n### Källa för granskning\n\nhttps://example.com\n';
test('issue fields are validated and processing is idempotent', () => {
  assert.deepEqual(parseIssue(body), {title:'Severance', kind:'tv'});
  assert.throws(() => parseIssue(body.replace('Severance', 'https://evil.test')));
  assert.throws(() => parseIssue(body.replace('TV-serie', 'Other')));
  let data = {version:1, entries:[], processedIssues:[]};
  data = addIssue(data, 42, body);
  addIssue(data, 42, body);
  addIssue(data, 43, body);
  assert.equal(data.entries.length, 1);
  assert.deepEqual(data.processedIssues, [42, 43]);
});
test('community snapshot rejects invalid data', () => {
  assert.equal(parseCommunity({version:1, entries:[{title:'Severance',kind:'tv'}]}).entries[0].kind, 'tv');
  assert.throws(() => parseCommunity({version:1, entries:[{title:'x', kind:'bad'}]}));
  assert.throws(() => parseCommunity({version:1, entries:Array(401).fill({})}));
});
test('caches snapshots without merging or resending page content and works offline', async () => {
  let data = {}; let calls = 0;
  const store = {get: async k => ({[k]:data[k]}), set: async obj => Object.assign(data,obj)};
  const fetcher = async (url, opts) => { calls++; assert.equal(opts.credentials, 'omit'); assert.ok(url.includes('community.json')); return {ok:true, text:async()=>JSON.stringify({version:1,entries:[{title:'Severance',kind:'tv'}]})}; };
  const first = await getCommunityKnowledge({store, fetcher, now:100});
  const second = await getCommunityKnowledge({store, fetcher, now:200});
  assert.deepEqual(first, second); assert.equal(calls,1);
  const offline = await getCommunityKnowledge({store, fetcher:async()=>{throw Error('offline')}, now:100000000});
  assert.deepEqual(offline, first); assert.ok(data[COMMUNITY_CACHE_KEY]);
});
test('färsk kunskap används även om cachelagring går sönder', async () => {
  const store = {get: async () => {throw Error('storage');}, set: async () => {throw Error('storage');}};
  const fetcher = async () => ({ok:true, text:async()=>JSON.stringify({version:1,entries:[{title:'Severance',kind:'tv'}]})});
  const result = await getCommunityKnowledge({store,fetcher,now:1});
  assert.equal(result.entries[0].title, 'Severance');
});
