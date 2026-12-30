import test from 'node:test';
import assert from 'node:assert/strict';
import { known, unavailable } from '../bench/metrics.mjs';
import { parseOptions } from '../bench/options.mjs';
import { DIFFERENCES, findWarnings, renderHtml, runOrder, summarize } from '../bench/report.mjs';

const options = { ...parseOptions([], 'D'), };
const during = value => ({ systemCpu: known(value), systemGpu: unavailable('Driver <silent>'), gameFps: known(60) });
const cases = [1, 2, 3].flatMap(round => [
  { mode: 'A', round, metrics: during(10 + round) },
  { mode: 'B', round, metrics: { ...during(20 + round), dropped: known(round === 3 ? 90 : round), exportSeconds: known(30) } },
  round === 2 ? { mode: 'C', round, failed: 'It broke' } : { mode: 'C', round, metrics: { ...during(15 + round), dropped: known(0) } }
]);
const environment = { appVersion: '1.0.0', commit: 'abc', date: '2026-12-30 18:00:00', system: 'Windows', cpu: 'CPU', cores: 8, gpus: null, memoryGb: 16, display: '1920x1080', displayHz: 144, onBattery: true };

test('every mode takes every place in the order', () => {
  const order = runOrder(['A', 'B', 'C'], 3);
  for (const place of [0, 1, 2]) assert.deepEqual(order.map(round => round[place]).sort(), ['A', 'B', 'C']);
});

test('results are medians with their spread and the change from A', () => {
  const summary = summarize(cases, ['A', 'B', 'C']);
  assert.deepEqual(summary.B.systemCpu, { value: 22, low: 21, high: 23, rounds: 3, of: 3, change: 10 });
  assert.equal(summary.B.dropped.value, 2, 'one bad round does not decide the result');
  assert.equal(summary.B.dropped.high, 90, 'but it stays visible');
  assert.deepEqual([summary.C.systemCpu.rounds, summary.C.systemCpu.of], [2, 3]);
});

test('missing results are never shown as numbers', () => {
  const summary = summarize(cases, ['A', 'B', 'C']);
  assert.equal(summary.A.dropped.unavailable, 'Nothing is recorded in this mode');
  assert.equal(summary.B.systemGpu.unavailable, 'Driver <silent>');
  const failed = summarize([{ mode: 'B', round: 1, failed: 'No source' }], ['A', 'B']);
  assert.match(failed.B.fps.unavailable, /No source/);
  assert.equal(failed.B.systemCpu.change, undefined);
});

test('the report separates recording from converting and shows its limits', () => {
  const summary = summarize(cases, options.modes);
  const warnings = findWarnings({ options, environment, cases, summary });
  assert.ok(warnings.some(text => text.includes('144 Hz')) && warnings.some(text => text.includes('battery')) && warnings.some(text => text.includes('It broke')));
  const html = renderHtml({ options, environment, summary, warnings, differences: DIFFERENCES, breakdown: { B: [{ label: 'GPU process', cpu: 1, memoryMb: 100 }] } });
  assert.ok(html.indexOf('While playing') < html.indexOf('After recording: converting to MP4'));
  assert.ok(html.includes('Unavailable<small>Driver &lt;silent&gt;</small>'), 'text is escaped');
  assert.ok(html.includes('+10.0 points from A'));
  assert.doesNotMatch(html, /NaN|undefined|Infinity|<script|https?:/);
  for (const text of DIFFERENCES) assert.ok(html.includes(text.slice(0, 20).replace(/"/g, '&quot;')));
});

test('real games are marked as estimates', () => {
  const summary = summarize(cases, options.modes);
  assert.match(renderHtml({ options: { ...options, scene: false }, environment, summary, warnings: [], differences: [], breakdown: {} }), /<b>estimated<\/b>/);
});

test('options', () => {
  assert.deepEqual(options.modes, ['A', 'B', 'C']);
  assert.deepEqual(parseOptions(['--with-d', '--quick'], 'D').modes, ['A', 'B', 'C', 'D']);
  assert.equal(options.rounds * options.measure, 180);
  assert.throws(() => parseOptions(['--window'], 'D'), /needs a value/);
  assert.throws(() => parseOptions(['--presentmon', 'x'], 'D'), /--window/);
  assert.throws(() => parseOptions(['--what'], 'D'), /Unknown/);
  assert.match(findWarnings({ options: parseOptions(['--quick'], 'D'), environment: { displayHz: 60 }, cases: [], summary: {} })[0], /quick run/);
});
