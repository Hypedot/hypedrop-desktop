import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPushToTalk } from '../src/renderer/src/lib/pushToTalk.ts';
import { microphoneProblem } from '../src/renderer/src/lib/microphoneProblem.ts';

const key = (type, code) => Object.assign(new Event(type), { code });

test('push to talk closes the microphone when the window loses focus with the key down', () => {
  const target = new EventTarget();
  let open = true;
  const stop = bindPushToTalk(target, 'KeyV', pressed => { open = pressed; });
  assert.equal(open, false, 'closed until the key is held');
  target.dispatchEvent(key('keydown', 'KeyB'));
  assert.equal(open, false);
  target.dispatchEvent(key('keydown', 'KeyV'));
  assert.equal(open, true);
  target.dispatchEvent(new Event('blur'));
  assert.equal(open, false);
  target.dispatchEvent(key('keydown', 'KeyV'));
  target.dispatchEvent(key('keyup', 'KeyV'));
  assert.equal(open, false);
  stop();
  target.dispatchEvent(key('keydown', 'KeyV'));
  assert.equal(open, false, 'stops listening');
});

const settings = (microphoneDeviceId = 'default', microphone = true) => ({ microphoneDeviceId, enabledSources: { microphone } });
const error = name => ({ name });

test('a missing microphone is reported only to players who expect one', () => {
  assert.equal(microphoneProblem(settings(), error('NotFoundError'), false), null);
  assert.match(microphoneProblem(settings(), error('NotFoundError'), true), /No microphone was found/);
  assert.match(microphoneProblem(settings('usb-1'), error('OverconstrainedError'), false), /The microphone you chose was not found/);
  assert.equal(microphoneProblem(settings('usb-1', false), error('NotFoundError'), true), null, 'switched off on purpose');
});

test('a blocked or busy microphone says which', () => {
  assert.match(microphoneProblem(settings(), error('NotAllowedError'), false), /blocking/);
  assert.match(microphoneProblem(settings(), error('NotReadableError'), false), /another program/);
});
