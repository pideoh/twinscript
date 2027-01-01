// Whether the app as it is packaged starts and has all its files: the tests in desktop.app.js run it
// from the source folder, where a file left out of the package is still there. Run where the app is
// built (release.yml, sign-check.yml), with the path of the program:
//
//   PACKAGED_APP=<Twinscript.app/Contents/MacOS/Twinscript or Twinscript.exe> npm run test:packaged

import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { _electron as electron } from 'playwright-core';

test('the packaged app starts, shows its version, and can translate in the demo and read audio files', async () => {
  const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const profile = await mkdtemp(join(tmpdir(), 'rt-packaged-'));
  const app = await electron.launch({
    executablePath: process.env.PACKAGED_APP,
    args: [],
    env: { ...process.env, RT_USER_DATA: profile, RT_NO_UPDATE_CHECK: '1' },
  });
  try {
    const page = await app.firstWindow();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.waitForFunction(() => !document.getElementById('export')?.disabled);
    assert.equal(page.url(), 'app://rt/');
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true);
    assert.equal(await page.evaluate(() => window.appUpdates.version()), version);
    // The one file served from node_modules.
    const reader = await page.evaluate(() => import('/src/session/audio-reader.js').then((m) => Object.keys(m)));
    assert.ok(reader.includes('probeAudio'), String(reader));
    await page.goto('app://rt/?mock=1');
    await page.waitForFunction(() => !document.getElementById('export')?.disabled);
    await page.click('#toggle');
    await page.waitForFunction(() => document.querySelector('#nowList .tgt')?.textContent, null, { timeout: 30_000 });
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  }
});
