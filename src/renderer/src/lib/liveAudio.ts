export async function requestMicrophone(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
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
export function createLiveMixer(capture: MediaStream, mic: MediaStream | null) {
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  const addInput = (tracks: MediaStreamTrack[]) => {
    const gain = context.createGain();
    if (tracks.length) context.createMediaStreamSource(new MediaStream(tracks)).connect(gain);
    gain.connect(destination);
    return gain;
  };
  const streamGain = addInput(capture.getAudioTracks());
  const micGain = addInput(mic?.getAudioTracks() ?? []);
  void context.resume();
  const stream = new MediaStream([...capture.getVideoTracks(), ...destination.stream.getAudioTracks()]);

  return {
    stream,
    setStreamMuted(muted: boolean) { streamGain.gain.value = muted ? 0 : 1; },
    setMicMuted(muted: boolean) { micGain.gain.value = muted ? 0 : 1; },
    close() {
      [capture, mic, stream].forEach(source => source?.getTracks().forEach(track => track.stop()));
      void context.close();
    }
  };
}
