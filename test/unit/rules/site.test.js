// The website's rules (website/, built with VitePress by .github/workflows/docs.yml), checked without
// building it or installing its dependencies: both languages have the same pages, each with a title and a
// description, all in the sidebar; nothing is loaded from another host; the pictures are the ones of
// docs/; the config pins base, the two locales and the built-in search; the brand colors are the app's;
// the site's packages are pinned and the app's are untouched. Dead links are the build's job (VitePress
// fails on them).

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SITE = join(ROOT, 'website');
const read = (path) => readFile(join(ROOT, path), 'utf8');
const { default: config } = await import(pathToFileURL(join(SITE, '.vitepress', 'config.mjs')).href);

// Pages by language: 'en' is website/*.md (the root locale), 'ja' is website/ja/*.md.
const LANGUAGES = { en: '', ja: 'ja/' };
const pageNames = async (dir) =>
  (await readdir(join(SITE, dir), { withFileTypes: true }))
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => e.name)
    .sort();
const pages = {};
for (const [lang, dir] of Object.entries(LANGUAGES)) {
  pages[lang] = {};
  for (const name of await pageNames(dir)) pages[lang][name] = await read(`website/${dir}${name}`);
}
const allPages = Object.entries(LANGUAGES).flatMap(([lang, dir]) =>
  Object.entries(pages[lang]).map(([name, text]) => [`website/${dir}${name}`, text]),
);

const frontMatter = (text) => /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text)?.[1] ?? '';
const field = (text, name) => new RegExp(`^${name}:[ \\t]*(.*)$`, 'm').exec(frontMatter(text))?.[1].trim();
const isExternal = (url) => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url);
const withoutCode = (text) => text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

test('the two languages have the same pages', () => {
  assert.ok(Object.keys(pages.en).length > 1, 'no pages found in website/');
  assert.deepEqual(
    Object.keys(pages.ja),
    Object.keys(pages.en),
    'website/ja/ must have a page for every page of website/',
  );
});

test('no Markdown page lies outside the two language folders', async () => {
  const stray = (await readdir(SITE, { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => join(e.parentPath, e.name))
    .filter((path) => !/[\\/](node_modules|\.vitepress)[\\/]/.test(path))
    .filter((path) => ![SITE, join(SITE, 'ja')].includes(join(path, '..')));
  assert.deepEqual(stray, []);
});

test('every page has a title and a description in its front matter', () => {
  const missing = [];
  for (const [path, text] of allPages) {
    if (!field(text, 'title')) missing.push(`${path}: title`);
    if ((field(text, 'description') ?? '').length < 20) missing.push(`${path}: description`);
  }
  assert.deepEqual(missing, []);
});

test('every page but the home page is in its language sidebar, and the sidebar lists only pages that exist', () => {
  for (const [lang, dir] of Object.entries(LANGUAGES)) {
    const locale = lang === 'en' ? 'root' : lang;
    const links = config.locales[locale].themeConfig.sidebar.flatMap((group) => group.items.map((item) => item.link));
    const expected = Object.keys(pages[lang])
      .filter((name) => name !== 'index.md')
      .map((name) => `/${dir}${name.replace(/\.md$/, '')}`);
    assert.deepEqual([...links].sort(), expected.sort(), `${lang}: sidebar`);
  }
});

test('nothing is loaded from another host: pictures, scripts, styles and embeds are the site own', async () => {
  const found = [];
  for (const [path, text] of allPages) {
    const body = withoutCode(text);
    for (const [, url] of body.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g))
      if (isExternal(url)) found.push(`${path}: ${url}`);
    for (const [, url] of body.matchAll(/\s(?:src|srcset)\s*=\s*["']([^"']+)/g))
      if (isExternal(url)) found.push(`${path}: ${url}`);
    for (const [tag] of body.matchAll(/<(?:script|link|iframe|object|embed|style)\b[^>]*>/gi))
      found.push(`${path}: ${tag}`);
    // The hero image and feature icons in the front matter.
    for (const [, url] of frontMatter(text).matchAll(/^\s*(?:src|light|dark):\s*(\S+)/gm))
      if (isExternal(url)) found.push(`${path}: ${url}`);
  }
  for (const [tag, attrs] of config.head) {
    for (const value of [attrs.href, attrs.src])
      if (value && isExternal(value)) found.push(`config head: <${tag}> ${value}`);
  }
  const css = await read('website/.vitepress/theme/custom.css');
  for (const [, url] of css.matchAll(/(?:url\(\s*['"]?|@import\s+['"])([^'")\s]+)/g))
    if (isExternal(url)) found.push(`custom.css: ${url}`);
  assert.deepEqual(found, []);
});

test('the pictures are the ones of docs/, copied in by the build rather than committed', async () => {
  const missing = [];
  for (const [path, text] of allPages) {
    for (const [, name] of text.matchAll(/\/img\/([\w.-]+)/g)) {
      if (!existsSync(join(ROOT, 'docs', name))) missing.push(`${path}: /img/${name} is not in docs/`);
    }
  }
  assert.deepEqual(missing, []);
  assert.match(await read('.gitignore'), /^website\/public\/$/m, 'website/public/ is filled by the build: ignore it');
  const site = JSON.parse(await read('website/package.json'));
  assert.match(site.scripts.build, /copy-pictures\.mjs && vitepress build/, 'the build copies the pictures first');
});

test('the config pins the base of the project site, the two locales and the built-in search', () => {
  assert.equal(config.base, '/twinscript/');
  assert.deepEqual(Object.keys(config.locales), ['root', 'ja']);
  assert.equal(config.locales.root.lang, 'en');
  assert.equal(config.locales.ja.lang, 'ja');
  assert.equal(config.locales.ja.link, '/ja/');
  assert.notEqual(config.ignoreDeadLinks, true, 'a dead link must fail the build');
  assert.equal(config.themeConfig.search.provider, 'local', 'only the built-in search: no external service');
});

test("the site's brand colors have the app's values, in the light and the dark theme", async () => {
  const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');
  const app = strip(await read('styles.css'));
  const valuesIn = (block) =>
    Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const light = valuesIn(app.slice(0, app.indexOf('@media (prefers-color-scheme: dark)')));
  const dark = valuesIn(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(app)[1]);
  const css = await read('website/.vitepress/theme/custom.css');
  const differ = [];
  for (const [selector, tokens] of [
    [':root', light],
    ['.dark', dark],
  ]) {
    const block = new RegExp(`^${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'm').exec(css)?.[1];
    assert.ok(block, `custom.css: no ${selector} block`);
    const pairs = [...block.matchAll(/(--vp-[\w-]+):\s*([^;]+);\s*\/\*\s*(--[\w-]+)\s*\*\//g)];
    assert.ok(pairs.length > 0, `custom.css: ${selector} names no app token`);
    for (const [, name, value, token] of pairs) {
      if (tokens[token] !== value.trim())
        differ.push(`${selector} ${name}: ${value}, the app's ${token} is ${tokens[token]}`);
    }
  }
  assert.deepEqual(differ, []);
});

test("the site's packages are pinned to exact versions, and VitePress is the only one", async () => {
  const site = JSON.parse(await read('website/package.json'));
  assert.equal(site.dependencies, undefined, 'the site has no runtime dependencies');
  assert.deepEqual(Object.keys(site.devDependencies), ['vitepress']);
  for (const [name, version] of Object.entries(site.devDependencies)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${name}: an exact version, no range`);
  }
});

test("the app's package.json has its own dependencies only: nothing of the site", async () => {
  const app = JSON.parse(await read('package.json'));
  assert.deepEqual(Object.keys(app.dependencies ?? {}).sort(), ['mediabunny']);
  assert.deepEqual(Object.keys(app.devDependencies ?? {}).sort(), [
    '@biomejs/biome',
    'axe-core',
    'electron',
    'electron-builder',
    'playwright-core',
  ]);
});
