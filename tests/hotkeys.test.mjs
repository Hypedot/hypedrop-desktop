import test from 'node:test';
import assert from 'node:assert/strict';
import { createHotkeys } from '../src/main/hotkeys.ts';

/** Stands in for Windows: `foreign` are keys that other programs own. */
function setup({ foreign = [], saved } = {}) {
  const held = new Map(), log = [], saves = [];
  const shortcuts = {
    register(key, run) {
      if (key === 'bad') throw new Error('invalid');
      if (foreign.includes(key) || held.has(key)) return false;
      held.set(key, run);
      return true;
    },
    unregister: key => held.delete(key)
  };
  const hotkeys = createHotkeys({ shortcuts, run: action => log.push(action), save: keys => saves.push(keys) });
  hotkeys.start(saved);
  return { hotkeys, held, log, saves, keys: () => [...held.keys()].sort() };
}

test('the marker key is only held while live', () => {
  const { hotkeys, held, log, keys } = setup();
  assert.deepEqual(keys(), ['F8', 'F9']);
  assert.equal(hotkeys.setLive(true), null);
  assert.deepEqual(keys(), ['F10', 'F8', 'F9']);
  held.get('F10')();
  assert.deepEqual(log, ['marker']);
  hotkeys.setLive(true);
  hotkeys.setLive(false);
  assert.deepEqual(keys(), ['F8', 'F9']);
});

test('every key can be changed, during a stream and before one', () => {
  const { hotkeys, keys, saves } = setup();
  assert.equal(hotkeys.change('marker', 'Ctrl+M').ok, true);
  assert.deepEqual(keys(), ['F8', 'F9'], 'choosing a key does not hold it');
  assert.deepEqual(saves, [{ record: 'F8', replay: 'F9', marker: 'Ctrl+M' }]);
  hotkeys.setLive(true);
  assert.equal(hotkeys.change('marker', 'F4').ok, true);
  assert.equal(hotkeys.change('record', 'F7').ok, true);
  assert.deepEqual(keys(), ['F4', 'F7', 'F9']);
});

test('two actions never share a key', () => {
  const { hotkeys, keys, saves } = setup();
  for (const [action, key] of [['marker', 'F8'], ['record', 'F10'], ['replay', 'F8'], ['other', 'F1'], ['marker', '']]) {
    assert.equal(hotkeys.change(action, key).ok, false, `${action} ${key}`);
  }
  assert.deepEqual(keys(), ['F8', 'F9']);
  assert.equal(saves.length, 0);
});

test('a key of another program is refused and the old one keeps working', () => {
  const { hotkeys, keys } = setup({ foreign: ['F5'] });
  for (const live of [false, true]) {
    hotkeys.setLive(live);
    for (const key of ['F5', 'bad']) assert.equal(hotkeys.change('marker', key).ok, false);
    assert.equal(hotkeys.state().marker, 'F10');
  }
  assert.deepEqual(keys(), ['F10', 'F8', 'F9']);
  assert.deepEqual(hotkeys.state().taken, []);
});

test('a marker key that is taken is reported when the stream starts', () => {
  const { hotkeys } = setup({ foreign: ['F10', 'F8'] });
  assert.deepEqual(hotkeys.state().taken, ['F8'], 'before the stream only the keys in use count');
  assert.equal(hotkeys.setLive(true), 'F10');
  assert.deepEqual(hotkeys.state().taken, ['F8', 'F10']);
  assert.equal(hotkeys.change('marker', 'F7').ok, true);
  assert.deepEqual(hotkeys.state().taken, ['F8']);
});

test('settings from an older version keep working', () => {
  assert.deepEqual(setup({ saved: { record: 'F10', replay: 'F7' } }).hotkeys.state(), { record: 'F10', replay: 'F7', marker: 'F6', taken: [] });
  assert.equal(setup({ saved: { record: 5, replay: '' } }).hotkeys.state().record, 'F8');
  assert.equal(setup({ saved: { record: 'F8', replay: 'F9', marker: 'Ctrl+K' } }).hotkeys.state().marker, 'Ctrl+K');
});
