# What is tested, and where

Each behavior is tested once, at the lowest level that can show it is wrong. A higher level checks that the parts
are connected, not every case again. Where a test file goes and how to run it is in [test/README.md](../test/README.md).

## Levels

| Level | What belongs there | What does not |
| --- | --- | --- |
| **Unit** (`test/unit/`) | Every decision and calculation, with all its combinations: languages, retries, limits, prices, formats, what is offered when. Rules of the project (`unit/rules/`) | The page, real time, the network |
| **Integration** (`test/unit/`, several modules together) | Modules that hand work to each other, with a stand-in for the service or the storage: for each connection, one run that works and the failures that matter | Cases a unit test has |
| **Screen** (`test/e2e/`) | The main path of each feature, and what only a page can show: focus, keyboard, scrolling, layout, accessibility, what survives a reload | Combinations of settings and languages; the wording of every message |
| **Desktop** (`test/desktop/`, and screen tests marked for it) | What depends on Electron or the system: the encrypted key, the caption window, shortcuts, PC audio, audio formats, downloads, the update check, the packaged app starting | What is the same in any Chromium |
| **Service** (`test/service/`) | That the real Gemini API still answers the way the app expects: listening, translating, a summary, a transcript made from a recording | Quality of the answers; anything that can be tried with a stand-in |

The service tests use synthetic speech, need an API key and cost money, so they are run by hand before a release and
never in CI.

## Where they run

The product is the desktop app, so the screen tests run against it.

| | On every pull request | By hand |
| --- | --- | --- |
| Linux | lint, unit and integration | |
| Windows | unit and integration, all screen tests, desktop | |
| macOS | unit and integration, the screen tests that depend on the system, desktop | |
| Chrome | | the screen tests, while developing: fast, and no windows open |
| The service | | before a release |

The packaged app is started once on each system when a release is built.

## Coverage

Coverage shows what no test reaches. It does not show that a result is checked, so a test is never written for the
number alone. The job `coverage` fails below these (`scripts/e2e-coverage.mjs`):

| | Lines | Branches |
| --- | --- | --- |
| Logic (`session`, `speech`, `storage`, `translation`, `usage`), by unit and integration tests | 95 % | 90 % |
| The screen (`src/ui/`, `src/app.js`), by screen tests | 90 % | |
| All of `src/`, by any test | 97 % | |

For the screen, a line counts only when all its code ran. For all of `src/`, it counts when any of it ran.

Left out of the logic: `speech/audio.js`, `speech/recorder.js` and `speech/pcm-worklet.js`, which need a browser.
Debug tools, the demo and the message catalogs have no target.

## Adding a test

1. Is it a decision or a calculation? Unit, with every case.
2. Does it only show that two parts are connected? Integration, with one case.
3. Does it need the page? Extend the screen test of that feature. A new screen test is for a new path a user takes.
4. Does it differ between systems? Put it in a file that `test:e2e:macos` in `package.json` names, or under desktop.

A bug gets a test at the lowest level that shows it, and that test fails before the fix.

## Removing a test

A test goes when another one fails for the same reason, or when what it checks is gone. Before a screen test goes,
read the unit test that replaces it: if that one checks less, extend it first.

## A test that fails now and then

It is treated as a bug, in the app until shown otherwise. It is not run again until it passes, and not given a longer
wait. Make the order of events that fails happen every time, then fix what is wrong.
