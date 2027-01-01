import type { AudioSettings } from './recordingSettings';
import { waitForAudibleTrack } from './audioTrack.ts';

export { waitForAudibleTrack } from './audioTrack.ts';

/** `onProblem` hears why the microphone could not be opened. */
export async function requestMicrophone(settings?: Partial<AudioSettings>, onProblem?: (error: unknown) => void): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: settings?.noiseSuppression ?? true,
        autoGainControl: true,
        ...(settings?.microphoneDeviceId && settings.microphoneDeviceId !== 'default'
          ? { deviceId: { exact: settings.microphoneDeviceId } }
          : {}),
        ...(settings?.monoInput ? { channelCount: { ideal: 1 }, channelInterpretation: 'speakers' } : {})
      } as MediaTrackConstraints,
      video: false
    });
  } catch (err) {
    console.warn('Microphone unavailable, streaming game audio only:', err);
    onProblem?.(err);
    return null;
  }
}

/** Convert input RMS to the displayed level after the channel gain. */
export function scaleAudioMeter(rms: number, gain: number): number {
  if (!Number.isFinite(rms) || !Number.isFinite(gain) || rms <= 0 || gain <= 0) return 0;
  return Math.min(1, rms * gain * 3.2);
}

/** Keep persisted or UI-provided mixer levels inside the slider's 0-100 range. */
export function normalizeAudioLevel(level: number | undefined, fallback: number): number {
  if (!Number.isFinite(level)) return fallback;
  return Math.max(0, Math.min(100, level as number));
}

export type LiveAudioAvailability = {
  desktopAudioAvailable?: boolean;
  microphoneAvailable?: boolean;
};

/**
 * Whether the current settings can put any sound on the outgoing track.
 * Availability defaults to true for the pre-capture check; startBroadcast
 * repeats the check with the tracks Windows actually returned. Push-to-talk
 * and the noise gate still count as audible paths because they can open
 * during the broadcast without changing the mixer setup.
 */
export function hasAudibleLiveAudioPath(
  settings?: Pick<AudioSettings, 'enabledSources' | 'levels'>,
  availability: LiveAudioAvailability = {}
): boolean {
  const desktopAudible = availability.desktopAudioAvailable !== false
    && settings?.enabledSources.game !== false
    && normalizeAudioLevel(settings?.levels.game, 100) > 0;
  const microphoneAudible = availability.microphoneAvailable !== false
    && settings?.enabledSources.microphone !== false
    && normalizeAudioLevel(settings?.levels.microphone, 50) > 0;
  return desktopAudible || microphoneAudible;
}

/** Resume an AudioContext and prove it reached the running state. */
export async function ensureAudioContextRunning(
  context: Pick<AudioContext, 'state' | 'resume'>,
  timeoutMs = 2000
): Promise<void> {
  if (context.state === 'running') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      context.resume(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Audio engine did not start in time.')), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  const state = context.state as AudioContextState;
  if (state !== 'running') {
    throw new Error(`Audio engine is ${state}, so viewers would hear silence.`);
  }
}

/**
 * Mixes game audio and microphone into the single audio track sent to viewers.
 * Nothing connects to context.destination, so the streamer never hears the mix.
 */
export function createLiveMixer(capture: MediaStream, mic: MediaStream | null, settings?: AudioSettings) {
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  const addInput = (tracks: MediaStreamTrack[], target = destination, volume = 1) => {
    const gain = context.createGain();
    gain.gain.value = volume;
    const source = tracks.length ? context.createMediaStreamSource(new MediaStream(tracks)) : null;
    source?.connect(gain);
    gain.connect(target);
    return { gain, source };
  };
  const gameEnabled = settings?.enabledSources.game !== false;
  const micEnabled = settings?.enabledSources.microphone !== false;
  let streamMuted = false;
  let streamLevel = normalizeAudioLevel(settings?.levels.game, 100) / 100;
  let micLevel = normalizeAudioLevel(settings?.levels.microphone, 50) / 100;
  const gameBus = addInput(gameEnabled ? capture.getAudioTracks() : [], destination, streamLevel);
  const micBus = addInput(micEnabled ? mic?.getAudioTracks() ?? [] : [], destination, micLevel);
  const streamGain = gameBus.gain;
  const micGain = micBus.gain;
  // Live level meters for the studio mixer dock: analysers tap each bus
  // without affecting the mix (they produce no output).
  const gameAnalyser = context.createAnalyser();
  gameAnalyser.fftSize = 512;
  gameAnalyser.smoothingTimeConstant = 0.5;
  let gameTap: MediaStreamAudioSourceNode | null = null;
  if (capture.getAudioTracks().length) {
    gameTap = context.createMediaStreamSource(new MediaStream(capture.getAudioTracks()));
    gameTap.connect(gameAnalyser);
  }
  const micAnalyser = context.createAnalyser();
  micAnalyser.fftSize = 512;
  micAnalyser.smoothingTimeConstant = 0.5;
  if (mic?.getAudioTracks().length) {
    context.createMediaStreamSource(new MediaStream(mic.getAudioTracks())).connect(micAnalyser);
  }
  const meterSamples = new Uint8Array(gameAnalyser.fftSize);
  // Local mic monitor: routes the mic to the streamer's speakers only. It must
  // connect to context.destination, never to the broadcast destination, or the
  // mic would be doubled for viewers.
  const monitorGain = context.createGain();
  monitorGain.gain.value = 0;
  if (mic?.getAudioTracks().length) {
    context.createMediaStreamSource(new MediaStream(mic.getAudioTracks())).connect(monitorGain);
  }
  monitorGain.connect(context.destination);
  let micMonitor = false;
  const applyMonitorLevel = () => {
    monitorGain.gain.setTargetAtTime(micMonitor ? micLevel : 0, context.currentTime, 0.015);
  };
  void context.resume().catch(() => {});
  // The capture stream can be swapped mid-broadcast (LIVE source switching);
  // close() must stop whichever capture is current, not the original one.
  let captureStream = capture;
  const stream = new MediaStream([...capture.getVideoTracks(), ...destination.stream.getAudioTracks()]);
  // MediaRecorder keeps only the first audio track, so recordings must use the mixed one
  // or the microphone is lost. The mix also respects mute and push-to-talk.
  const recordingStream = stream;
  let pttPressed = !settings?.pushToTalk;
  let micMuted = false;
  let noiseGateOpen = true;
  const effectiveMicLevel = () => micEnabled && !micMuted && pttPressed && noiseGateOpen ? micLevel : 0;
  const effectiveStreamLevel = () => gameEnabled && !streamMuted ? streamLevel : 0;
  const applyMicLevel = () => {
    micGain.gain.setTargetAtTime(effectiveMicLevel(), context.currentTime, 0.015);
  };
  applyMicLevel();
  const applyStreamLevel = () => {
    streamGain.gain.setTargetAtTime(effectiveStreamLevel(), context.currentTime, 0.015);
  };
  // A timer, not requestAnimationFrame: animation frames stop while the window is hidden behind a game,
  // which froze the gate and could leave the microphone silent for the whole recording.
  let gateTimer = 0;
  let lastLoudAt = 0;
  if (mic?.getAudioTracks().length && settings?.noiseSuppression) {
    const meterSource = context.createMediaStreamSource(mic);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    meterSource.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const sample = () => {
      analyser.getByteTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, value) => {
        const normalized = (value - 128) / 128;
        return sum + normalized * normalized;
      }, 0) / samples.length);
      if (rms * 100 >= (settings.noiseThreshold || 0)) lastLoudAt = performance.now();
      // Stay open briefly after speech so word endings are not cut off.
      const open = performance.now() - lastLoudAt < 300;
      if (open === noiseGateOpen) return;
      noiseGateOpen = open;
      applyMicLevel();
    };
    gateTimer = window.setInterval(sample, 30);
  }

  return {
    stream,
    recordingStream,
    context,
    async ready() {
      await ensureAudioContextRunning(context);
      const output = destination.stream.getAudioTracks()[0];
      if (!output || !(await waitForAudibleTrack([output]))) {
        throw new Error('The outgoing audio track is not live, so viewers would hear silence.');
      }
    },
    setStreamMuted(muted: boolean) {
      streamMuted = muted;
      applyStreamLevel();
    },
    setLevels(game: number, microphone: number) {
      streamLevel = normalizeAudioLevel(game, 0) / 100;
      micLevel = normalizeAudioLevel(microphone, 0) / 100;
      applyStreamLevel();
      applyMicLevel();
      applyMonitorLevel();
    },
    setMicMonitor(enabled: boolean) {
      micMonitor = enabled;
      applyMonitorLevel();
    },
    getLevels() {
      const read = (analyser: AnalyserNode, gain: number) => {
        analyser.getByteTimeDomainData(meterSamples);
        let sum = 0;
        for (let i = 0; i < meterSamples.length; i += 1) {
          const n = (meterSamples[i] - 128) / 128;
          sum += n * n;
        }
        const rms = Math.sqrt(sum / meterSamples.length);
        return scaleAudioMeter(rms, gain);
      };
      return { game: read(gameAnalyser, effectiveStreamLevel()), microphone: read(micAnalyser, effectiveMicLevel()) };
    },
    setMicMuted(muted: boolean) {
      micMuted = muted;
      applyMicLevel();
    },
    setPushToTalkPressed(pressed: boolean) {
      pttPressed = pressed || !settings?.pushToTalk;
      applyMicLevel();
    },
    /**
     * Points the mix at a new desktop capture after a LIVE source switch.
     * Game/desktop audio and the level meter follow the new source, and the
     * microphone bus is untouched.
     *
     * The video tracks inside `stream` are deliberately NOT swapped: `stream`
     * is the MediaStream an active MediaRecorder may be recording, and changing
     * its track set mid-recording can corrupt the output. Viewers get the new
     * picture through RTCRtpSender.replaceTrack (or the scene compositor)
     * instead. The previous capture's tracks are left running; the caller
     * stops them.
     */
    setCaptureStream(next: MediaStream) {
      const tracks = next.getAudioTracks();
      let nextSource: MediaStreamAudioSourceNode | null = null;
      let nextTap: MediaStreamAudioSourceNode | null = null;
      // Build the replacement before disconnecting the working audio bus.
      try {
        if (gameEnabled && tracks.length) {
          nextSource = context.createMediaStreamSource(new MediaStream(tracks));
          nextSource.connect(gameBus.gain);
          nextTap = context.createMediaStreamSource(new MediaStream(tracks));
          nextTap.connect(gameAnalyser);
        }
      } catch (error) {
        nextSource?.disconnect();
        nextTap?.disconnect();
        throw error;
      }
      gameBus.source?.disconnect();
      gameTap?.disconnect();
      gameBus.source = nextSource;
      gameTap = nextTap;
      captureStream = next;
    },
    close() {
      window.clearInterval(gateTimer);
      [captureStream, mic, stream, recordingStream].forEach(source => source?.getTracks().forEach(track => track.stop()));
      void context.close();
    }
  };
}
