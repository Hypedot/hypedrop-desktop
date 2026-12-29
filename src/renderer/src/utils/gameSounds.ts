/** The game feel of the app, made of oscillators so there are no sound files to load. */

let context: AudioContext | null = null;
let idle = 0;

function audio(keepFor: number) {
  try {
    context ??= new AudioContext();
    void context.resume();
    // An open audio context costs a little power, so it sleeps between sounds.
    window.clearTimeout(idle);
    idle = window.setTimeout(() => void context?.suspend(), keepFor * 1000 + 1500);
    return context;
  } catch (error) {
    console.warn('Sound unavailable:', error);
    return null;
  }
}

export const interfaceSoundsEnabled = () => localStorage.getItem('hd_interface_sounds') !== 'false';

function output(ctx: BaseAudioContext, volume: number) {
  const gain = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  gain.gain.value = volume * 0.78;
  limiter.threshold.value = -10;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  gain.connect(limiter).connect(ctx.destination);
  return gain;
}

type Note = { at: number; hz: number; to?: number; length: number; gain: number; type?: OscillatorType; filter?: number; attack?: number };
function note(ctx: BaseAudioContext, out: AudioNode, { at, hz, to, length, gain, type = 'sine', filter, attack = 0.004 }: Note) {
  const oscillator = ctx.createOscillator();
  const level = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(hz, at);
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
  level.gain.setValueAtTime(0.0001, at);
  level.gain.exponentialRampToValueAtTime(gain, at + attack);
  level.gain.exponentialRampToValueAtTime(0.0001, at + length);
  if (filter) {
    const lowpass = ctx.createBiquadFilter();
    lowpass.frequency.setValueAtTime(filter, at);
    lowpass.frequency.exponentialRampToValueAtTime(Math.max(200, filter / 8), at + length);
    oscillator.connect(lowpass).connect(level);
  } else {
    oscillator.connect(level);
  }
  level.connect(out);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

function noise(ctx: BaseAudioContext, out: AudioNode, { at, length, gain, from, to, swell }: { at: number; length: number; gain: number; from: number; to: number; swell?: boolean }) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + length);
  const level = ctx.createGain();
  level.gain.setValueAtTime(swell ? 0.0001 : gain, at);
  level.gain.exponentialRampToValueAtTime(swell ? gain : 0.0001, at + length * (swell ? 0.97 : 1));
  if (swell) level.gain.linearRampToValueAtTime(0, at + length);
  source.connect(band).connect(level).connect(out);
  source.start(at);
}

const kick = (ctx: BaseAudioContext, out: AudioNode, at: number, gain: number, length = 0.24) =>
  note(ctx, out, { at, hz: 170, to: 42, length, gain });

/** Length of the final hit. Recording starts after it, so it is never on the clip. */
export const COUNTDOWN_TAIL = 0.34;

/** Three beats that climb, a rush of air underneath, and a hit on zero. */
export function scheduleCountdown(ctx: BaseAudioContext, start: number, volume = 1) {
  const out = output(ctx, volume);
  [392, 493.88, 587.33].forEach((hz, beat) => {
    const at = start + beat;
    const power = 0.75 + beat * 0.125;
    kick(ctx, out, at, 0.62 * power);
    note(ctx, out, { at, hz, length: 0.42, gain: 0.2 * power, type: 'triangle' });
    note(ctx, out, { at, hz: hz * 2, length: 0.3, gain: 0.09 * power });
    note(ctx, out, { at, hz: hz / 2, length: 0.3, gain: 0.1 * power, type: 'sawtooth', filter: 1800 });
    note(ctx, out, { at: at + 0.14, hz: hz * 2, length: 0.2, gain: 0.035 * power });
    noise(ctx, out, { at, length: 0.05, gain: 0.16, from: 5000, to: 2500 });
  });
  // The pulse doubles towards zero.
  [1.5, 2.25, 2.5, 2.75, 2.875].forEach((beat, index) => kick(ctx, out, start + beat, 0.2 + index * 0.05, 0.13));
  noise(ctx, out, { at: start + 0.9, length: 2.1, gain: 0.3, from: 300, to: 7200, swell: true });
  note(ctx, out, { at: start + 2, hz: 196, to: 784, length: 1, gain: 0.07, type: 'sawtooth', filter: 3000, attack: 0.8 });
  const zero = start + 3;
  kick(ctx, out, zero, 0.95, 0.3);
  [196, 293.66, 392, 587.33, 783.99, 1174.66].forEach((hz, index) =>
    note(ctx, out, { at: zero, hz, length: COUNTDOWN_TAIL - 0.02, gain: 0.13 - index * 0.012, type: index < 3 ? 'sawtooth' : 'triangle', filter: index < 3 ? 5200 : undefined }));
  noise(ctx, out, { at: zero, length: 0.28, gain: 0.3, from: 7000, to: 900 });
  return out;
}

export function playCountdown(volume = 1): () => void {
  const ctx = audio(3 + COUNTDOWN_TAIL);
  if (!ctx) return () => {};
  const out = scheduleCountdown(ctx, ctx.currentTime + 0.03, volume);
  return () => out.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
}

export type RewardSound = 'quest' | 'sweep' | 'medal' | 'level';
export function scheduleReward(ctx: BaseAudioContext, start: number, kind: RewardSound, volume = 1) {
  const out = output(ctx, volume);
  const chime = (hz: number, at: number, gain = 0.14, length = 0.6) => {
    note(ctx, out, { at: start + at, hz, length, gain, type: 'triangle' });
    note(ctx, out, { at: start + at, hz: hz * 2.01, length: length * 0.6, gain: gain * 0.4 });
  };
  if (kind === 'level') {
    noise(ctx, out, { at: start, length: 0.7, gain: 0.2, from: 400, to: 6500, swell: true });
    [392, 493.88, 587.33, 783.99].forEach((hz, index) => chime(hz, index * 0.16, 0.1, 0.4));
    kick(ctx, out, start + 0.72, 0.9, 0.4);
    [196, 293.66, 392, 493.88, 587.33, 783.99].forEach(hz => note(ctx, out, { at: start + 0.72, hz, length: 1.7, gain: 0.08, type: 'sawtooth', filter: 5000 }));
    [1567.98, 1975.53, 2349.32, 3135.96].forEach((hz, index) => chime(hz, 0.85 + index * 0.09, 0.05, 0.9));
    noise(ctx, out, { at: start + 0.72, length: 0.5, gain: 0.25, from: 7000, to: 700 });
    return;
  }
  const notes = kind === 'quest' ? [783.99, 1174.66] : kind === 'medal' ? [659.25, 987.77, 1318.51] : [587.33, 783.99, 987.77, 1174.66, 1567.98];
  kick(ctx, out, start, 0.35, 0.16);
  notes.forEach((hz, index) => chime(hz, index * 0.085, 0.13));
}
export function playReward(kind: RewardSound, volume = 1) {
  if (!interfaceSoundsEnabled()) return;
  const ctx = audio(2.6);
  if (ctx) scheduleReward(ctx, ctx.currentTime + 0.02, kind, volume);
}

/** A soft tick under the finger. */
export function playTap() {
  if (!interfaceSoundsEnabled()) return;
  const ctx = audio(0.1);
  if (!ctx) return;
  scheduleTap(ctx, ctx.currentTime + 0.002);
}
export function scheduleTap(ctx: BaseAudioContext, at: number) {
  note(ctx, ctx.destination, { at, hz: 1250, to: 620, length: 0.045, gain: 0.05, attack: 0.002 });
  note(ctx, ctx.destination, { at, hz: 190, to: 90, length: 0.07, gain: 0.09, attack: 0.002 });
}
