import test from 'node:test';
import assert from 'node:assert/strict';
import { addMarker, markersWithin } from '../src/main/streamMarkers.ts';
import { clock, markMoment, moveEnd, rangeForMarker, reachOfMarker } from '../src/renderer/src/lib/highlights.ts';

const HOUR = 3600;

test('markers stay in order and exact in a four-hour stream', () => {
  let list = [];
  for (const time of [4 * HOUR - 1, 12.34, 2 * HOUR]) list = addMarker(list, time);
  assert.deepEqual(list, [{ t: 12.3 }, { t: 7200 }, { t: 14399 }]);
  assert.deepEqual(markersWithin(list, 2 * HOUR), [{ t: 12.3 }, { t: 7200 }]);
});

test('double presses, bad times and endless pressing add nothing', () => {
  const list = [{ t: 100 }];
  for (const time of [100, 101.5, 98.5, -1, NaN, Infinity, '5', null]) assert.equal(addMarker(list, time), null, String(time));
  assert.equal(addMarker(list, 102).length, 2);
  assert.equal(addMarker(Array.from({ length: 500 }, (_, index) => ({ t: index * 10 })), 99999), null);
});

test('a highlight starts before the key press and stays inside the stream', () => {
  assert.deepEqual(rangeForMarker({ t: 1000 }, 4 * HOUR), { start: 975, end: 1005 });
  assert.deepEqual(rangeForMarker({ t: 3 }, 4 * HOUR), { start: 0, end: 8 });
  assert.deepEqual(rangeForMarker({ t: 600 }, 600), { start: 575, end: 600 });
  for (const [t, duration] of [[0, 1], [0, 30], [5.2, 5], [30, 30.4]]) {
    const { start, end } = rangeForMarker({ t }, duration);
    assert.ok(start >= 0 && end <= duration && end - start >= 0.9, `${t} of ${duration}: ${start}-${end}`);
  }
});

test('the ends move within reach of the mark and never cross', () => {
  const reach = reachOfMarker({ t: 1000 }, 4 * HOUR);
  assert.deepEqual(reach, { start: 910, end: 1090 });
  const range = { start: 975, end: 1005 };
  assert.deepEqual(moveEnd(range, reach, 'start', 0), { start: 910, end: 1005 });
  assert.deepEqual(moveEnd(range, reach, 'start', 1080), { start: 1004, end: 1005 });
  assert.deepEqual(moveEnd(range, reach, 'end', 5000), { start: 975, end: 1090 });
  assert.deepEqual(moveEnd(range, reach, 'end', 10), { start: 975, end: 976 });
});

test('times are readable', () => assert.deepEqual([0, 65, 3723, 14399.9].map(clock), ['0:00', '1:05', '1:02:03', '3:59:59']));

test('pressing the key tells the streamer what happened', async () => {
  const press = async (options, mark = async () => ({ ok: true, count: 1 })) => {
    const said = [];
    await markMoment({ startedAt: 1000, now: 66000, mark, onMarked: text => said.push(text), onProblem: text => said.push(`! ${text}`), ...options });
    return said;
  };
  assert.deepEqual(await press({}), ['Moment marked at 1:05']);
  assert.match((await press({ startedAt: null }))[0], /^! This stream is not being recorded/);
  assert.deepEqual(await press({}, async () => ({ ok: false, count: 1 })), [], 'a double press is silent');
  assert.match((await press({}, async () => { throw new Error('gone'); }))[0], /^! .*still running/);
});
