import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnsavedClips } from '../src/main/unsavedClips.ts';

test('a clip counts as unsaved from the recording until it is in the library', async () => {
  const clips = createUnsavedClips();
  let saved = false;
  clips.add('raw.webm');
  void clips.whenSaved().then(() => { saved = true; });
  clips.replace('raw.webm', 'raw.mp4');
  await Promise.resolve();
  assert.equal(clips.any(), true);
  assert.equal(saved, false, 'compressing is not the end');
  clips.done('raw.mp4');
  await Promise.resolve();
  assert.equal(clips.any(), false);
  assert.equal(saved, true);
});

test('waiting covers every clip, and ends at once when there is none', async () => {
  const clips = createUnsavedClips();
  await clips.whenSaved();
  let saved = false;
  clips.add('a');
  clips.add('b');
  void clips.whenSaved().then(() => { saved = true; });
  clips.done('a');
  await Promise.resolve();
  assert.equal(saved, false);
  clips.done('b');
  await Promise.resolve();
  assert.equal(saved, true);
});

test('files that were never recordings change nothing', () => {
  const clips = createUnsavedClips();
  clips.replace('import.mov', 'import.mp4');
  clips.done('trimmed.mp4');
  assert.equal(clips.any(), false);
});

test('a crashed window does not block quitting forever', async () => {
  const clips = createUnsavedClips();
  clips.add('raw.webm');
  const waiting = clips.whenSaved();
  clips.clear();
  await waiting;
  assert.equal(clips.any(), false);
});
