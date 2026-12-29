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
  const micDestination = context.createMediaStreamDestination();
  const systemDestination = context.createMediaStreamDestination();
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
  const streamLevel = (settings?.levels.game ?? 100) / 100;
  const micLevel = (settings?.levels.microphone ?? 50) / 100;
  const streamGain = addInput(gameEnabled ? capture.getAudioTracks() : [], destination, streamLevel);
  const micGain = addInput(micEnabled ? mic?.getAudioTracks() ?? [] : [], destination, micLevel);
  if (settings?.separateTracks) {
    addInput(gameEnabled ? capture.getAudioTracks() : [], systemDestination, streamLevel);
    addInput(micEnabled ? mic?.getAudioTracks() ?? [] : [], micDestination, micLevel);
  }
  void context.resume();
  const stream = new MediaStream([...capture.getVideoTracks(), ...destination.stream.getAudioTracks()]);
  const recordingStream = settings?.separateTracks
    ? new MediaStream([
        ...capture.getVideoTracks(),
        ...systemDestination.stream.getAudioTracks(),
        ...micDestination.stream.getAudioTracks()
      ])
    : stream;
  let pttPressed = !settings?.pushToTalk;
  let noiseGateOpen = true;
  const applyMicLevel = () => {
    micGain.gain.setTargetAtTime(micEnabled && pttPressed && noiseGateOpen ? micLevel : 0, context.currentTime, 0.015);
  };
  applyMicLevel();
  let meterFrame = 0;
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
      noiseGateOpen = rms * 100 >= (settings.noiseThreshold || 0);
      applyMicLevel();
      meterFrame = requestAnimationFrame(sample);
    };
    meterFrame = requestAnimationFrame(sample);
  }

  return {
    stream,
    recordingStream,
    context,
    setStreamMuted(muted: boolean) { streamGain.gain.setTargetAtTime(muted ? 0 : streamLevel, context.currentTime, 0.015); },
    setMicMuted(muted: boolean) {
      pttPressed = !muted;
      applyMicLevel();
    },
    setPushToTalkPressed(pressed: boolean) {
      pttPressed = pressed || !settings?.pushToTalk;
      applyMicLevel();
    },
    close() {
      cancelAnimationFrame(meterFrame);
      [capture, mic, stream, recordingStream].forEach(source => source?.getTracks().forEach(track => track.stop()));
      void context.close();
    }
  };
}
