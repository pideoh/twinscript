import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkFloors,
  FLOORS,
  fileFigures,
  formatRanges,
  lineCoverage,
  mergeStates,
  offsetStates,
  parseLcov,
  sourcePath,
  total,
  uncoveredRanges,
} from '../../../scripts/e2e-coverage.mjs';

const range = (startOffset, endOffset, count) => ({ startOffset, endOffset, count });
const states = (functions, length) => [...offsetStates(functions, length)];

test('each character takes the count of the innermost range around it', () => {
  const functions = [
    { ranges: [range(0, 10, 1), range(2, 6, 0)] },
    { ranges: [range(3, 5, 4)] }, // a function inside the unrun block that ran (as a callback would)
  ];
  assert.deepEqual(states(functions, 12), [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, -1, -1]);
});

test('a range reaching past the source is cut at its end', () => {
  assert.deepEqual(states([{ ranges: [range(0, 99, 1)] }], 3), [1, 1, 1]);
});

test('a character ran when any page ran it', () => {
  const a = offsetStates([{ ranges: [range(0, 4, 1), range(1, 3, 0)] }], 5);
  const b = offsetStates([{ ranges: [range(0, 4, 1), range(2, 4, 0)] }], 5);
  assert.deepEqual([...mergeStates(a, b)], [1, 1, 0, 1, -1], 'character 2 ran in neither page');
});

test('a line is covered only when all its code ran; blank, comment and bracket lines are not counted', () => {
  const source = [
    'const a = 1;', // 1 ran
    '', // 2 blank
    '// a comment', // 3
    '/* a block', // 4
    '   comment */', // 5
    'if (a) {', // 6 ran
    '  b();', // 7 did not run
    '}', // 8 bracket only
    '  });', // 9 bracket only
    'c(); d();', // 10 half ran
  ].join('\n');
  const st = new Int8Array(source.length).fill(1);
  const at = (text) => source.indexOf(text);
  st.fill(0, at('  b();'), at('  b();') + 6);
  st.fill(0, at('d();'), at('d();') + 4);
  assert.deepEqual(lineCoverage(source, st), [true, null, null, null, null, true, false, null, null, false]);
});

test('a file no page loaded has every line with code uncovered', () => {
  const source = 'export const a = 1;\r\n\r\nexport function b() {\r\n  return a;\r\n}\r\n';
  const lines = lineCoverage(source, new Int8Array(source.length).fill(-1));
  assert.deepEqual(lines, [false, null, false, false, null, null]);
  assert.deepEqual(fileFigures('src/x.js', lines), {
    file: 'src/x.js',
    lines: 3,
    covered: 0,
    percent: 0,
    uncovered: [[1, 4]],
  });
});

test('uncovered lines become ranges, and lines without code between them do not split a range', () => {
  assert.deepEqual(uncoveredRanges([true, false, false, null, false, true, false, null, true, null, false]), [
    [2, 5],
    [7, 7],
    [11, 11],
  ]);
  assert.deepEqual(uncoveredRanges([true, null, true]), []);
});

test('the uncovered ranges are shown compressed, with how many more there are past the limit', () => {
  assert.equal(
    formatRanges([
      [1, 3],
      [7, 7],
    ]),
    '1-3 7',
  );
  const many = Array.from({ length: 13 }, (_, i) => [i * 10, i * 10]);
  assert.equal(formatRanges(many, 3), '0 10 20 … +10 more');
});

test('the total counts lines across files, not the mean of their percentages', () => {
  const sum = total([
    { lines: 100, covered: 90 },
    { lines: 10, covered: 0 },
  ]);
  assert.deepEqual(sum, { lines: 110, covered: 90, percent: (90 / 110) * 100 });
  assert.equal(total([]).percent, 100);
});

test('only the app’s own scripts under /src/ are counted', () => {
  assert.equal(sourcePath('http://127.0.0.1:5000/src/ui/i18n.js'), 'src/ui/i18n.js');
  assert.equal(sourcePath('http://127.0.0.1:5000/src/app.js?v=1'), 'src/app.js');
  assert.equal(sourcePath('http://127.0.0.1:5000/test/e2e/x.js'), null);
  assert.equal(sourcePath(''), null);
  assert.equal(sourcePath('http://127.0.0.1:5000/index.html'), null);
});

test('a line is reached when any of its code ran', () => {
  const source = 'const a = b ? 1 : 2;\nc();\n}';
  const ran = Int8Array.from(source, (_, i) => (i < 13 ? 1 : 0));
  assert.deepEqual(lineCoverage(source, ran), [false, false, null]);
  assert.deepEqual(lineCoverage(source, ran, true), [true, false, null]);
});

test('the coverage of the unit tests is read from an lcov report', () => {
  const report = 'TN:\nSF:src/a.js\nDA:1,3\nDA:2,0\nBRF:4\nBRH:3\nLF:2\nLH:1\nend_of_record\n';
  assert.deepEqual(
    [...parseLcov(report)],
    [['src/a.js', { lines: 2, linesHit: 1, branches: 4, branchesHit: 3, ran: new Set([1]) }]],
  );
});

test('each floor counts its own files and the tests meant for them, and one below fails', () => {
  const text = 'a();\nb();';
  const run = (file, ...lines) => ({
    file,
    text,
    states: Int8Array.from(text, (_, i) => lines[i < 5 ? 0 : 1]),
  });
  const unit = (ran) => ({ lines: 2, linesHit: ran.length, branches: 2, branchesHit: ran.length, ran: new Set(ran) });
  const runs = [
    run('src/session/a.js', 0, 0),
    run('src/ui/b.js', 1, 1),
    run('src/speech/audio.js', 1, 0), // needs a browser: no logic target, but in the whole
    run('src/ui/locales/ja.js', 0, 0), // not counted
    run('src/debug/c.js', 0, 0), // not counted
  ];
  const percents = (coverage) => checkFloors(runs, coverage).map((x) => [Math.round(x.percent), x.ok]);
  assert.equal(FLOORS.length, 4);
  assert.deepEqual(
    percents(
      new Map([
        ['src/session/a.js', unit([1, 2])],
        ['src/speech/audio.js', unit([2])],
      ]),
    ),
    [
      [100, true],
      [100, true],
      [100, true],
      [100, true],
    ],
  );
  assert.deepEqual(
    percents(new Map()),
    [
      [0, false],
      [0, false],
      [100, true],
      [50, false],
    ],
    'a logic file no unit test loads is not covered',
  );
});
