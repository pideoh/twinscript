// Browser tests: the single-use token of the live connection, its fallback and a key refused at the token request.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockGemini, rows, setup, translated } from './helpers.js';

const { openApp } = setup();

test('the live connection uses a single-use token and the API key stays out of its address', async () => {
  const { page, errors, close } = await openApp('', { apiKey: 'test-key' });
  const gemini = await mockGemini(page, [[3, 'final', 'こんにちは。']]);
  await page.click('#toggle');
  await translated(page, 1);
  assert.deepEqual(await rows(page), [{ live: false, src: 'こんにちは。', tgt: '訳:こんにちは。' }]);
  assert.equal(gemini.tokenRequests.length, 1);
  const [request] = gemini.tokenRequests;
  assert.equal(request.headers['x-goog-api-key'], 'test-key');
  assert.equal(request.body, '{}');
  assert.ok(!request.url.includes('test-key'));
  assert.equal(gemini.sockets.length, 1);
  assert.match(gemini.sockets[0], /\.BidiGenerateContentConstrained\?access_token=auth_tokens%2Fe2e-\d+$/);
  assert.ok(!gemini.sockets[0].includes('test-key'));
  assert.deepEqual(errors, []);
  await page.click('#toggle');
  await close();
});
