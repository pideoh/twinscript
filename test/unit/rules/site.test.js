// The website's rules (site/, published by .github/workflows/pages.yml), checked without a
// browser: what the pages reference exists, nothing is loaded from another host, the two
// languages have the same sections, pictures have alt text, every page has a title, a
// description and its language, and the site's design tokens are the app's.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, normalize, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SITE = join(ROOT, 'site');
const read = (path) => readFile(join(ROOT, path), 'utf8');

// Each page and its language. Paths are relative to site/.
const PAGES = { 'index.html': 'en', 'ja/index.html': 'ja' };
// The workflow copies docs/*.png into img/ of the published folder; nothing else is added.
const COPIED = 'img/';
const COPY_STEP = 'cp docs/*.png _site/img/';

const pages = Object.fromEntries(
  await Promise.all(Object.keys(PAGES).map(async (page) => [page, await read(`site/${page}`)])),
);
const css = await read('site/site.css');
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const isExternal = (url) => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url);

// Where a local reference from a page lands in the repository, or null when it does not exist.
function resolveLocal(page, url) {
  const path = url.split('#')[0].split('?')[0];
  const target = normalize(join(dirname(page), path.endsWith('/') || path === '' ? `${path}index.html` : path));
  if (target.startsWith('..')) return null;
  const inRepo = target.replaceAll('\\', '/');
  if (inRepo.startsWith(COPIED)) {
    const picture = join(ROOT, 'docs', inRepo.slice(COPIED.length));
    return inRepo.endsWith('.png') && existsSync(picture) ? picture : null;
  }
  const file = join(SITE, target);
  return existsSync(file) ? file : null;
}

test('the pictures the workflow adds are not also kept in site/', () => {
  assert.ok(!existsSync(join(SITE, COPIED)), `site/${COPIED} is filled by the workflow from docs/; do not commit it`);
});

test('the workflow publishes site/ with the pictures of docs/', async () => {
  const workflow = await read('.github/workflows/pages.yml');
  assert.ok(workflow.includes('cp -R site/. _site/'), 'the workflow must publish site/ as it is');
  assert.ok(workflow.includes(COPY_STEP), `the workflow must copy the pictures: ${COPY_STEP}`);
});

test('every local link, picture, script and stylesheet of the pages exists', () => {
  const missing = [];
  for (const [page, html] of Object.entries(pages)) {
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (isExternal(url)) continue;
      if (url.startsWith('#')) {
        if (!ids.has(url.slice(1))) missing.push(`${page}: ${url} (no element with that id)`);
      } else if (!resolveLocal(page, url)) missing.push(`${page}: ${url}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('nothing is loaded from another host: scripts, stylesheets, pictures and fonts are the site own', () => {
  const found = [];
  for (const [page, html] of Object.entries(pages)) {
    // Anything with src or srcset is loaded by the browser, whatever the element.
    for (const [, name, url] of html.matchAll(/\s(src|srcset)="([^"]*)"/g)) {
      if (isExternal(url)) found.push(`${page}: ${name}="${url}"`);
    }
    // <link> loads what it points to, except a link to the page in another language.
    for (const tag of tags(html, 'link')) {
      const href = attr(tag, 'href') ?? '';
      if (isExternal(href) && attr(tag, 'rel') !== 'alternate') found.push(`${page}: ${tag}`);
    }
    for (const tag of tags(html, 'meta')) {
      if (/http-equiv="refresh"/i.test(tag)) found.push(`${page}: ${tag}`);
    }
    if (/<style\b|\sstyle="/.test(html)) found.push(`${page}: inline styles belong in site.css`);
    if (/<(?:iframe|object|embed)\b/.test(html)) found.push(`${page}: an embedded document`);
  }
  for (const [, url] of withoutComments(css).matchAll(/(?:url\(\s*['"]?|@import\s+['"])([^'")\s]+)/g)) {
    if (isExternal(url)) found.push(`site.css: ${url}`);
  }
  assert.deepEqual(found, []);
});

test('each page declares a content security policy that allows only its own files', () => {
  for (const [page, html] of Object.entries(pages)) {
    const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1];
    assert.ok(policy, `${page}: no content security policy`);
    assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), `${page}: the policy must come first`);
    const directives = Object.fromEntries(
      policy.split(';').map((d) => {
        const [name, ...values] = d.trim().split(/\s+/);
        return [name, values.join(' ')];
      }),
    );
    assert.equal(directives['default-src'], "'none'", page);
    for (const name of ['script-src', 'style-src', 'img-src'])
      assert.equal(directives[name], "'self'", `${page}: ${name}`);
  }
});

test('each page has its language, a title and a description, and links to the other language', () => {
  for (const [page, lang] of Object.entries(PAGES)) {
    const html = pages[page];
    assert.equal(/<html lang="([^"]+)">/.exec(html)?.[1], lang, `${page}: lang`);
    assert.match(html, /<title>[^<]{10,}<\/title>/, `${page}: title`);
    assert.match(html, /<meta name="description" content="[^"]{20,}">/, `${page}: description`);
    for (const [other, otherLang] of Object.entries(PAGES)) {
      if (other === page) continue;
      const links = tags(html, 'a').filter((tag) => attr(tag, 'hreflang') === otherLang);
      assert.ok(
        links.some((tag) => resolveLocal(page, attr(tag, 'href')) === join(SITE, other)),
        `${page}: no link to ${other} with hreflang="${otherLang}"`,
      );
      assert.ok(
        links.every((tag) => attr(tag, 'lang') === otherLang),
        `${page}: the link to ${other} is in ${otherLang} and says so with lang`,
      );
    }
  }
});

test('the two languages have the same sections and the same ids, in the same order', () => {
  const idsOf = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const sectionsOf = (html) => tags(html, 'section').map((tag) => attr(tag, 'id'));
  const [first, ...others] = Object.keys(PAGES);
  assert.ok(sectionsOf(pages[first]).every(Boolean), `${first}: every section has an id`);
  for (const other of others) {
    assert.deepEqual(sectionsOf(pages[other]), sectionsOf(pages[first]), `${other}: sections`);
    assert.deepEqual(idsOf(pages[other]), idsOf(pages[first]), `${other}: ids`);
    assert.deepEqual(
      tags(pages[other], 'img').map((tag) => attr(tag, 'src')),
      tags(pages[first], 'img').map((tag) => `../${attr(tag, 'src')}`),
      `${other}: pictures`,
    );
  }
});

test('every picture has alt text and its size', () => {
  const found = [];
  for (const [page, html] of Object.entries(pages)) {
    for (const tag of tags(html, 'img')) {
      if (!attr(tag, 'alt')?.trim()) found.push(`${page}: no alt text on ${tag}`);
      if (!attr(tag, 'width') || !attr(tag, 'height')) found.push(`${page}: no width and height on ${tag}`);
    }
  }
  assert.deepEqual(found, []);
});

test('headings start at one h1 and go down one level at a time', () => {
  for (const [page, html] of Object.entries(pages)) {
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.equal(levels.filter((level) => level === 1).length, 1, `${page}: one h1`);
    assert.equal(levels[0], 1, `${page}: the first heading is the h1`);
    levels.forEach((level, i) => {
      if (i > 0) assert.ok(level <= levels[i - 1] + 1, `${page}: h${levels[i - 1]} is followed by h${level}`);
    });
  }
});

test("the site's design tokens have the app's values, in the light and the dark theme", async () => {
  const app = withoutComments(await read('styles.css'));
  const valuesIn = (block) =>
    Object.fromEntries(
      [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, ' ').trim()]),
    );
  const light = valuesIn(app.slice(0, app.indexOf('@media (prefers-color-scheme: dark)')));
  const dark = valuesIn(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(app)[1]);
  const END = '/* ======================= end of design tokens ======================= */';
  assert.ok(css.includes(END), 'site.css: the token block end marker is missing');
  const site = valuesIn(withoutComments(css.slice(0, css.indexOf(END))));
  const differ = [];
  for (const [name, value] of Object.entries(site)) {
    const pair = /^light-dark\((.+), (.+)\)$/.exec(value);
    if (pair) {
      if (pair[1] !== light[name] || pair[2] !== (dark[name] ?? light[name])) {
        differ.push(`${name}: ${value}, the app has ${light[name]} / ${dark[name] ?? light[name]}`);
      }
    } else if (name in light && value !== light[name]) differ.push(`${name}: ${value}, the app has ${light[name]}`);
    else if (name in dark && value !== dark[name])
      differ.push(`${name}: ${value}, the app's dark theme has ${dark[name]}`);
  }
  assert.deepEqual(differ, []);
});

test('site.css has no literal colors outside the token block, and every custom property it uses is defined', () => {
  const END = '/* ======================= end of design tokens ======================= */';
  const rest = withoutComments(css.slice(css.indexOf(END) + END.length));
  assert.deepEqual(rest.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)|light-dark\(/g) ?? [], []);
  const all = withoutComments(css);
  const defined = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set([...all.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual(
    [...used].filter((name) => !defined.has(name)),
    [],
  );
});

test('every page in site/ is one of the pages these checks read', async () => {
  const files = (await readdir(SITE, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
    .map((entry) => relative(SITE, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
  assert.deepEqual(files, Object.keys(PAGES).sort(), 'add the page and its language to PAGES');
});
