import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFiles, classify, isDocs } from '../../../scripts/ci-changes.js';

test('Markdown anywhere, the docs, the websites, the license, the forms and the other workflows are docs', () => {
  for (const path of [
    'README.md',
    'README.ja.md',
    'CONTRIBUTING.md',
    'test/README.md',
    'docs/tuning.md',
    'docs/images/demo.gif',
    'site/index.html',
    'site/styles.css',
    'website/index.md',
    'website/build.mjs',
    '.github/workflows/metrics.yml',
    '.github/workflows/release.yml',
    '.github/workflows/preview-build.yml',
    '.github/workflows/pricing-check.yml',
    '.github/workflows/sign-check.yml',
    '.github/workflows/codeql.yml',
    '.github/workflows/pages.yml',
    '.github/dependabot.yml',
    'LICENSE',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/DISCUSSION_TEMPLATE/ideas.yml',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.claude/rules/workflow.md',
    '.claude/settings.json',
  ])
    assert.ok(isDocs(path), path);
});

test('the app, its tests, scripts, workflows and packaging are not docs', () => {
  for (const path of [
    'src/app.js',
    'app/main.js',
    'index.html',
    'styles.css',
    'icons/icon.png',
    'package.json',
    'package-lock.json',
    'scripts/ci-changes.js',
    'test/e2e/shell.e2e.js',
    'test/fixtures/clip.wav',
    '.github/workflows/test.yml',
    '.github/rulesets/main.json',
    '.github/rulesets/tags.json',
    '.github/CODEOWNERS',
    '.github/actions/setup/action.yml',
    'THIRD-PARTY-NOTICES',
    'LICENSE.txt',
    'docs.js',
    'sitemap.xml',
    'biome.json',
  ])
    assert.ok(!isDocs(path), path);
});

test('a change runs the app tests unless every file it touches is docs', () => {
  assert.equal(classify(['README.md', 'docs/tuning.md', '.github/ISSUE_TEMPLATE/bug_report.yml']).app, false);
  assert.equal(classify(['README.md', 'src/app.js']).app, true);
  assert.equal(classify(['.github/workflows/test.yml']).app, true);
  assert.equal(classify(['.github/workflows/metrics.yml', 'CONTRIBUTING.md']).app, false);
  assert.equal(classify(['.github/workflows/metrics.yml', 'scripts/record-metrics.mjs']).app, true);
});

test('when the changed files are unknown or none, the app tests run', () => {
  assert.equal(classify(null).app, true);
  assert.equal(classify([]).app, true);
});

test('the changed files are those since head left base, and unknown when git fails or base is missing', () => {
  const calls = [];
  const git = (cmd, args) => {
    calls.push([cmd, ...args]);
    return 'README.md\0docs/a b.md\0';
  };
  assert.deepEqual(changedFiles('abc', 'def', git), ['README.md', 'docs/a b.md']);
  assert.deepEqual(calls, [['git', 'diff', '--name-only', '-z', 'abc...def']]);
  const failing = () => {
    throw new Error('bad revision');
  };
  assert.equal(changedFiles('abc', 'def', failing), null);
  assert.equal(changedFiles('0000000000000000000000000000000000000000', 'def', git), null);
  assert.equal(changedFiles(undefined, 'def', git), null);
  assert.equal(changedFiles('abc', '', git), null);
});
