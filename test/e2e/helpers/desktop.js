// Which app the browser tests drive. With E2E_TARGET=desktop (`npm run test:e2e:desktop`) each page
// openApp opens is the main window of a desktop app (Electron, launched the way test/desktop/
// launches it); without it, a page of Chrome served by a local static server. This is the one place
// the variable is read.
//
// Each launch gets a profile of its own in a temporary folder (RT_USER_DATA), removed when the app
// is closed, which matches the fresh browser context of a Chrome page. The app loads app://rt/ by
// itself before the test's routes and init scripts exist, and that first load already writes to
// storage (the database at its current version, for one). So the window is first sent to a page of
// the app that does not exist (a 404, which runs nothing), the profile's storage is cleared, and
// openApp then opens the page the test asked for, with its routes and init scripts. Chromium's fake microphone and permission prompt are passed as
// switches on Electron's command line, the display language and the color scheme as launch options.
// The window is sized to Playwright's default viewport (1280 x 720) so a layout is the one the
// browser tests see, until a test sets its own size.
//
// Two things of the main process are replaced at launch, through Playwright's evaluation in it:
// - The handlers behind the preload's window.secretStore and window.appUpdates. A call still goes
//   through the real preload and IPC; the handler answers from the stand-in a test installed in the
//   page (bridge.js), or else from a store in memory (secrets: so the system keychain is never
//   asked) and a check that fails without a request (updates: GitHub is never asked).
// - Downloads: each is saved into the profile instead of asking where (Electron's default is a
//   save dialog), and recorded so that download() (download.js) can hand it to the test.
//
// Launching is the largest fixed cost of a test, so the tests of one file share their apps
// (desktopApps): when a test ends, its app is brought back to the state of a fresh launch and kept
// for the file's next test that asks for the same launch options (display language, color scheme).
// Apps are never shared between files, which run in parallel. Brought back means: the test's
// listeners, init scripts and routes (HTTP and WebSocket) removed; the window back on the 404 page,
// sized as at launch and at zoom 1; the profile's storage (IndexedDB, localStorage, sessionStorage, cookies,
// caches) and HTTP cache cleared; downloads and the in-memory key store emptied; click-through off
// and the global shortcuts on, as the main process starts them. Each part is then checked, and the
// app is closed instead of kept when a check fails, when the test failed, or when the test did
// something that cannot be undone in a running app: Playwright's clock, an emulated viewport or
// media, exposed functions, another window (the caption window), a page closed, a download still
// running, a key held down (LASTING lists the calls). WebSocket routes have no public removal in
// Playwright; they are removed through its internal list, and a test that routed one makes the app
// close if that list is not there. openApp's `fresh` option, or E2E_DESKTOP_FRESH=1 for every test,
// launches an app of its own that is closed when the test ends.

import { access, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

export const DESKTOP = process.env.E2E_TARGET === 'desktop';
export const DESKTOP_ORIGIN = 'app://rt';
const ALWAYS_FRESH = process.env.E2E_DESKTOP_FRESH === '1';

// Without the trailing separator: on Windows a path ending in \ is quoted on the command line as
// "...\", where \" escapes the closing quote, and Electron does not find the app.
const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
const VIEWPORT = { width: 1280, height: 720 };
const BLANK = `${DESKTOP_ORIGIN}/e2e-blank`;

const launched = new WeakMap(); // page -> { app, downloads } of the desktop app it belongs to

// The desktop app a page of it belongs to, and the folder its downloads are saved in.
export const desktopOf = (page) => launched.get(page);

// Runs in the main process (see the comment at the top). `channels` maps an IPC channel to the
// bridge and method the page's stand-in has for it.
function replaceMainProcess({ app, ipcMain, session }, { downloads, sep, channels }) {
  const secrets = new Map();
  globalThis.e2eSecrets = secrets;
  const fallback = {
    'secret:get': (name) => ({ value: secrets.get(name) ?? '', available: true }),
    'secret:set': (name, value) => {
      if (value) secrets.set(name, value);
      else secrets.delete(name);
      return { persisted: true };
    },
    'update:version': () => app.getVersion(),
    'update:check': () => null,
    'update:open-release': () => undefined,
  };
  for (const [channel, [bridge, method]] of Object.entries(channels)) {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, async (event, ...args) => {
      const frame = event.senderFrame;
      if (!frame || frame !== event.sender.mainFrame || !frame.url.startsWith('app://rt/'))
        throw new Error('not allowed');
      // One script: the stand-in is called as soon as it runs, as a page's own call would be.
      const answer = await frame.executeJavaScript(
        `(() => {
          const standIn = window.__e2eBridge?.[${JSON.stringify(bridge)}];
          if (!standIn) return { missing: true };
          return Promise.resolve(standIn[${JSON.stringify(method)}](...${JSON.stringify(args)})).then((value) => ({ value }));
        })()`,
      );
      return answer.missing ? fallback[channel](...args) : answer.value;
    });
  }
  globalThis.e2eDownloads = [];
  session.defaultSession.on('will-download', (_event, item) => {
    const record = { name: item.getFilename(), state: 'progressing' };
    record.path = `${downloads}${sep}${globalThis.e2eDownloads.length}-${record.name}`;
    item.setSavePath(record.path);
    item.once('done', (_e, state) => {
      record.state = state;
    });
    globalThis.e2eDownloads.push(record);
  });
  // The main window exists already; any window from now on (the caption window) keeps the app from
  // being reused.
  globalThis.e2eWindowsOpened = 0;
  app.on('browser-window-created', () => {
    globalThis.e2eWindowsOpened++;
  });
}

// Runs in the main process when a test is done with the app: what the main process keeps between
// page loads goes back to its state at launch. The window is sized as at launch: 1280 x 720, or what
// the screen allows at that moment, which on a CI runner changes by a pixel or two while the tests
// run. Returns what could not be reset (empty when all could) and the window's content size.
async function resetMainProcess({ BrowserWindow, session }, { width, height }) {
  const problems = [];
  const windows = BrowserWindow.getAllWindows();
  if (windows.length !== 1 || globalThis.e2eWindowsOpened) problems.push('another window was opened');
  if (globalThis.e2eDownloads.some((d) => d.state === 'progressing')) problems.push('a download is still running');
  const [win] = windows;
  if (!win || win.isMinimized() || win.isMaximized() || win.isFullScreen() || !win.isVisible())
    problems.push('the window is not in its normal state');
  if (problems.length) return { problems };
  globalThis.e2eDownloads = [];
  globalThis.e2eSecrets.clear();
  win.setContentSize(width, height);
  win.webContents.setZoomFactor(1);
  await session.defaultSession.clearStorageData();
  await session.defaultSession.clearCache();
  return { problems, size: win.getContentSize() };
}

const CHANNELS = {
  'secret:get': ['secretStore', 'get'],
  'secret:set': ['secretStore', 'set'],
  'update:version': ['appUpdates', 'version'],
  'update:check': ['appUpdates', 'check'],
  'update:open-release': ['appUpdates', 'openReleasePage'],
};

// Launches the desktop app on a throwaway profile. Returns its context (for routes and init
// scripts), its main window and close(), which quits the app and removes the profile.
export async function launchDesktop({ locale, colorScheme }) {
  const profile = await mkdtemp(join(tmpdir(), 'rt-e2e-'));
  const downloads = join(profile, 'e2e-downloads');
  let app;
  try {
    await mkdir(downloads);
    app = await electron.launch({
      args: [...FAKE_MEDIA, ROOT],
      env: { ...process.env, RT_USER_DATA: profile, RT_NO_UPDATE_CHECK: '1' },
      locale,
      colorScheme,
    });
    // The app registers its handlers before it opens its window, so they are replaced after that.
    const page = await app.firstWindow();
    await page.goto(BLANK);
    await app.evaluate(({ session }) => session.defaultSession.clearStorageData());
    await app.evaluate(replaceMainProcess, { downloads, sep, channels: CHANNELS });
    // On a screen smaller than that (a CI runner's), the window is as large as the screen allows.
    const size = await app.evaluate(({ BrowserWindow }, { width, height }) => {
      const [win] = BrowserWindow.getAllWindows();
      win?.setContentSize(width, height);
      return win?.getContentSize();
    }, VIEWPORT);
    launched.set(page, { app, downloads, size });
    let closed;
    const close = () => {
      closed ??= app.close().finally(() => rm(profile, { recursive: true, force: true }));
      return closed;
    };
    return { context: app.context(), page, close, app, profile, downloads, size };
  } catch (error) {
    await app?.close().catch(() => {});
    await rm(profile, { recursive: true, force: true });
    throw error;
  }
}

// Calls on a page, its context or its keyboard and mouse whose effect lasts in a running app and
// cannot be undone through Playwright. A test that makes one gets its app closed, not reused.
const LASTING = {
  page: [
    'setViewportSize',
    'emulateMedia',
    'exposeFunction',
    'exposeBinding',
    'setExtraHTTPHeaders',
    'addLocatorHandler',
    'routeFromHAR',
    'setDefaultTimeout',
    'setDefaultNavigationTimeout',
    'close',
  ],
  context: [
    'exposeFunction',
    'exposeBinding',
    'setExtraHTTPHeaders',
    'grantPermissions',
    'clearPermissions',
    'setGeolocation',
    'setHTTPCredentials',
    'setOffline',
    'routeFromHAR',
    'setDefaultTimeout',
    'setDefaultNavigationTimeout',
    'newPage',
  ],
  keyboard: ['down'],
  mouse: ['down'],
};

const listenersOf = (emitter) => new Map(emitter.eventNames().map((name) => [name, new Set(emitter.listeners(name))]));

// Watches what a test does to the page and context of a shared app, so that it can be undone (init
// scripts, listeners, WebSocket routes) or the app closed (LASTING, the clock).
function watch({ page, context }) {
  const lease = { lasting: new Set(), initScripts: [], routedWebSockets: false, overrides: [] };
  const override = (target, name, wrap) => {
    if (typeof target?.[name] !== 'function' || Object.hasOwn(target, name)) return;
    const original = target[name].bind(target);
    target[name] = wrap(original);
    lease.overrides.push(() => delete target[name]);
  };
  const mark =
    (label) =>
    (original) =>
    (...args) => {
      lease.lasting.add(label);
      return original(...args);
    };
  for (const [part, names] of Object.entries(LASTING)) {
    const target = part === 'page' ? page : part === 'context' ? context : page[part];
    for (const name of names) override(target, name, mark(`${part}.${name}`));
  }
  for (const clock of new Set([page.clock, context.clock].filter(Boolean))) {
    for (let p = Object.getPrototypeOf(clock); p && p !== Object.prototype; p = Object.getPrototypeOf(p))
      for (const name of Object.getOwnPropertyNames(p))
        if (name !== 'constructor' && !name.startsWith('_')) override(clock, name, mark(`clock.${name}`));
  }
  for (const target of [page, context]) {
    override(target, 'addInitScript', (original) => async (...args) => {
      const added = await original(...args);
      if (typeof added?.dispose === 'function') lease.initScripts.push(added);
      else lease.lasting.add('addInitScript (no dispose)');
      return added;
    });
    override(target, 'routeWebSocket', (original) => (...args) => {
      lease.routedWebSockets = true;
      return original(...args);
    });
  }
  lease.listeners = new Map([
    [page, listenersOf(page)],
    [context, listenersOf(context)],
  ]);
  return lease;
}

// Playwright offers no way to remove a WebSocket route; this empties its internal list. False when
// that list is not there (another version of Playwright), in which case the app is not reused.
async function dropWebSocketRoutes(target) {
  if (!Array.isArray(target._webSocketRoutes) || typeof target._updateWebSocketInterceptionPatterns !== 'function')
    return false;
  if (target._webSocketRoutes.length) {
    target._webSocketRoutes.length = 0;
    await target._updateWebSocketInterceptionPatterns();
  }
  return target._webSocketRoutes.length === 0;
}

// Brings a shared app back to the state of a fresh launch (see the comment at the top). Throws
// when that is not possible or cannot be confirmed; the caller then closes the app.
async function reset(desktop, lease) {
  const { app, page, context, profile, downloads } = desktop;
  for (const undo of lease.overrides) undo();
  if (lease.lasting.size) throw new Error(`the test used ${[...lease.lasting].join(', ')}`);
  if (page.isClosed()) throw new Error('the window was closed');
  for (const [emitter, before] of lease.listeners) {
    for (const name of emitter.eventNames())
      for (const listener of emitter.listeners(name)) if (!before.get(name)?.has(listener)) emitter.off(name, listener);
    for (const name of emitter.eventNames())
      if (emitter.listenerCount(name) !== (before.get(name)?.size ?? 0)) throw new Error(`a ${name} listener remains`);
  }
  for (const script of lease.initScripts) await script.dispose();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  const dropped = (await dropWebSocketRoutes(page)) && (await dropWebSocketRoutes(context));
  if (!dropped && lease.routedWebSockets) throw new Error('its WebSocket routes cannot be removed');
  if (context.pages().length !== 1) throw new Error('another page is open');
  await page.goto(BLANK);
  // What the main process keeps that only the page can reach, through the preload's bridge.
  await page.evaluate(async () => {
    sessionStorage.clear();
    await window.captionOverlay.setClickThrough(false);
    await window.appShortcuts.setEnabled(true);
  });
  const { problems, size } = await app.evaluate(resetMainProcess, VIEWPORT);
  if (problems.length) throw new Error(problems.join('; '));
  desktop.size = size;
  launched.get(page).size = size;
  await rm(downloads, { recursive: true, force: true });
  await mkdir(downloads);
  const left = await page.evaluate(async () => ({
    url: location.href,
    localStorage: localStorage.length,
    sessionStorage: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    cookies: document.cookie,
    caches: (await caches.keys()).length,
    shortcuts: (await window.appShortcuts.status()).enabled,
  }));
  const expected = {
    url: BLANK,
    localStorage: 0,
    sessionStorage: 0,
    databases: 0,
    cookies: '',
    caches: 0,
    shortcuts: true,
  };
  if (JSON.stringify(left) !== JSON.stringify(expected)) throw new Error(`left behind: ${JSON.stringify(left)}`);
  if ((await readdir(downloads)).length) throw new Error('downloads remain');
  const keyFile = await access(join(profile, 'secrets.json')).then(
    () => true,
    () => false,
  );
  if (keyFile) throw new Error('the key store was written to the profile');
}

// The desktop apps of one test file (setup() in app.js makes one per file). open() hands out an
// app launched with those options, reusing one a finished test of this file left when it could be
// brought back to a fresh launch; release() ends the test's use of its apps.
export function desktopApps() {
  const idle = new Map(); // launch options -> apps ready for the next test
  const leases = new Set(); // apps in use by the current test, with what the test did to them
  const keyOf = ({ locale, colorScheme }) => JSON.stringify([locale, colorScheme]);

  async function giveBack(entry, passed) {
    leases.delete(entry);
    const { desktop } = entry;
    if (!entry.shared || !passed) return desktop.close();
    try {
      await reset(desktop, entry.lease);
    } catch (error) {
      if (process.env.E2E_DESKTOP_DEBUG) console.error(`desktop app not reused: ${error.message}`);
      return desktop.close();
    }
    const key = keyOf(entry.options);
    idle.set(key, [...(idle.get(key) ?? []), desktop]);
  }

  async function open({ locale, colorScheme, fresh = false }) {
    const options = { locale, colorScheme };
    const shared = !fresh && !ALWAYS_FRESH;
    const waiting = shared ? idle.get(keyOf(options)) : undefined;
    const desktop = waiting?.pop() ?? (await launchDesktop(options));
    const entry = { desktop, options, shared, lease: shared ? watch(desktop) : null };
    leases.add(entry);
    // A test's own close() gives the app back as passed; if the test then fails, the reset has
    // already been checked, and the next test still gets a fresh launch's state.
    const close = () => {
      entry.closing ??= leases.has(entry) ? giveBack(entry, true) : Promise.resolve();
      return entry.closing;
    };
    entry.release = (passed) => {
      entry.closing ??= giveBack(entry, passed);
      return entry.closing;
    };
    return { context: desktop.context, page: desktop.page, close };
  }

  return {
    open,
    // When a test ends: each app it still has is reset for the next test, or closed if it failed.
    release: (passed) => Promise.all([...leases].map((entry) => entry.release(passed))),
    async closeAll() {
      await Promise.all([...leases].map((entry) => entry.release(false)));
      const all = [...idle.values()].flat();
      idle.clear();
      await Promise.all(all.map((desktop) => desktop.close()));
    },
  };
}

// Options for test(): a test of what only one of the two has is skipped in the other, with the
// reason in the output. `why` says what the test needs.
export const browserOnly = (why) => ({ skip: DESKTOP && `browser only: ${why}` });
export const desktopOnly = (why) => ({ skip: !DESKTOP && `desktop app only: ${why}` });
