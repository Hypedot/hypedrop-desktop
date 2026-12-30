import { useEffect, useRef, useState, type RefObject } from 'react';
import { captureDesktop } from './desktopCapture';
import { createLiveMixer, requestMicrophone } from './liveAudio';
import type { AudioSettings } from './recordingSettings';

type Mixer = ReturnType<typeof createLiveMixer>;
const silent = { game: 0, microphone: 0 };

// Preview capture starts only after the user chooses Test audio. It never plays the mic locally.
export function useStudioAudioMeters(
  enabled: boolean, live: boolean, sourceId: string | undefined,
  settings: AudioSettings, systemAudioEnabled: boolean, liveMixer: RefObject<Mixer | null>
) {
  const [testing, setTesting] = useState(false);
  const [levels, setLevels] = useState(silent);
  const [error, setError] = useState<string | null>(null);
  const previewMixer = useRef<Mixer | null>(null);
  const latestSettings = useRef(settings);
  latestSettings.current = settings;
  useEffect(() => {
    previewMixer.current?.setLevels(settings.levels.game, settings.levels.microphone);
  }, [settings.levels.game, settings.levels.microphone]);
  useEffect(() => {
    if (!enabled || live) setTesting(false);
  }, [enabled, live]);

  useEffect(() => {
    if (!enabled || (!live && !testing)) {
      setLevels(silent);
      return;
    }
    let cancelled = false;
    let mixer: Mixer | null = null;
    const streams: MediaStream[] = [];
    const own = (stream: MediaStream | null) => {
      if (!stream) return null;
      if (cancelled) { stream.getTracks().forEach(track => track.stop()); return null; }
      streams.push(stream);
      return stream;
    };
    if (!live) {
      setError(null);
      void (async () => {
        const mic = settings.enabledSources.microphone !== false
          ? own(await requestMicrophone(settings)) : null;
        if (cancelled) return;
        let desktop: MediaStream | null = null;
        if (sourceId && systemAudioEnabled && settings.enabledSources.game !== false) {
          try {
            const result = await captureDesktop({ sourceId, width: 640, height: 360, fps: 15, audio: true });
            desktop = own(result.stream);
          } catch { /* Microphone testing can still work. */ }
        }
        if (cancelled) return;
        if (!mic || (sourceId && systemAudioEnabled && !desktop?.getAudioTracks().length)) {
          setError(!mic ? 'Microphone unavailable or disabled.' : 'Desktop audio is unavailable for this source.');
        }
        if (!mic && !desktop?.getAudioTracks().length) return;
        try {
          mixer = createLiveMixer(desktop ?? new MediaStream(), mic, latestSettings.current);
          previewMixer.current = mixer;
        }
        catch { setError('Could not start audio meters.'); }
      })();
    }
    const timer = window.setInterval(() => {
      const next = (live ? liveMixer.current : mixer)?.getLevels();
      if (next) setLevels(next);
    }, 100);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (previewMixer.current === mixer) previewMixer.current = null;
      mixer?.close();
      streams.forEach(stream => stream.getTracks().forEach(track => track.stop()));
    };
  }, [enabled, live, testing, sourceId, settings.microphoneDeviceId, settings.noiseSuppression,
    settings.noiseThreshold, settings.enabledSources.microphone, settings.enabledSources.game, systemAudioEnabled, liveMixer]);

  return { levels: enabled && (live || testing) ? levels : silent, testing, error,
    toggleTest: () => { setError(null); setTesting(value => !value); } };
}
