/**
 * Picks the video format for MediaRecorder, for recordings, the replay buffer and stream recordings.
 * The reasons behind every rule are in docs/recorder-h264-experiment.md.
 */

// VP8 is encoded by the processor on every Windows PC. It is what the app has always used here.
const VP8_FIRST = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
const VP8_FIRST_SILENT = ['video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'];
// Stream recordings have always asked for H.264, without knowing who encodes it.
const H264_FIRST = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm'];
const H264_FIRST_SILENT = ['video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'];

const TEST_KEY = 'hd_recorder_test';
const PROBE_TIMEOUT_MS = 2000;
/** A working recorder delivers after about one second. */
const FIRST_DATA_MS = 3500;

export type ProbeRequest = { width: number; height: number; bitrateKbps: number };
export type ProbeResult = { ok: boolean; codec: string; why: string };
export type RecorderChoice = {
  /** Empty: the browser decides. */
  mimeType: string;
  /** True when the graphics card was tested for this recording and worked. Not a promise that it is used. */
  hardware: boolean;
  why: string;
};

/** The H.264 test is off unless the player switched it on. */
export const hardwareTestEnabled = () => localStorage.getItem(TEST_KEY) === 'h264';
export const setHardwareTest = (on: boolean) => (on ? localStorage.setItem(TEST_KEY, 'h264') : localStorage.removeItem(TEST_KEY));

const supported = (types: string[]) => types.find(type => MediaRecorder.isTypeSupported(type)) || '';
export const vp8Type = (audio: boolean) => supported(audio ? VP8_FIRST : VP8_FIRST_SILENT);

/** H.264 High with the lowest level that allows this size at 60 frames a second. */
export function h264Codec(width: number, height: number) {
  const pixels = width * height;
  return `avc1.6400${pixels <= 2_228_224 ? '2a' : pixels <= 5_652_480 ? '33' : '34'}`;
}

/**
 * Lets the graphics card encode a few frames and waits for the result.
 * `MediaRecorder.isTypeSupported` cannot answer this: it says yes to H.264 on a PC without any video encoder.
 */
export async function probeHardwareH264({ width, height, bitrateKbps }: ProbeRequest): Promise<ProbeResult> {
  const codec = h264Codec(width, height);
  const no = (why: string) => ({ ok: false, codec, why });
  // Below this size Chromium's recorder quietly uses the processor, whatever the graphics card can do.
  if (width < 640 || height < 480) return no('The picture is smaller than 640x480');
  if (width % 2 || height % 2) return no('The picture has an odd width or height');
  if (typeof VideoEncoder === 'undefined') return no('This version cannot test the graphics card');
  const config: VideoEncoderConfig = {
    codec, width, height, bitrate: bitrateKbps * 1000, hardwareAcceleration: 'prefer-hardware',
    // Chromium's Windows encoder claims at most 30, although it encodes 60. Asking for 60 is refused on every PC.
    framerate: 30
  };
  let encoder: VideoEncoder | null = null;
  let timer = 0;
  try {
    if (!(await VideoEncoder.isConfigSupported(config)).supported) return no('This PC has no H.264 encoder for this size that the app can use');
    let encoded = 0;
    const work = new Promise<void>((resolve, reject) => {
      encoder = new VideoEncoder({ output: chunk => { if (chunk.byteLength) encoded++; }, error: reject });
      encoder.configure(config);
      const picture = new Uint8Array(width * height * 1.5).fill(128);
      for (let index = 0; index < 6; index++) {
        picture.fill(40 + index * 30, 0, width * 64);
        const frame = new VideoFrame(picture, { format: 'I420', codedWidth: width, codedHeight: height, timestamp: index * 33_333 });
        encoder.encode(frame, { keyFrame: index === 0 });
        frame.close();
      }
      encoder.flush().then(resolve, reject);
    });
    const late = new Promise<never>((_resolve, reject) => { timer = window.setTimeout(() => reject(new Error('it did not answer in time')), PROBE_TIMEOUT_MS); });
    await Promise.race([work, late]);
    return encoded ? { ok: true, codec, why: 'The graphics card encoded a test picture' } : no('The graphics card returned no picture');
  } catch (err: any) {
    return no(`The graphics card failed the test: ${err?.message || err}`);
  } finally {
    window.clearTimeout(timer);
    try { if (encoder && (encoder as VideoEncoder).state !== 'closed') (encoder as VideoEncoder).close(); } catch { /* already gone */ }
  }
}

// Once a real recording got nothing from the graphics card, it is not tried again until the app restarts.
let failedBefore: string | null = null;
let lastChoice: RecorderChoice | null = null;
/** For the benchmark and for bug reports. */
export const lastRecorderChoice = () => lastChoice;

type ChooseOptions = {
  stream: MediaStream;
  /** Used when the picture does not know its own size yet. */
  width: number;
  height: number;
  bitrateKbps: number;
  /** The player chose to encode on the processor. */
  cpuOnly?: boolean;
  /** Which order applies while the test is off. */
  live?: boolean;
};

export async function chooseRecorderType({ stream, width, height, bitrateKbps, cpuOnly, live }: ChooseOptions): Promise<RecorderChoice> {
  const audio = stream.getAudioTracks().length > 0;
  const done = (choice: RecorderChoice) => (lastChoice = choice);
  if (!hardwareTestEnabled()) {
    return done({ mimeType: live ? supported(audio ? H264_FIRST : H264_FIRST_SILENT) : vp8Type(audio), hardware: false, why: 'The H.264 test is off' });
  }
  const vp8 = (why: string) => {
    console.info(`[Recorder] VP8 on the processor. ${why}`);
    return done({ mimeType: vp8Type(audio), hardware: false, why });
  };
  if (cpuOnly) return vp8('The CPU is chosen as video encoder');
  if (failedBefore) return vp8(failedBefore);
  const size = stream.getVideoTracks()[0]?.getSettings?.() ?? {};
  const probe = await probeHardwareH264({ width: size.width || width, height: size.height || height, bitrateKbps });
  if (!probe.ok) return vp8(probe.why);
  const mimeType = `video/webm;codecs=${probe.codec}${audio ? ',opus' : ''}`;
  if (!MediaRecorder.isTypeSupported(mimeType)) return vp8('The recorder does not accept this kind of H.264');
  console.info(`[Recorder] H.264 on the graphics card (${probe.codec}). ${probe.why}`);
  return done({ mimeType, hardware: true, why: probe.why });
}

type StartOptions = {
  stream: MediaStream;
  choice: RecorderChoice;
  options: MediaRecorderOptions;
  /** Attaches the caller's handlers. Called again with a new recorder when VP8 takes over. */
  attach: (recorder: MediaRecorder) => void;
  /** VP8 took over. Nothing had been recorded until now. */
  onReplaced?: (why: string) => void;
};

/**
 * Starts recording. When the graphics card was chosen and delivers nothing, VP8 takes over on the same picture and
 * sound. Once the first piece has arrived it never switches, because one file cannot hold two formats.
 */
export function startRecorder({ stream, choice, options, attach, onReplaced }: StartOptions) {
  const create = (mimeType: string) => {
    const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), ...options });
    attach(recorder);
    return recorder;
  };
  if (!choice.hardware) return void create(choice.mimeType).start(1000);

  const useVp8 = (why: string) => {
    failedBefore = why;
    lastChoice = { mimeType: vp8Type(stream.getAudioTracks().length > 0), hardware: false, why };
    console.warn(`[Recorder] VP8 takes over. ${why}`);
    create(lastChoice.mimeType).start(1000);
  };
  let recorder: MediaRecorder;
  try {
    recorder = create(choice.mimeType);
    recorder.start(1000);
  } catch (err: any) {
    return useVp8(`The graphics card could not start: ${err?.message || err}`);
  }
  let settled = false;
  const replace = (why: string, broken = false) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    // The player may have stopped already. Then there is nothing to take over.
    if (!broken && recorder.state === 'inactive') return;
    recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
    try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* it is broken anyway */ }
    // The window closed in the same moment: let the caller finish the way it always does.
    if (stream.getVideoTracks()[0]?.readyState === 'ended') return ended?.call(recorder, new Event('stop'));
    useVp8(why);
    onReplaced?.(why);
  };
  const timer = window.setTimeout(() => replace('The graphics card delivered nothing'), FIRST_DATA_MS);
  const received = recorder.ondataavailable, failed = recorder.onerror, ended = recorder.onstop;
  recorder.ondataavailable = event => {
    if (event.data?.size) { settled = true; window.clearTimeout(timer); }
    received?.call(recorder, event);
  };
  recorder.onerror = event => {
    if (settled) { failed?.call(recorder, event); return; }
    replace(`The graphics card reported an error: ${(event as any)?.error?.message || 'unknown'}`, true);
  };
  recorder.onstop = event => {
    settled = true;
    window.clearTimeout(timer);
    ended?.call(recorder, event);
  };
}
