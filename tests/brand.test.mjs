import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { GAP, bolt, letters, markSvg, wordmarkSvg } from '../src/renderer/src/brand/outlines.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the rename keeps everything a player would lose', () => {
  const config = JSON.parse(read('package.json'));
  // Clips, settings and the sign-in live in a folder with this name.
  assert.equal(config.name, 'hypedrop-desktop');
  // Windows finds the installed app by this. With another one, the old app would stay next to the new one.
  assert.equal(config.build.appId, 'com.hyped.hypedrop');
  // Updates wait for this file to close, and pinned taskbar icons point to it.
  assert.equal(config.build.win.executableName, 'HypeDrop');
  // Installed versions look for updates here.
  assert.equal(config.build.publish[0].repo, 'hypedrop-desktop');
  const main = read('src/main/index.ts');
  assert.match(main, /hypedrop-settings\.json/);
  assert.match(main, /setAsDefaultProtocolClient\('hypedrop'\)/);
});

test('players see the new name everywhere', () => {
  const config = JSON.parse(read('package.json'));
  assert.equal(config.build.productName, 'Bragbolt');
  assert.equal(config.build.nsis.shortcutName, 'Bragbolt');
  for (const file of ['src/main/index.ts', 'src/main/splash.html', 'src/main/readyToastPage.ts', 'src/renderer/index.html', 'src/renderer/src/App.tsx', 'build/license.txt'])
    assert.doesNotMatch(read(file), /HypeDrop/, file);
  // The installer waits for a window with exactly this title before it closes itself.
  assert.match(read('src/renderer/index.html'), /<title>Bragbolt<\/title>/);
  assert.match(read('build/installer.nsh'), /FindWindow \$R0 "Chrome_WidgetWin_1" "Bragbolt"/);
});

test('a chat or a tab about Bragbolt can still be captured', () => {
  for (const file of ['src/main/index.ts', 'src/main/clipUtilsIpc.ts']) {
    const source = read(file);
    assert.doesNotMatch(source.match(/IGNORED_WINDOW_TITLES = \[([^\]]*)\]/)[1], /bragbolt|hypedrop/);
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

test('Sparks, BoltCut and Volts replace the old feature names on every screen', () => {
  const files = readdirSync(new URL('../src/renderer/src', import.meta.url), { recursive: true })
    .map(file => file.replaceAll('\\', '/'))
    // Old release notes keep the names of their time.
    .filter(file => /\.tsx?$/.test(file) && !file.endsWith('releaseNotes.ts'));
  assert.ok(files.length > 50);
  for (const file of files) assert.doesNotMatch(read(`src/renderer/src/${file}`), /\b(HypeReel|HypeTrim|Hype ?Points)\b/, file);
  // The database and saved clips keep their own words for them.
  assert.match(read('src/renderer/src/clipLibraryActions.tsx'), /isHypereel/);
});
