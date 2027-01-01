import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createQuitGuard } from '../src/main/quitGuard.ts';
import { createUnsavedClips } from '../src/main/unsavedClips.ts';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));

/** The guard wired to real clip tracking the way the main process does it, with scripted answers. */
function app(state = {}) {
  const clips = createUnsavedClips();
  const world = { recording: false, live: false, ...state, clips, answers: [], asked: [], quits: 0, stayed: 0, failures: 0, reviews: 0 };
  world.guard = createQuitGuard({
    state: () => ({ recording: world.recording, live: world.live, saving: world.recording ? clips.saving() : clips.pending(), undecided: !!world.undecided, attention: clips.hasAttention(), attentionPaths: clips.attentionPaths() }),
    ask: question => {
      world.asked.push(question);
      assert.ok(world.answers.length, `unexpected question: ${question.title}`);
      return question.buttons.indexOf(world.answers.shift());
    },
    whenSaved: options => clips.whenSaved(options),
    // app.quit() comes straight back to before-quit.
    quit: () => { assert.equal(world.guard.mayQuit(), true); world.quits++; },
    onStay: () => { world.stayed++; },
    onReviewRecording: () => { world.reviews++; },
    onSaveFailed: () => { world.failures++; }
  });
  world.tryQuit = (...answers) => { world.answers.push(...answers); return world.guard.mayQuit(); };
  return world;
}

const titles = world => world.asked.map(question => question.title);

test('nothing to lose quits without a question', () => {
  assert.equal(app().tryQuit(), true);
});

test('recording or streaming alone keeps the existing warning', () => {
  for (const state of [{ recording: true }, { live: true }]) {
    const world = app(state);
    if (state.recording) world.clips.add('active', { recording: true });
    assert.equal(world.tryQuit('Cancel'), false);
    assert.equal(world.tryQuit('Quit'), true);
    assert.deepEqual(titles(world), ['Streaming/Recording Active', 'Streaming/Recording Active']);
    assert.equal(world.stayed, 1);
  }
});

test('saving while recording or streaming asks once, and covers both', async () => {
  for (const state of [{ recording: true }, { live: true }]) {
    const world = app(state);
    if (state.recording) world.clips.add('active', { recording: true });
    world.clips.add('earlier');
    assert.equal(world.tryQuit('Finish saving, then quit'), false);
    assert.match(world.asked[0].message, state.live ? /stream ends/ : /current recording is not saved/);
    assert.equal(world.quits, 0);
    world.clips.done('earlier');
    await settle();
    assert.equal(world.quits, 1, 'the running recording is not waited for');
    assert.equal(world.asked.length, 1);
  }
});

test('each answer to the saving question', async () => {
  const world = app();
  world.clips.add('a');
  assert.equal(world.tryQuit('Cancel'), false);
  assert.equal(world.stayed, 1);
  assert.equal(world.tryQuit('Quit now'), true);
  world.guard.cancelApproved();
  assert.equal(world.tryQuit('Finish saving, then quit'), false);
  world.clips.done('a');
  await settle();
  assert.equal(world.quits, 1);
});

test('quitting again while waiting offers to quit now', async () => {
  const world = app();
  world.clips.add('a');
  world.tryQuit('Finish saving, then quit');
  assert.equal(world.tryQuit('Keep waiting'), false);
  assert.equal(world.tryQuit('Keep waiting'), false);
  assert.equal(world.tryQuit('Quit now'), true);
  assert.deepEqual(titles(world).slice(1), Array(3).fill('Still saving your clip'));
  assert.equal(world.stayed, 0);
});

test('a failed save keeps the app open', async () => {
  const world = app();
  world.clips.add('a');
  world.tryQuit('Finish saving, then quit');
  world.clips.failed('a');
  await settle();
  assert.deepEqual([world.quits, world.failures, world.stayed], [0, 1, 1]);
  assert.equal(world.tryQuit(), true, 'the next request quits, the failure has been reported');
});

test('a recording stopped during the wait is saved before quitting', async () => {
  const world = app({ recording: true });
  world.clips.add('active', { recording: true });
  world.clips.add('earlier');
  world.tryQuit('Finish saving, then quit');
  // Stopped, but its file is not closed yet.
  world.recording = false;
  world.clips.done('earlier');
  await settle();
  assert.equal(world.quits, 0);
  world.clips.finishing('active');
  world.clips.done('active');
  await settle();
  assert.equal(world.quits, 1);
});

test('a recording that has just stopped still counts as unsaved', () => {
  const world = app();
  world.clips.add('active', { recording: true });
  assert.equal(world.tryQuit('Cancel'), false);
  assert.equal(world.asked[0].title, 'Your clip is still being saved');
});

test('starting something new calls off the waiting quit', async () => {
  const world = app();
  world.clips.add('a');
  world.tryQuit('Finish saving, then quit');
  world.guard.activityStarted();
  world.recording = true;
  world.clips.done('a');
  await settle();
  assert.deepEqual([world.quits, world.stayed], [0, 1]);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.equal(world.asked.at(-1).title, 'Streaming/Recording Active');
});

test('the uninstaller starts only when the app really quits', () => {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  const handler = main.slice(main.indexOf("ipcMain.handle('app:uninstall'"), main.indexOf("app.on('open-url'"));
  assert.doesNotMatch(handler, /spawn\(/);
  assert.match(main, /app\.on\('will-quit'[\s\S]{0,400}spawn\(uninstallerPath/);
  assert.match(main, /onStay: \(\) => \{[\s\S]{0,160}pendingUninstaller = null;/);
});

test('finishing another save still asks about the stream recording', async () => {
  for (const [answer, quits, reviews] of [['Cancel', 0, 1], ['Quit', 1, 0]]) {
    const world = app({ undecided: true });
    world.clips.add('a');
    assert.equal(world.tryQuit('Finish saving, then quit'), false);
    assert.match(world.asked[0].message, /also not been saved or discarded/);
    world.answers.push(answer);
    world.clips.done('a');
    await settle();
    assert.deepEqual([world.quits, world.reviews, world.answers.length], [quits, reviews, 0]);
    assert.equal(world.asked.at(-1).title, 'Stream recording not saved');
  }
});

test('an unsaved stream recording does not add a second dialog to the recording warning', () => {
  const world = app({ recording: true, undecided: true });
  world.clips.add('active', { recording: true });
  assert.equal(world.tryQuit('Quit'), true);
  assert.deepEqual(titles(world), ['Streaming/Recording Active']);
});


test('new activity cancels an approved quit', () => {
  const world = app({ live: true });
  assert.equal(world.tryQuit('Quit'), true);
  world.guard.activityStarted();
  assert.equal(world.stayed, 1);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.equal(titles(world).at(-1), 'Streaming/Recording Active');
});

test('recovered footage warns on every quit until resolved', () => {
  const world = app();
  world.clips.add('C:/Temp/recovered.webm');
  world.clips.failed('C:/Temp/recovered.webm', true);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.equal(world.tryQuit('Cancel'), false);
  assert.deepEqual(titles(world), ['Recovered recording needs attention', 'Recovered recording needs attention']);
  assert.match(world.asked[0].message, /C:\/Temp\/recovered\.webm/);
  world.clips.done('C:/Temp/recovered.webm');
  assert.equal(world.tryQuit(), true);
});

test('window close and update wait are tied to finalizing/activity state', () => {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  assert.match(main, /mainWindow\.on\('close'[\s\S]{0,160}!quitFinalizing/);
  assert.match(main, /function noteActivityStarted\(\) \{[\s\S]{0,220}pendingUpdateInstall = null;[\s\S]{0,220}cancelLiveQuitDelay\(\)/);
  assert.match(main, /hasUndecidedLiveRecording\(\) \|\| unsavedClips\.hasAttention\(\)/);
});


test('Keep waiting during live shutdown does not cancel approved quit', () => {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  const block = main.slice(main.indexOf("if (quitApproved && liveQuitFinish)"), main.indexOf("if (quitApproved || isQuittingForUpdate)"));
  assert.match(block, /response === 0[\s\S]{0,260}event\.preventDefault\(\);\s*return;/);
  assert.doesNotMatch(block, /cancelApproved/);
});

test('restart to update explains failed-save and recovered-recording blocks', () => {
  const main = fs.readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  assert.match(main, /Restart to update is not ready/);
  assert.match(main, /Restart to update cancelled/);
  assert.match(main, /clip could not be saved, so Bragbolt did not restart to update/);
  assert.match(main, /attentionPaths\(\)\.join/);
});
