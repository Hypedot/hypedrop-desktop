import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { captionFilter, captionLines, escapeDrawtext } from '../src/main/hypereelCaption.ts';
import { moveTrim } from '../src/renderer/src/lib/trimRange.ts';
import { createClosedCaptureCheck } from '../src/renderer/src/lib/broadcastHealth.ts';

/** Reads text the way ffmpeg does: one pass for the filter graph, one for the option. */
function readByFfmpeg(value) {
  const pass = (text, ends) => {
    let out = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "'") { quoted = !quoted; continue; }
      if (text[i] === '\\' && !quoted) { out += text[++i] ?? ''; continue; }
      assert.ok(quoted || !ends.includes(text[i]), `${text[i]} would end the text early`);
      out += text[i];
    }
    return out;
  };
  // The first pass only removes its own escapes, so what is left is checked again.
  return pass(pass(value, '[],;'), ':');
}

test('captions reach the picture exactly as typed', () => {
  for (const text of ["I'm dead", "Don't miss, it's over", '100% legit', 'WAIT: what, really?', 'a [b]; c', 'C:\\temp', "'''", '\\'])
    assert.equal(readByFfmpeg(escapeDrawtext(text)), text);
});

test('long captions wrap, and one very long word is split', () => {
  assert.deepEqual(captionLines('  INSANE   CLUTCH '), ['INSANE CLUTCH']);
  const lines = captionLines('THIS IS A VERY LONG CAPTION THAT USED TO RUN OFF THE PICTURE');
  assert.ok(lines.length > 1);
  assert.equal(lines.join(' '), 'THIS IS A VERY LONG CAPTION THAT USED TO RUN OFF THE PICTURE');
  const word = 'W'.repeat(60);
  assert.equal(captionLines(word).join(''), word);
  assert.ok(captionLines(word).length > 1);
});

test('no caption means no filter, and the last line stays where it was', () => {
  assert.equal(captionFilter('   '), '');
  assert.ok(captionFilter('GG').endsWith('y=h-180'));
});

test('separate arguments keep a caption with one space in one piece', () => {
  const ffmpeg = createRequire(import.meta.url)('fluent-ffmpeg');
  const filter = captionFilter('INSANE CLUTCH');
  const args = ffmpeg('in.mp4').outputOptions(...['-vf', filter], '-c:v', 'libx264').output('out.mp4')._getArguments();
  assert.equal(args[args.indexOf('-vf') + 1], filter);
});

test('any minute of a long clip can be chosen', () => {
  assert.deepEqual(moveTrim({ start: 0, end: 60 }, 'end', 200, 300, 60), { start: 140, end: 200 });
  assert.deepEqual(moveTrim({ start: 140, end: 200 }, 'start', 100, 300, 60), { start: 100, end: 160 });
  assert.deepEqual(moveTrim({ start: 140, end: 200 }, 'end', 999, 300, 60), { start: 240, end: 300 });
});

test('an ordinary trim moves one end and keeps the other', () => {
  assert.deepEqual(moveTrim({ start: 5, end: 100 }, 'end', 250, 300), { start: 5, end: 250 });
  assert.deepEqual(moveTrim({ start: 5, end: 100 }, 'start', 150, 300), { start: 99.9, end: 100 });
  assert.deepEqual(moveTrim({ start: 5, end: 100 }, 'end', 1, 300), { start: 5, end: 5.1 });
});

test('a closed window is reported, a source switch is not', () => {
  const over = { readyState: 'ended' }, running = { readyState: 'live' };
  const closed = createClosedCaptureCheck();
  assert.equal(closed(running), false);
  assert.equal(closed(over), false);
  assert.equal(closed(running), false, 'switched to another source');
  assert.equal(closed(over), false);
  assert.equal(closed(over), true);
  assert.equal(closed(undefined), false);
});
