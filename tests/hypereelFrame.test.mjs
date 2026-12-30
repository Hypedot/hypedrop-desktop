import test from 'node:test';
import assert from 'node:assert/strict';
import { hypereelFrameExpressions } from '../src/main/hypereelFrame.ts';

test('centered focus keeps the classic dead-center framing', () => {
  const frame = hypereelFrameExpressions(undefined, undefined);
  assert.equal(frame.cropX, '(in_w-1080)/2');
  assert.equal(frame.cropY, '(in_h-1920)/2');
  assert.equal(frame.overlayX, '(W-w)/2');
  assert.equal(frame.overlayY, '(H-h)/2');

  const nearCenter = hypereelFrameExpressions(0.52, 0.49);
  assert.equal(nearCenter.cropX, '(in_w-1080)/2');
  assert.equal(nearCenter.cropY, '(in_h-1920)/2');
});

test('horizontal focus biases the crop toward the placed content', () => {
  const frame = hypereelFrameExpressions(0.8, undefined);
  assert.ok(frame.cropX.includes('in_w*0.800'));
  assert.ok(frame.cropX.includes('in_w-1080'));
  // Vertical stays centered when only X is biased.
  assert.equal(frame.cropY, '(in_h-1920)/2');
});

test('vertical focus biases BOTH the crop and the blur-mode overlay', () => {
  // A webcam parked low in the saved 9:16 composition must move the export
  // window down - horizontal focus alone cannot reproduce that layout.
  const frame = hypereelFrameExpressions(0.5, 0.85);
  assert.ok(frame.cropY.includes('in_h*0.850'));
  assert.ok(frame.cropY.includes('in_h-1920'));
  assert.ok(frame.overlayY.includes('H*0.850'));
  assert.ok(frame.overlayY.includes('H-h'));
  // Center-mode X and blur-mode X stay centered.
  assert.equal(frame.cropX, '(in_w-1080)/2');
  assert.equal(frame.overlayX, '(W-w)/2');
});

test('diagonal focus composes on both axes at once', () => {
  const frame = hypereelFrameExpressions(0.2, 0.2);
  assert.ok(frame.cropX.includes('in_w*0.200'));
  assert.ok(frame.cropY.includes('in_h*0.200'));
  assert.ok(frame.overlayX.includes('W*0.200'));
  assert.ok(frame.overlayY.includes('H*0.200'));
});

test('non-finite focus values fall back to centered framing', () => {
  const frame = hypereelFrameExpressions(NaN, 'junk');
  assert.equal(frame.cropX, '(in_w-1080)/2');
  assert.equal(frame.cropY, '(in_h-1920)/2');
  assert.equal(frame.overlayX, '(W-w)/2');
  assert.equal(frame.overlayY, '(H-h)/2');
});
