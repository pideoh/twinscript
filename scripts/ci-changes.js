// Whether a change can affect the app or its checks, for the `changes` job of the test workflow:
// the browser tests, the unit tests on macOS and Windows and the desktop tests run only when it
// can. A change is docs only when every file it touches is docs here (isDocs): Markdown anywhere,
// docs/, the websites (site/, website/, which have checks of their own), the license, .claude/, and
// under .github/ what the test workflow does not use: the other workflows, Dependabot's settings,
// the issue and discussion forms and the pull request template. The test workflow itself and the
// rulesets (they name its required check) are not; neither is anything not listed, scripts included. When the changed files
// cannot be worked out (a commit missing from the clone, the first push of a branch), or there are
// none, it also counts as one: running too much is safe, skipping a check is not.
//
// Usage: node scripts/ci-changes.js --base <revision> --head <revision>
//   Compares head with where it left base (git diff base...head), prints the result and, on GitHub
//   Actions, writes `app=true` or `app=false` to $GITHUB_OUTPUT.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DOCS_DIRS = [
  'docs/',
  'site/',
  'website/',
  '.claude/',
  '.github/ISSUE_TEMPLATE/',
  '.github/DISCUSSION_TEMPLATE/',
  '.github/workflows/',
];
const DOCS_FILES = ['LICENSE', '.github/PULL_REQUEST_TEMPLATE.md', '.github/dependabot.yml'];
// Under a docs folder, but what the app's checks are run by.
const CHECKS = ['.github/workflows/test.yml'];

// A path as git prints it (relative to the repository, with forward slashes).
export function isDocs(path) {
  if (CHECKS.includes(path)) return false;
  return path.endsWith('.md') || DOCS_FILES.includes(path) || DOCS_DIRS.some((dir) => path.startsWith(dir));
}

// paths: the changed files, or null when they could not be listed. Returns { app, reason }.
export function classify(paths) {
  if (!paths) return { app: true, reason: 'the changed files could not be listed' };
  if (!paths.length) return { app: true, reason: 'no changed files were found' };
  const other = paths.filter((p) => !isDocs(p));
  if (other.length) return { app: true, reason: `${other.length} file(s) outside the docs, e.g. ${other[0]}` };
  return { app: false, reason: `${paths.length} file(s), all docs` };
}

const NO_COMMIT = /^0+$/;

// The files changed between two revisions, or null when git cannot say.
export function changedFiles(base, head, git = execFileSync) {
  if (!base || !head || NO_COMMIT.test(base)) return null;
  try {
    const out = git('git', ['diff', '--name-only', '-z', `${base}...${head}`], { encoding: 'utf8' });
    return out.split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const at = args.indexOf(name);
    return at === -1 ? undefined : args[at + 1];
  };
  const { app, reason } = classify(changedFiles(option('--base'), option('--head')));
  console.log(`app=${app}: ${reason}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `app=${app}\n`);
}
