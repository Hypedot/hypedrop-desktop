import test from 'node:test';
import assert from 'node:assert/strict';
import { known, unavailable } from '../bench/metrics.mjs';
import { parseOptions } from '../bench/options.mjs';
import { DIFFERENCES, findMissing, findWarnings, renderHtml, runOrder, sceneProblem, summarize } from '../bench/report.mjs';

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
  assert.deepEqual(parseOptions(['--h264'], 'D').modes, ['A', 'B', 'C', 'E', 'F']);
  assert.deepEqual(parseOptions(['--prototype', 'x.exe'], 'D').modes, ['A', 'B', 'C', 'G']);
  assert.equal(options.rounds * options.measure, 180);
  assert.throws(() => parseOptions(['--window'], 'D'), /needs a value/);
  assert.throws(() => parseOptions(['--presentmon', 'x'], 'D'), /--window/);
  assert.throws(() => parseOptions(['--what'], 'D'), /Unknown/);
  assert.match(findWarnings({ options: parseOptions(['--quick'], 'D'), environment: { displayHz: 60 }, cases: [], summary: {} })[0], /quick run/);
});

const full = () => Object.fromEntries(['systemCpu', 'systemMemory', 'recorderCpu', 'recorderMemory', 'gameFps', 'fps', 'dropped', 'rawMbPerMinute', 'exportSeconds', 'mp4MbPerMinute', 'syncOffset', 'syncDrift'].map(key => [key, known(0)]));

test('a run is complete only when every essential number is there', () => {
  const check = parseOptions(['--check'], 'D');
  const run = change => ['A', 'B', 'C'].map(mode => ({ mode, round: 1, metrics: { ...full(), ...(mode === 'B' ? change : {}) } }));
  assert.deepEqual(findMissing({ options: check, cases: run({}) }), [], '0 is a result');
  // What the first Windows check returned with exit code 0.
  const first = findMissing({ options: check, cases: run({ dropped: unavailable('No numbers'), syncOffset: unavailable('No picture'), syncDrift: unavailable('No picture') }) });
  assert.equal(first.length, 3);
  assert.equal(first[0], 'Recording: Dropped frames. No numbers');
  assert.deepEqual(findMissing({ options: check, cases: run({ systemGpu: unavailable('Driver') }) }), [], 'some drivers never report GPU use');
  assert.equal(findMissing({ options: check, cases: run({}).slice(0, 2) }).length, 1, 'a mode that never ran');
  assert.match(findMissing({ options: check, cases: [...run({}).slice(0, 2), { mode: 'C', round: 1, failed: 'It broke' }] })[0], /It broke/);
  assert.equal(findMissing({ options: { ...check, scene: false }, cases: run({ syncOffset: unavailable('Real game'), syncDrift: unavailable('Real game'), gameFps: unavailable('No PresentMon') }) }).length, 0);
});

test('a prototype needs no conversion, everything else does', () => {
  const check = parseOptions(['--check', '--prototype', 'x.exe'], 'D');
  const metrics = { ...full() };
  delete metrics.exportSeconds; delete metrics.mp4MbPerMinute;
  const list = ['A', 'B', 'C', 'G'].map(mode => ({ mode, round: 1, metrics: mode === 'G' ? metrics : full() }));
  assert.deepEqual(findMissing({ options: check, cases: list }), []);
  assert.equal(findMissing({ options: check, cases: list.map(item => ({ ...item, metrics })) }).length, 4);
});

test('the report shows playing and saving next to each other', () => {
  const set = parseOptions(['--h264'], 'D');
  const list = set.modes.map(mode => ({ mode, round: 1, metrics: { ...full(), saveFps: known(51.5), gameTime99: known(21), gameStutters: known(0.4) } }));
  const html = renderHtml({ options: set, environment, summary: summarize(list, set.modes), warnings: ['The encoder was idle'], differences: [], breakdown: {} });
  for (const text of ['Saving a clip while playing', '51.5 fps', 'Recording, H.264 test', 'Experimental, not in the app', 'The encoder was idle', 'Time per game frame']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /NaN|undefined/);
});

test('one bad round makes a full run incomplete', () => {
  const list = [1, 2, 3].flatMap(round => ['A', 'B', 'C'].map(mode => ({ mode, round, metrics: { ...full(), ...(mode === 'C' && round === 2 ? { dropped: unavailable('Hidden') } : {}) } })));
  assert.deepEqual(findMissing({ options, cases: list }), ['Replay buffer: Dropped frames. Hidden (round 2)']);
});

test('an incomplete report cannot be mistaken for a good one', () => {
  const html = missing => renderHtml({ options, environment, summary: summarize(cases, options.modes), warnings: [], differences: [], breakdown: {}, missing });
  assert.match(html(['Recording: Dropped frames. <x>']), /<title>Incomplete: [\s\S]*do not use this result[\s\S]*Dropped frames\. &lt;x&gt;/);
  assert.doesNotMatch(html([]), /Incomplete/);
});

test('the scene must be shown completely', () => {
  const good = { page: [1920, 1080, 1], shown: true, lost: false };
  assert.equal(sceneProblem(good), null);
  assert.match(sceneProblem({ ...good, page: [1920, 1032, 1] }), /1920x1032 instead of 1920x1080/);
  assert.match(sceneProblem({ ...good, page: [1536, 864, 1.25] }), /125% zoom/);
  assert.match(sceneProblem({ ...good, shown: false }), /hidden/);
  assert.match(sceneProblem({ ...good, lost: true }), /driver/);
  assert.ok(sceneProblem(undefined));
});
