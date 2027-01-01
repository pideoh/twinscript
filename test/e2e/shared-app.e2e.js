// Browser tests of the test setup itself, desktop app only: the tests of a file share a desktop app
// (test/e2e/helpers/desktop.js), and a test must still see what an app of its own would show. The
// first test leaves behind everything a test can; the next ones check that none of it reaches them,
// and that a test that changed what cannot be undone is given another app. The tests run in order.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP, desktopOf, desktopOnly, download, setup } from './helpers.js';

const { openApp } = setup();

const SHARED = desktopOnly('the desktop apps of a file are shared');
// With coverage recorded each page has an app of its own, as with E2E_DESKTOP_FRESH=1.
const fresh = ['E2E_DESKTOP_FRESH', 'E2E_COVERAGE'].find((name) => process.env[name]);
const reused = { skip: !DESKTOP ? SHARED.skip : fresh && `${fresh} is set` };
let first, second;
// The window size of a freshly launched app: 1280 x 720, or less on a smaller screen (a CI runner's).
let launchSize;

// Addresses the page's content security policy lets it reach. Every request to them is answered by a
// route: the first test's on the page, the second test's on the context, which a page route left
// behind would take precedence over. So nothing leaves the machine.
const HTTP = 'https://generativelanguage.googleapis.com/e2e-leftover';
const SOCKET = 'wss://generativelanguage.googleapis.com/e2e-leftover';
const reach = (page) =>
  page.evaluate(
    async ([http, socket]) => ({
      http: await fetch(http).then((r) => r.text()),
      socket: await new Promise((resolve) => {
        const ws = new WebSocket(socket);
        ws.onmessage = (e) => resolve(e.data);
        ws.onerror = () => resolve('error');
      }),
    }),
    [HTTP, SOCKET],
  );

test('a test can leave storage, routes, init scripts, listeners, a download and a key behind', reused, async () => {
  const { page, close } = await openApp('');
  first = desktopOf(page).app;
  launchSize = await page.evaluate(() => [innerWidth, innerHeight]);
  await page.route(HTTP, (route) =>
    route.fulfill({ status: 200, body: 'routed', headers: { 'Access-Control-Allow-Origin': '*' } }),
  );
  await page.routeWebSocket(SOCKET, (ws) => ws.send('routed'));
  assert.deepEqual(await reach(page), { http: 'routed', socket: 'routed' });
  await page.context().addInitScript(() => {
    window.__leftover = true;
  });
  page.on('dialog', (dialog) => dialog.accept());
  await page.evaluate(async () => {
    localStorage.setItem('leftover', '1');
    sessionStorage.setItem('leftover', '1');
    await caches.open('leftover');
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('leftover');
      open.onsuccess = () => resolve(open.result.close());
      open.onerror = () => reject(open.error);
    });
    await window.secretStore.set('apiKey', 'left-behind');
    await window.appShortcuts.setEnabled(false);
    await window.captionOverlay.setClickThrough(true);
  });
  const file = await download(page, () =>
    page.evaluate(() => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['left behind']));
      a.download = 'leftover.txt';
      a.click();
    }),
  );
  assert.equal(file.suggestedFilename(), 'leftover.txt');
  await close();
});

test('the next test of the file gets the same app with none of it', reused, async () => {
  const { page, close } = await openApp('');
  const { app } = desktopOf(page);
  // Compared as a boolean: an assertion message would print the whole app object.
  assert.ok(app === first, 'the app was reused');
  await page
    .context()
    .route(HTTP, (route) =>
      route.fulfill({ status: 200, body: 'clean', headers: { 'Access-Control-Allow-Origin': '*' } }),
    );
  await page.context().routeWebSocket(SOCKET, (ws) => ws.send('clean'));
  assert.deepEqual(await reach(page), { http: 'clean', socket: 'clean' });
  const seen = await page.evaluate(async () => {
    return {
      localStorage: localStorage.getItem('leftover'),
      sessionStorage: sessionStorage.getItem('leftover'),
      cache: await caches.has('leftover'),
      database: (await indexedDB.databases()).some((d) => d.name === 'leftover'),
      initScript: window.__leftover ?? null,
      key: (await window.secretStore.get('apiKey')).value,
      size: [innerWidth, innerHeight],
    };
  });
  assert.deepEqual(seen, {
    localStorage: null,
    sessionStorage: null,
    cache: false,
    database: false,
    initScript: null,
    key: '',
    size: desktopOf(page).size,
  });
  assert.equal(page.listenerCount('dialog'), 0, 'no dialog handler of the earlier test');
  assert.deepEqual(await app.evaluate(() => globalThis.e2eDownloads), []);
  await page.setViewportSize({ width: 600, height: 400 });
  await close();
});

test('a test after one that emulated a viewport gets another app, at the usual size', reused, async () => {
  const { page, close } = await openApp('');
  second = desktopOf(page).app;
  assert.ok(second !== first, 'a new app');
  // Its own size at launch: on a screen lower than the viewport, two launches can differ by a few pixels.
  assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), desktopOf(page).size);
  assert.equal(desktopOf(page).size[0], launchSize[0], 'as wide as the first app, not the emulated 600');
  await close();
});

test('another display language gets an app launched with it', reused, async () => {
  const { page, close } = await openApp('', undefined, undefined, { locale: 'fr-FR' });
  assert.ok(desktopOf(page).app !== second, 'not the app launched in English');
  assert.equal(await page.evaluate(() => navigator.language), 'fr-FR');
  await close();
});

test('fresh: true launches an app of its own', SHARED, async () => {
  const { page: kept, close: release } = await openApp('');
  const app = desktopOf(kept).app;
  await release();
  const { page, close } = await openApp('', undefined, undefined, { fresh: true });
  assert.ok(desktopOf(page).app !== app, 'a new app');
  await close();
});
