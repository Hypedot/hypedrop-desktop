import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW_DATA } from '../src/main/oldName.ts';
import { currentNames, DB } from '../src/shared/serverNames.ts';
import { GAP, bolt, letters, markSvg, wordmarkSvg } from '../src/renderer/src/brand/outlines.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('an installed old version is replaced, not joined by a second app', () => {
  const { name, build } = JSON.parse(read('package.json'));
  assert.equal(name, 'bragbolt');
  assert.equal(build.appId, 'com.bragbolt.desktop');
  assert.equal(build.win.executableName, 'Bragbolt');
  // Windows finds the installed app by this number. It was made from the old appId and must never change.
  assert.equal(build.nsis.guid, 'baf07bec-f248-5126-a5c7-539406530ad5');
  // The app moves the data from a folder with the old name to one with this name.
  assert.equal(NEW_DATA, name);
  // The installer cuts exactly these folder names off the end.
  const folders = [...read('build/oldName.nsh').matchAll(/renameFolder "(.*)" (\d+)/g)];
  assert.equal(folders.length, 2);
  for (const [, folder, length] of folders) assert.equal(folder.length, Number(length));
});

/** Everything that may still contain the old name, and why. */
const ALLOWED = {
  'src/main/oldName.ts': 'moves the data of old versions', 'src/renderer/src/lib/oldName.ts': 'moves the data of old versions',
  'build/oldName.nsh': 'replaces old versions', 'tests/oldName.test.mjs': 'tests that move', 'tests/windows-update.mjs': 'tests that replacement',
  'tests/brand.test.mjs': 'this test', 'src/shared/serverNames.ts': 'database fields and addresses shared with old versions'
};
// The repository and the website belong to the project owner. Only he can rename them.
const ADDRESSES = /Hypedot\/hypedrop-desktop|"owner": "Hypedot"|"repo": "hypedrop-desktop"|\*\*Project Owner\*\* \(Hypedot\)/g;

test('the old name is gone', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8' })
    .split('\n').filter(file => file && !ALLOWED[file] && !/^(supabase\/|node_modules$)/.test(file) && existsSync(new URL(`../${file}`, import.meta.url)));
  assert.ok(files.length > 150);
  for (const file of files) {
    assert.doesNotMatch(file, /hype/i);
    if (/\.(png|ico|bmp|gif|jpe?g|webp|mp3|wav|mp4|webm|woff2?)$/i.test(file)) continue;
    let text = read(file).replace(ADDRESSES, '');
    // The cosmetics tests run the real database files, which use the real field name.
    if (/^tests\/cosmetics/.test(file)) text = text.replaceAll(DB.points, '');
    assert.doesNotMatch(text, /hype/i, `${file}: ${text.match(/.{0,40}hype.{0,40}/i)?.[0]}`);
  }
});

test('texts from the database show the current names', () => {
  assert.equal(currentNames('7-Day HypeDrop PRO Pass'), '7-Day Bragbolt PRO Pass');
  assert.equal(currentNames('Export with HypeTrim for 50 Hype Points'), 'Export with BoltCut for 50 Volts');
});

test('the installer waits for the window the app really opens', () => {
  const config = JSON.parse(read('package.json'));
  assert.equal(config.build.productName, 'Bragbolt');
  assert.equal(config.build.nsis.shortcutName, 'Bragbolt');
  assert.match(read('src/renderer/index.html'), /<title>Bragbolt<\/title>/);
  assert.match(read('build/installer.nsh'), /FindWindow \$R0 "Chrome_WidgetWin_1" "Bragbolt"/);
});

test('a chat or a tab about Bragbolt can still be captured', () => {
  for (const file of ['src/main/index.ts', 'src/main/clipUtilsIpc.ts']) {
    const source = read(file);
    assert.doesNotMatch(source.match(/IGNORED_WINDOW_TITLES = \[([^\]]*)\]/)[1], /bragbolt/);
    assert.match(source, /[!=]== OWN_TITLE/);
  }
});

test('the startup window and the ready card carry the current drawing', () => {
  assert.ok(read('src/main/splash.html').includes(wordmarkSvg('name')), 'run: npx electron scripts/generate-brand.cjs');
  assert.ok(read('src/main/readyToastPage.ts').includes(markSvg('mark')), 'run: npx electron scripts/generate-brand.cjs');
});

test('the name spells Bragbolt with eight closed outlines that do not run into each other', () => {
  assert.equal(letters.length, 8);
  assert.equal(bolt.length, 6);
  letters.forEach((letter, index) => {
    assert.ok(letter.o.length >= 6);
    for (const [x, y] of letter.o) assert.ok(x >= -0.2 && x <= letter.w + 0.3 && y >= -1 && y <= 10.1, `letter ${index}`);
    if (index < letters.length - 1 && !letter.kern) assert.ok(GAP > 0.5);
  });
});
