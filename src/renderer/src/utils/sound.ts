export function playCaptureChime(type: 'start' | 'stop' | 'clip' = 'start') {
  try {
    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;

    const audioCtx = new AudioContextCtor();
    const now = audioCtx.currentTime;

    const playTone = (frequency: number, start: number, duration: number, volume: number) => {
      const oscillator = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.linearRampToValueAtTime(0, start + duration);
      oscillator.connect(gain);
      gain.connect(audioCtx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    };

    if (type === 'clip') {
      playTone(523.25, now, 0.15, 0.2);
      playTone(659.25, now + 0.1, 0.15, 0.2);
      playTone(783.99, now + 0.2, 0.15, 0.2);
    } else if (type === 'start') {
      playTone(587.33, now, 0.09, 0.15);
      playTone(880, now + 0.1, 0.09, 0.15);
    } else {
      playTone(880, now, 0.09, 0.15);
      playTone(587.33, now + 0.1, 0.09, 0.15);
    }

    setTimeout(() => {
      try {
        if (typeof audioCtx.close === 'function') {
          void audioCtx.close().catch(() => {});
        }
      } catch {
        // Audio cleanup is best-effort and must never affect recording.
      }
    }, type === 'clip' ? 500 : 300);
  } catch (error) {
    console.warn('Capture chime unavailable:', error);
  }
}
