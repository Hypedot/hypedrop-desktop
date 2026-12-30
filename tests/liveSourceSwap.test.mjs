import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveSwapQueue, swapLiveCaptureSource } from '../src/renderer/src/lib/liveSourceSwap.ts';

function fakeTrack(kind = 'video') {
  return { kind, stopped: false, stop() { this.stopped = true; } };
}

function fakeStream(tracks) {
  const list = [...tracks];
  return {
    _tracks: list,
    mutations: [],
    getVideoTracks: () => list.filter(t => t.kind === 'video'),
    getAudioTracks: () => list.filter(t => t.kind === 'audio'),
    getTracks: () => list,
    removeTrack(track) {
      this.mutations.push('remove');
      const i = list.indexOf(track);
      if (i >= 0) list.splice(i, 1);
    },
    addTrack(track) {
      this.mutations.push('add');
      if (!list.includes(track)) list.push(track);
    }
  };
}

function fakePeer() {
  const sender = {
    track: fakeTrack('video'),
    replacedWith: null,
    async replaceTrack(track) { this.replacedWith = track; this.track = track; }
  };
  return { sender, peer: { getSenders: () => [sender] } };
}

const baseOptions = {
  sourceId: 'window:9',
  width: 1920,
  height: 1080,
  fps: 60,
  audio: true
};

test('composited broadcast: new picture goes to the compositor, program/WebRTC tracks untouched', async () => {
  const oldVideo = fakeTrack('video');
  const oldAudio = fakeTrack('audio');
  const previousCapture = fakeStream([oldVideo, oldAudio]);
  const canvasTrack = fakeTrack('video');
  // The stream an active MediaRecorder would be recording: canvas track + mix.
  const recordedStream = fakeStream([canvasTrack, fakeTrack('audio')]);
  const { sender, peer } = fakePeer();
  sender.track = canvasTrack; // senders carry the canvas track

  const attached = [];
  const mixerCalls = [];
  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);

  const result = await swapLiveCaptureSource({
    ...baseOptions,
    compositor: { attachScreen: stream => attached.push(stream) },
    mixer: { stream: recordedStream, setCaptureStream: stream => mixerCalls.push(stream) },
    peers: [peer],
    previousCapture,
    capture: async () => ({ stream: newStream })
  });

  assert.equal(result, newStream);
  assert.deepEqual(attached, [newStream]);
  assert.deepEqual(mixerCalls, [newStream]);
  // The canvas track must NOT be replaced on senders or stopped.
  assert.equal(sender.replacedWith, null);
  assert.equal(canvasTrack.stopped, false);
  // The recorded stream's track set must not change.
  assert.deepEqual(recordedStream.mutations, []);
  assert.deepEqual(recordedStream.getVideoTracks(), [canvasTrack]);
  // The outgoing capture is released.
  assert.equal(oldVideo.stopped, true);
  assert.equal(oldAudio.stopped, true);
});

test('raw broadcast: senders follow the new video track while the recorded stream keeps its track set', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  // In raw mode the program stream IS the mixer stream, whose video track is
  // the previous capture's track - the same object a MediaRecorder records.
  const recordedStream = fakeStream([oldVideo, fakeTrack('audio')]);
  const { sender, peer } = fakePeer();
  sender.track = oldVideo;

  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);
  const mixerCalls = [];

  await swapLiveCaptureSource({
    ...baseOptions,
    compositor: null,
    mixer: { stream: recordedStream, setCaptureStream: stream => mixerCalls.push(stream) },
    peers: [peer],
    previousCapture,
    capture: async () => ({ stream: newStream })
  });

  assert.deepEqual(mixerCalls, [newStream]);
  assert.equal(sender.replacedWith, newVideo);
  // Recording continuity: the MediaRecorder's stream track SET is never
  // mutated (the old track ends, but membership - and the file - stays valid).
  assert.deepEqual(recordedStream.mutations, []);
  assert.deepEqual(recordedStream.getVideoTracks(), [oldVideo]);
  assert.equal(oldVideo.stopped, true);
});

test('raw broadcast without a mixer still swaps senders without touching any stream', async () => {
  const recordedVideo = fakeTrack('video');
  const recordedStream = fakeStream([recordedVideo, fakeTrack('audio')]);
  const { sender, peer } = fakePeer();
  sender.track = recordedVideo;

  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo]);

  await swapLiveCaptureSource({
    ...baseOptions,
    compositor: null,
    mixer: { stream: recordedStream },
    peers: [peer],
    previousCapture: null,
    capture: async () => ({ stream: newStream })
  });

  assert.equal(sender.replacedWith, newVideo);
  assert.deepEqual(recordedStream.mutations, []);
});

test('stable feed (compositor or passthrough): recorded track stays live across the swap', async () => {
  // MediaRecorder binds the program stream's track set at start(). With a
  // stable canvas track that set never changes, so the recording keeps
  // receiving live frames after every source switch.
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const stableTrack = fakeTrack('video'); // the canvas track inside programStream
  const recordedStream = fakeStream([stableTrack, fakeTrack('audio')]);
  const { sender, peer } = fakePeer();
  sender.track = stableTrack;

  const attached = [];
  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);

  await swapLiveCaptureSource({
    ...baseOptions,
    // A passthrough satisfies the same { attachScreen } surface as the
    // compositor, so this path covers both stable-feed variants.
    compositor: { attachScreen: stream => attached.push(stream) },
    mixer: { stream: recordedStream, setCaptureStream: () => {} },
    peers: [peer],
    previousCapture,
    capture: async () => ({ stream: newStream })
  });

  assert.deepEqual(attached, [newStream]);
  // The track MediaRecorder holds is untouched and still running.
  assert.equal(stableTrack.stopped, false);
  assert.deepEqual(recordedStream.getVideoTracks(), [stableTrack]);
  assert.deepEqual(recordedStream.mutations, []);
  // Senders keep the stable track - no replaceTrack needed.
  assert.equal(sender.replacedWith, null);
  // Only the old capture's own tracks are released.
  assert.equal(oldVideo.stopped, true);
});

test('degraded raw fallback: existing viewers swap, new viewers get current source, recording limits are explicit', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  // The program/recorded stream's video track IS the previous capture's.
  const recordedStream = fakeStream([oldVideo, fakeTrack('audio')]);
  const { sender, peer } = fakePeer();
  sender.track = oldVideo;

  const programVideoTracks = [];
  let recordingWarnings = 0;
  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);

  await swapLiveCaptureSource({
    ...baseOptions,
    compositor: null,
    mixer: { stream: recordedStream, setCaptureStream: () => {} },
    peers: [peer],
    previousCapture,
    capture: async () => ({ stream: newStream }),
    onProgramVideoTrack: track => programVideoTracks.push(track),
    onRecordingLimited: () => { recordingWarnings += 1; }
  });

  // Existing connected viewer follows via replaceTrack.
  assert.equal(sender.replacedWith, newVideo);
  // Caller is told the new program video track so viewers joining AFTER the
  // swap bind to the current source (liveStreamRef rebuild).
  assert.deepEqual(programVideoTracks, [newVideo]);
  // Simulate a viewer joining after the swap: the peer-setup path adds the
  // tracks of the rebuilt program stream, which now carries newVideo.
  const lateSender = { track: null, async replaceTrack(track) { this.track = track; } };
  const rebuiltProgram = fakeStream([programVideoTracks[0], fakeTrack('audio')]);
  rebuiltProgram.getTracks().forEach(track => { if (track.kind === 'video') lateSender.track = track; });
  assert.equal(lateSender.track, newVideo);
  // Recording limitation is surfaced explicitly, not silently frozen.
  assert.equal(recordingWarnings, 1);
  // The MediaRecorder's stream track set is never mutated.
  assert.deepEqual(recordedStream.mutations, []);
  assert.deepEqual(recordedStream.getVideoTracks(), [oldVideo]);
});

test('stable feed path never fires the degraded-mode callbacks', async () => {
  let programTrackCalls = 0;
  let recordingWarnings = 0;
  const newStream = fakeStream([fakeTrack('video')]);
  await swapLiveCaptureSource({
    ...baseOptions,
    compositor: { attachScreen: () => {} },
    previousCapture: null,
    capture: async () => ({ stream: newStream }),
    onProgramVideoTrack: () => { programTrackCalls += 1; },
    onRecordingLimited: () => { recordingWarnings += 1; }
  });
  assert.equal(programTrackCalls, 0);
  assert.equal(recordingWarnings, 0);
});

test('missing game audio surfaces a warning but still swaps', async () => {
  let warned = 0;
  const newStream = fakeStream([fakeTrack('video')]);
  const result = await swapLiveCaptureSource({
    ...baseOptions,
    capture: async () => ({ stream: newStream, audioMissing: true }),
    onAudioMissing: () => { warned += 1; }
  });
  assert.equal(result, newStream);
  assert.equal(warned, 1);
});

test('capture failure propagates and leaves the old capture running', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo]);
  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions,
    previousCapture,
    capture: async () => { throw new Error('window closed'); }
  }), /window closed/);
  assert.equal(oldVideo.stopped, false);
});

test('shouldApply=false before capture: no capture is opened at all', async () => {
  let captureCalls = 0;
  const result = await swapLiveCaptureSource({
    ...baseOptions,
    shouldApply: () => false,
    capture: async () => { captureCalls += 1; return { stream: fakeStream([fakeTrack('video')]) }; }
  });
  assert.equal(result, null);
  assert.equal(captureCalls, 0);
});

test('shouldApply flips during capture: fresh stream is stopped, old capture and program feed untouched', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo]);
  const attached = [];
  let apply = true;
  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);

  const result = await swapLiveCaptureSource({
    ...baseOptions,
    compositor: { attachScreen: stream => attached.push(stream) },
    previousCapture,
    shouldApply: () => apply,
    capture: async () => {
      apply = false; // broadcast ended / newer swap won while opening
      return { stream: newStream };
    }
  });

  assert.equal(result, null);
  assert.deepEqual(attached, []);          // program feed never saw the new source
  assert.equal(newVideo.stopped, true);    // abandoned capture released
  assert.equal(newStream.getTracks()[1].stopped, true);
  assert.equal(oldVideo.stopped, false);   // previous working source preserved
});

test('swap queue: swaps run one at a time and only the newest queued pick applies', async () => {
  const queue = createLiveSwapQueue();
  const order = [];
  const makeTask = (name, ms) => async isCurrent => {
    await new Promise(r => setTimeout(r, ms));
    if (!isCurrent()) { order.push(`${name}:stale`); return null; }
    order.push(`${name}:applied`);
    return name;
  };
  // A completes alone first.
  assert.equal(await queue.enqueue(makeTask('A', 20)), 'A');
  // B and C are picked back-to-back while the queue is idle: B is superseded
  // by C before its turn, so only C may touch the program feed.
  const b = queue.enqueue(makeTask('B', 1));
  const c = queue.enqueue(makeTask('C', 1));
  const [rb, rc] = await Promise.all([b, c]);
  assert.equal(rb, null);
  assert.equal(rc, 'C');
  // B's task is skipped entirely (the queue resolves it null without running
  // it), so only A and C ever touch the order log.
  assert.deepEqual(order, ['A:applied', 'C:applied']);
});

test('swap queue: a newer pick aborts an in-flight swap via isCurrent', async () => {
  const queue = createLiveSwapQueue();
  let aFinished = false;
  const a = queue.enqueue(async isCurrent => {
    await new Promise(r => setTimeout(r, 20));
    aFinished = true;
    return isCurrent() ? 'A' : null;
  });
  await new Promise(r => setTimeout(r, 5));
  const b = queue.enqueue(async isCurrent => (isCurrent() ? 'B' : null));
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(aFinished, true); // task still ran to its checkpoint
  assert.equal(ra, null);        // but it could not apply
  assert.equal(rb, 'B');
});

test('swap queue: invalidate aborts queued and in-flight swaps', async () => {
  const queue = createLiveSwapQueue();
  const a = queue.enqueue(async isCurrent => (isCurrent() ? 'A' : null));
  const b = queue.enqueue(async isCurrent => (isCurrent() ? 'B' : null));
  queue.invalidate();
  assert.equal(await a, null);
  assert.equal(await b, null);
  // The queue still works for the next broadcast's swaps.
  assert.equal(await queue.enqueue(async isCurrent => (isCurrent() ? 'C' : null)), 'C');
});

test('swap queue: a rejected swap does not wedge later swaps', async () => {
  const queue = createLiveSwapQueue();
  const bad = queue.enqueue(async () => { throw new Error('capture failed'); });
  // Let the failing swap run to completion before queueing the next pick;
  // otherwise the newer pick would (correctly) supersede it before it runs.
  await new Promise(r => setTimeout(r, 0));
  const good = queue.enqueue(async isCurrent => (isCurrent() ? 'ok' : null));
  await assert.rejects(bad, /capture failed/);
  assert.equal(await good, 'ok');
});

// ---------------------------------------------------------------------------
// Degraded raw-fallback sender replacement: rollback & consistency
// ---------------------------------------------------------------------------

function gatedVideoSender(track) {
  return {
    track,
    calls: [],
    hold: null, // when set, the NEXT replaceTrack awaits this deferred
    async replaceTrack(t) {
      this.calls.push(t);
      if (this.hold) {
        const gate = this.hold;
        this.hold = null;
        await gate.promise;
      }
      this.track = t;
    }
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test('fallback: broadcast ending mid-replaceTrack restores senders and keeps the confirmed capture', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const s1 = gatedVideoSender(oldVideo);
  const s2 = gatedVideoSender(oldVideo);
  const peers = [{ getSenders: () => [s1, s2] }];

  const gate = deferred();
  s1.hold = gate;
  let apply = true;
  const newVideo = fakeTrack('video');
  const newAudio = fakeTrack('audio');
  const newStream = fakeStream([newVideo, newAudio]);
  const programTracks = [];

  const pending = swapLiveCaptureSource({
    ...baseOptions,
    compositor: null,
    peers,
    previousCapture,
    shouldApply: () => apply,
    capture: async () => ({ stream: newStream }),
    onProgramVideoTrack: t => programTracks.push(t)
  });

  // Wait until the first sender is inside its awaited replaceTrack, then end
  // the broadcast (apply -> false) and let the await resolve.
  await new Promise(r => setTimeout(r, 0));
  apply = false;
  gate.resolve();
  const result = await pending;

  assert.equal(result, null);
  // The moved sender was rolled back onto the still-live previous track.
  assert.equal(s1.track, oldVideo);
  assert.deepEqual(s1.calls, [newVideo, oldVideo]);
  // The untouched sender still points at the confirmed capture's track.
  assert.equal(s2.track, oldVideo);
  // Nothing was stopped that viewers still need; the abandoned capture is released.
  assert.equal(oldVideo.stopped, false);
  assert.equal(newVideo.stopped, true);
  assert.equal(newAudio.stopped, true);
  // The program stream was never repointed.
  assert.deepEqual(programTracks, []);
});

test('fallback: a sender rejecting after another switched rolls back and throws', async () => {
  const oldVideo = fakeTrack('video');
  const oldAudio = fakeTrack('audio');
  const previousCapture = fakeStream([oldVideo, oldAudio]);
  const s1 = gatedVideoSender(oldVideo);
  const s2 = {
    track: oldVideo,
    calls: [],
    async replaceTrack(t) { this.calls.push(t); throw new Error('peer gone'); }
  };
  const peers = [{ getSenders: () => [s1, s2] }];

  const newVideo = fakeTrack('video');
  const newAudio = fakeTrack('audio');
  const newStream = fakeStream([newVideo, newAudio]);
  const programTracks = [];

  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions,
    compositor: null,
    peers,
    previousCapture,
    capture: async () => ({ stream: newStream }),
    onProgramVideoTrack: t => programTracks.push(t)
  }), /peer gone/);

  // s1 had already switched to the new track; it must be restored.
  assert.equal(s1.track, oldVideo);
  assert.deepEqual(s1.calls, [newVideo, oldVideo]);
  // The failed sender keeps its old track (replaceTrack threw before applying).
  assert.equal(s2.track, oldVideo);
  // Confirmed capture survives; abandoned capture is fully released.
  assert.equal(oldVideo.stopped, false);
  assert.equal(oldAudio.stopped, false);
  assert.equal(newVideo.stopped, true);
  assert.equal(newAudio.stopped, true);
  assert.deepEqual(programTracks, []);
});

test('fallback: rapid A -> B -> C through the queue converges on C with no stopped tracks', async () => {
  const queue = createLiveSwapQueue();
  const trackA = fakeTrack('video');
  const audioA = fakeTrack('audio');
  let confirmed = fakeStream([trackA, audioA]); // liveCaptureRef stand-in

  const s1 = gatedVideoSender(trackA);
  const s2 = gatedVideoSender(trackA);
  const peers = [{ getSenders: () => [s1, s2] }];

  const trackB = fakeTrack('video');
  const streamB = fakeStream([trackB, fakeTrack('audio')]);
  const trackC = fakeTrack('video');
  const streamC = fakeStream([trackC, fakeTrack('audio')]);

  const swapTask = stream => async isCurrent => {
    const result = await swapLiveCaptureSource({
      ...baseOptions,
      sourceId: stream === streamB ? 'B' : 'C',
      compositor: null,
      peers,
      previousCapture: confirmed,
      capture: async () => ({ stream }),
      shouldApply: isCurrent
    });
    if (result) confirmed = result; // mirrors captureActions' success-only commit
    return result;
  };

  // B starts and parks inside s1's awaited replaceTrack.
  const gate = deferred();
  s1.hold = gate;
  const b = queue.enqueue(swapTask(streamB));
  await new Promise(r => setTimeout(r, 0));

  // C is picked while B is still mid-swap: B is superseded.
  const c = queue.enqueue(swapTask(streamC));
  gate.resolve();
  const [rb, rc] = await Promise.all([b, c]);

  assert.equal(rb, null);  // B aborted mid-replacement
  assert.equal(rc, streamC);
  assert.equal(confirmed, streamC);
  // Every sender ended on C's track; A and B's tracks are both released.
  assert.equal(s1.track, trackC);
  assert.equal(s2.track, trackC);
  assert.equal(trackA.stopped, true);
  assert.equal(audioA.stopped, true);
  assert.equal(trackB.stopped, true);
  assert.equal(streamB.getTracks()[1].stopped, true);
  assert.equal(trackC.stopped, false);
});

test('fallback: a failed swap leaves state consistent so the next swap succeeds', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const s1 = gatedVideoSender(oldVideo);
  const failing = {
    track: oldVideo,
    calls: 0,
    async replaceTrack() { this.calls += 1; throw new Error('transient'); }
  };
  const peers = [{ getSenders: () => [s1, failing] }];

  const badVideo = fakeTrack('video');
  const badStream = fakeStream([badVideo, fakeTrack('audio')]);
  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    capture: async () => ({ stream: badStream })
  }), /transient/);
  assert.equal(s1.track, oldVideo);       // rolled back
  assert.equal(oldVideo.stopped, false);  // confirmed capture untouched

  // The very next pick goes through the same queue path end-to-end.
  const goodVideo = fakeTrack('video');
  const goodStream = fakeStream([goodVideo, fakeTrack('audio')]);
  failing.replaceTrack = async function (t) { this.track = t; };
  const result = await swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    capture: async () => ({ stream: goodStream })
  });
  assert.equal(result, goodStream);
  assert.equal(s1.track, goodVideo);
  assert.equal(failing.track, goodVideo);
  assert.equal(oldVideo.stopped, true);   // previous capture released on success
  assert.equal(goodVideo.stopped, false);
});

// ---------------------------------------------------------------------------
// Mixer (game-audio) failures mid-swap
// ---------------------------------------------------------------------------

test('fallback: mixer throwing after senders switched rolls them back and propagates', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const s1 = gatedVideoSender(oldVideo);
  const s2 = gatedVideoSender(oldVideo);
  const peers = [{ getSenders: () => [s1, s2] }];

  const newVideo = fakeTrack('video');
  const newAudio = fakeTrack('audio');
  const newStream = fakeStream([newVideo, newAudio]);
  const mixerCalls = [];
  const mixer = {
    setCaptureStream(stream) {
      mixerCalls.push(stream);
      if (stream === newStream) throw new Error('AudioContext closed');
    }
  };
  const programTracks = [];

  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    mixer, capture: async () => ({ stream: newStream }),
    onProgramVideoTrack: t => programTracks.push(t)
  }), /AudioContext closed/);

  // Both senders restored; confirmed capture alive; abandoned stream released.
  assert.equal(s1.track, oldVideo);
  assert.equal(s2.track, oldVideo);
  assert.equal(oldVideo.stopped, false);
  assert.equal(newVideo.stopped, true);
  assert.equal(newAudio.stopped, true);
  // The mixer was pointed back at the confirmed capture after the failure.
  assert.equal(mixerCalls.at(-1), previousCapture);
  assert.deepEqual(programTracks, []);
});

test('fallback: partial rollback failure is surfaced explicitly in the error', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const s1 = gatedVideoSender(oldVideo);
  // s2 accepts the new track but refuses to go back - a dead-peer stand-in.
  const s2 = {
    track: oldVideo,
    async replaceTrack(t) {
      if (t === oldVideo) throw new Error('peer closed');
      this.track = t;
    }
  };
  const peers = [{ getSenders: () => [s1, s2] }];

  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);
  const mixer = { setCaptureStream: stream => { if (stream === newStream) throw new Error('mixer dead'); } };

  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    mixer, capture: async () => ({ stream: newStream })
  }), /1 viewer sender\(s\) could not be restored/);

  // The restorable sender is back on the confirmed track; the unrestorable
  // one is left on the (now stopped) new track - treated as a closed peer.
  assert.equal(s1.track, oldVideo);
  assert.equal(s2.track, newVideo);
  assert.equal(oldVideo.stopped, false);
  assert.equal(newVideo.stopped, true);
});

test('fallback: a successful switch works after a mixer-failed swap', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const s1 = gatedVideoSender(oldVideo);
  const peers = [{ getSenders: () => [s1] }];
  let mixerBroken = true;
  const mixer = {
    setCaptureStream(stream) {
      if (mixerBroken && stream !== previousCapture) throw new Error('mixer dead');
    }
  };

  const badVideo = fakeTrack('video');
  const badStream = fakeStream([badVideo, fakeTrack('audio')]);
  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    mixer, capture: async () => ({ stream: badStream })
  }), /mixer dead/);
  assert.equal(s1.track, oldVideo);
  assert.equal(oldVideo.stopped, false);

  mixerBroken = false;
  const goodVideo = fakeTrack('video');
  const goodStream = fakeStream([goodVideo, fakeTrack('audio')]);
  const result = await swapLiveCaptureSource({
    ...baseOptions, compositor: null, peers, previousCapture,
    mixer, capture: async () => ({ stream: goodStream })
  });
  assert.equal(result, goodStream);
  assert.equal(s1.track, goodVideo);
  assert.equal(oldVideo.stopped, true);
  assert.equal(goodVideo.stopped, false);
});

test('compositor path: mixer failure happens before attachScreen and releases the capture', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const attached = [];
  const newVideo = fakeTrack('video');
  const newStream = fakeStream([newVideo, fakeTrack('audio')]);
  const mixerCalls = [];
  const mixer = {
    setCaptureStream(stream) {
      mixerCalls.push(stream);
      throw new Error('AudioContext closed');
    }
  };

  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions,
    compositor: { attachScreen: stream => attached.push(stream) },
    mixer, previousCapture,
    capture: async () => ({ stream: newStream })
  }), /AudioContext closed/);

  // Program feed never saw the new source; old capture preserved; new released.
  assert.deepEqual(attached, []);
  assert.equal(oldVideo.stopped, false);
  assert.equal(newVideo.stopped, true);
});

test('cancelled raw switch releases the new capture without touching the mixer', async () => {
  const oldVideo = fakeTrack('video');
  const previousCapture = fakeStream([oldVideo, fakeTrack('audio')]);
  const newVideo = fakeTrack('video');
  const newAudio = fakeTrack('audio');
  const sender = gatedVideoSender(oldVideo);
  let current = true;
  const replace = sender.replaceTrack.bind(sender);
  sender.replaceTrack = async track => {
    await replace(track);
    if (track === newVideo) current = false;
  };
  const result = await swapLiveCaptureSource({
    ...baseOptions, compositor: null, previousCapture,
    peers: [{ getSenders: () => [sender] }], shouldApply: () => current,
    mixer: { setCaptureStream() { throw new Error('closed audio context'); } },
    capture: async () => ({ stream: fakeStream([newVideo, newAudio]) })
  });
  assert.equal(result, null);
  assert.equal(sender.track, oldVideo);
  assert.equal(oldVideo.stopped, false);
  assert.equal(newVideo.stopped, true);
  assert.equal(newAudio.stopped, true);
});

test('raw capture without video is released and rejected', async () => {
  const audio = fakeTrack('audio');
  await assert.rejects(() => swapLiveCaptureSource({
    ...baseOptions, compositor: null,
    capture: async () => ({ stream: fakeStream([audio]) })
  }), /video track/i);
  assert.equal(audio.stopped, true);
});
