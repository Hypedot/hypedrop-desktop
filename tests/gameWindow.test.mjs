import test from 'node:test';
import assert from 'node:assert/strict';
import { findGameWindow } from '../src/renderer/src/lib/captureSource.ts';

const windows = (...names) => [{ id: 'screen:0', name: 'Rust' }, ...names.map((name, index) => ({ id: `window:${index}`, name }))];
const pick = (keywords, ...names) => findGameWindow(windows(...names), keywords)?.name;

test('a title that only mentions the game is never picked', () => {
  assert.equal(pick(['rustclient.exe', 'rust'], 'Trustpilot account - Google Chrome'), undefined);
  assert.equal(pick(['rust'], 'Rust - Wikipedia - Google Chrome', 'Rust (programming language) — Mozilla Firefox', 'Rusty Lake'), undefined);
  assert.equal(pick(['league of legends'], 'League of Legends - Discord', 'Fantasy League chat - Discord'), undefined);
  assert.equal(pick(['minecraft'], 'Minecraft Wiki - Personal - Microsoft\u200b Edge'), undefined);
});

test('the game is found wherever it is in the list', () => {
  assert.equal(pick(['rustclient.exe', 'rust'], 'Trustpilot - Google Chrome', 'Rust'), 'Rust');
  assert.equal(pick(['minecraft'], 'Minecraft Launcher', 'Minecraft'), 'Minecraft');
});

test('real titles with versions and marks still match', () => {
  for (const [keyword, title] of [
    ['valorant', 'VALORANT  '], ['minecraft', 'Minecraft* 1.21.4'], ['rocket league', 'Rocket League (64-bit, DX11, Cooked)'],
    ['league of legends', 'League of Legends (TM) Client'], ['grand theft auto v', 'Grand Theft Auto V'], ['fivem', 'FiveM® by Cfx.re'],
    ['pubg', 'PUBG: BATTLEGROUNDS'], ['call of duty', 'Call of Duty®'], ['osu', 'osu!'], ['counter-strike', 'Counter-Strike 2']
  ]) assert.equal(pick([keyword], title), title);
});

test('process names are not searched in titles', () => {
  assert.equal(pick(['cod.exe'], 'cod.exe - Notepad', 'cod.exe'), undefined);
});
