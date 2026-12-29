import type { AudioSettings } from './recordingSettings';

export async function requestMicrophone(settings?: Partial<AudioSettings>): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: settings?.noiseSuppression ?? true,
        autoGainControl: true,
        ...(settings?.microphoneDeviceId && settings.microphoneDeviceId !== 'default'
          ? { deviceId: { exact: settings.microphoneDeviceId } }
          : {}),
        ...(settings?.monoInput ? { channelCount: { exact: 1 }, channelInterpretation: 'speakers' } : {})
      } as MediaTrackConstraints,
      video: false
    });
  } catch (err) {
    console.warn('Microphone unavailable, streaming game audio only:', err);
    return null;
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
    if (tracks.length) {
      const source = context.createMediaStreamSource(new MediaStream(tracks));
      source.connect(gain);
    }
    gain.connect(target);
    return gain;
  };
  const gameEnabled = settings?.enabledSources.game !== false;
  const micEnabled = settings?.enabledSources.microphone !== false;
  let streamMuted = false;
  let streamLevel = (settings?.levels.game ?? 100) / 100;
  let micLevel = (settings?.levels.microphone ?? 50) / 100;
  const streamGain = addInput(gameEnabled ? capture.getAudioTracks() : [], destination, streamLevel);
  const micGain = addInput(micEnabled ? mic?.getAudioTracks() ?? [] : [], destination, micLevel);
  void context.resume();
  const stream = new MediaStream([...capture.getVideoTracks(), ...destination.stream.getAudioTracks()]);
  // MediaRecorder keeps only the first audio track, so recordings must use the mixed one
  // or the microphone is lost. The mix also respects mute and push-to-talk.
  const recordingStream = stream;
  let pttPressed = !settings?.pushToTalk;
  let micMuted = false;
  let noiseGateOpen = true;
  const applyMicLevel = () => {
    micGain.gain.setTargetAtTime(micEnabled && !micMuted && pttPressed && noiseGateOpen ? micLevel : 0, context.currentTime, 0.015);
  };
  applyMicLevel();
  const applyStreamLevel = () => {
    streamGain.gain.setTargetAtTime(streamMuted ? 0 : streamLevel, context.currentTime, 0.015);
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
    setStreamMuted(muted: boolean) {
      streamMuted = muted;
      applyStreamLevel();
    },
    setLevels(game: number, microphone: number) {
      streamLevel = game / 100;
      micLevel = microphone / 100;
      applyStreamLevel();
      applyMicLevel();
    },
    setMicMuted(muted: boolean) {
      micMuted = muted;
      applyMicLevel();
    },
    setPushToTalkPressed(pressed: boolean) {
      pttPressed = pressed || !settings?.pushToTalk;
      applyMicLevel();
    },
    close() {
      window.clearInterval(gateTimer);
      [capture, mic, stream, recordingStream].forEach(source => source?.getTracks().forEach(track => track.stop()));
      void context.close();
    }
  };
}
