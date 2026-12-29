export function playCaptureChime(type: 'start' | 'stop' | 'clip' = 'start', volume = 1) {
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
      playTone(523.25, now, 0.15, 0.2 * volume);
      playTone(659.25, now + 0.1, 0.15, 0.2 * volume);
      playTone(783.99, now + 0.2, 0.15, 0.2 * volume);
    } else if (type === 'start') {
      playTone(587.33, now, 0.09, 0.15 * volume);
      playTone(880, now + 0.1, 0.09, 0.15 * volume);
    } else {
      playTone(880, now, 0.09, 0.15 * volume);
      playTone(587.33, now + 0.1, 0.09, 0.15 * volume);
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

/** A local-only two-note chat blip. It is never connected to the live mixer. */
export function playChatChime() {
  try {
    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    const now = context.currentTime;
    const playTone = (frequency: number, start: number) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.10, start + 0.012);
      gain.gain.linearRampToValueAtTime(0, start + 0.12);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.125);
    };
    playTone(659.25, now);
    playTone(880, now + 0.055);
    setTimeout(() => { void context.close?.().catch?.(() => {}); }, 220);
  } catch (error) {
    console.warn('Chat chime unavailable:', error);
  }
}
