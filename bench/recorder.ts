/**
 * Runs the app's own recording code without its interface.
 * captureActions.tsx and clipLibraryActions.tsx are imported as they are. This file only supplies
 * the state they normally get from useAppState.ts, set to the app's defaults.
 */
import { createCaptureActions } from '../src/renderer/src/captureActions';
import { createClipLibraryActions } from '../src/renderer/src/clipLibraryActions';
import { lastRecorderChoice, probeHardwareH264, setHardwareTest } from '../src/renderer/src/lib/recorderCodec';
import { defaultAudioSettings, defaultQualitySettings } from '../src/renderer/src/lib/recordingSettings';

const ref = (current: any = null) => ({ current });
const ignore = () => {};
const REPLAY_SECONDS = 30; // the app's default

// Benchmark conditions. Each one is listed in the README and in the report.
localStorage.setItem('hd_countdown', 'false');
const realGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
navigator.mediaDevices.getUserMedia = async (constraints?: MediaStreamConstraints) => {
  // Only the microphone request says `video: false`. The app continues without one, as on a PC that has none.
  if (constraints?.video === false) throw new Error('The benchmark records without a microphone');
  return realGetUserMedia(constraints);
};

// Notes when each piece of a recording arrives. The app's own handlers run as always.
let chunks: { t: number; size: number }[] = [];
const RealRecorder = window.MediaRecorder;
window.MediaRecorder = class extends RealRecorder {
  constructor(stream: MediaStream, options?: MediaRecorderOptions) {
    super(stream, options);
    const mine: typeof chunks = chunks = [];
    this.addEventListener?.('dataavailable', event => { if (event.data.size) mine.push({ t: Date.now(), size: event.data.size }); });
  }
};

const problems: string[] = [];
let saved: { path: string; size?: number } | null = null;
let saving: Promise<void> = Promise.resolve();

const context: Record<string, any> = {
  // Settings
  audioSettings: defaultAudioSettings,
  qualitySettings: defaultQualitySettings,
  systemAudioEnabled: true,
  captureChimesEnabled: false, // a chime would be heard as a sync beep
  autoGameCapture: false, // the benchmark picks the window itself
  detectedGame: null,
  clippingActive: true,
  isPro: false,
  isRecording: false,
  sources: [],
  libraryData: { clips: [] },
  // Recording and replay
  selectedSourceRef: ref(),
  streamRef: ref(), mediaRecorderRef: ref(), captureAudioMixerRef: ref(), countdownRef: ref(), startTimeRef: ref(0),
  isRecordingRef: ref(false), isStartingRecordingRef: ref(false), stopRequestedRef: ref(false),
  replayEnabledRef: ref(false), replayDurationSecRef: ref(REPLAY_SECONDS), replayRunRef: ref(0),
  replayStreamRef: ref(), replayRecorderRef: ref(), replayAudioMixerRef: ref(),
  headerChunkRef: ref(), rollingChunksRef: ref([]), isSavingReplayRef: ref(false),
  // Off, so a loud moment cannot save a clip in the middle of a measurement. The monitor still runs, as in the app.
  autoClipsEnabledRef: ref(false), autoClipsSensitivityRef: ref(50), autoClipTimerRef: ref(),
  autoClipDetachRef: ref(), autoClipLoudStreakRef: ref(0), lastAutoClipAtRef: ref(0),
  // Interface and account
  setErrorBanner: (message: string | null) => { if (message) problems.push(message); },
  setCompressedVideo: (video: any) => { saved = video; },
  setSelectedSource: ignore, setSources: ignore, setPreviewStream: ignore, setIsRecording: ignore, setStatusMessage: ignore,
  setCountdown: ignore, setReplayBufferedSec: ignore, setReplayEnabled: ignore, setSuccessBanner: ignore, setActiveView: ignore,
  setFormData: ignore, setLibraryData: ignore, setLibraryLoaded: ignore, setDiskSpace: ignore,
  markCurrentActivity: ignore, trackQuestProgress: ignore, awardXp: async () => {}, progression: { track: ignore },
  latestRef: ref({})
};

// A name the app starts using later must stop the benchmark, not quietly measure something else.
const strict = new Proxy(context, {
  get(target, key: string) {
    if (!(key in target)) throw new Error(`The benchmark does not provide "${key}". Update bench/recorder.ts.`);
    return target[key];
  }
}) as any;

const capture = createCaptureActions(() => strict);
// The names below belong to live streaming, settings and publishing, which the benchmark never calls.
const library = createClipLibraryActions(() => new Proxy(context, { get: (target, key: string) => target[key] }) as any);
Object.assign(context, {
  playConfiguredChime: capture.playConfiguredChime,
  truncateError: capture.truncateError,
  refreshLibrary: library.refreshLibrary,
  openInPublisher: library.openInPublisher,
  saveRecording: (...args: Parameters<typeof library.saveRecording>) => (saving = library.saveRecording(...args)),
  latestRef: ref({
    startReplayBuffer: capture.startReplayBuffer, saveReplayBuffer: capture.saveReplayBuffer, stopRecording: capture.stopRecording
  })
});
// Destructuring in startRecording/hotSwapCaptureSource reads every binding, so unused ones have to exist.
for (const key of [
  'liveCaptureRef', 'liveCompositorRef', 'liveMixerRef', 'livePassthroughRef', 'livePeersRef', 'livePreviewRef', 'liveQualitySpec',
  'liveRecorderRef', 'liveStreamRef', 'liveSwapQueueRef', 'isBroadcastingRef', 'setAutoClipsEnabledState', 'setAutoClipsSensitivityState',
  'setQualitySettings', 'setShowProModal', 'setStreamQuality', 'streamQuality'
]) context[key] = null;

const until = async (check: () => boolean, ms: number, what: string) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error([what, ...problems].join(' '));
    await new Promise(resolve => setTimeout(resolve, 50));
  }
};
const finished = () => {
  if (!saved) throw new Error(problems.at(-1) || 'Nothing was saved.');
  const result = saved;
  saved = null;
  return { path: result.path, size: result.size, problems: [...problems] };
};

(window as any).hypedropBench = {
  context,
  selectSource(source: { id: string; name: string }) { context.selectedSourceRef.current = source; },
  /** Chooses the recorder for this window: the app's own VP8, or the H.264 test. */
  useHardware(on: boolean) { setHardwareTest(on); },
  checkHardware: () => probeHardwareH264({ width: defaultQualitySettings.width, height: defaultQualitySettings.height, bitrateKbps: defaultQualitySettings.bitrateKbps }),
  choice: () => lastRecorderChoice(),
  async startRecording() {
    const askedAt = Date.now();
    await capture.startRecording();
    if (!context.isRecordingRef.current) throw new Error(problems.at(-1) || 'Recording did not start.');
    return { askedAt, startedAt: context.startTimeRef.current, mimeType: context.mediaRecorderRef.current.mimeType, problems: [...problems] };
  },
  async stopRecording() {
    const before = saving;
    capture.stopRecording();
    await until(() => saving !== before, 15000, 'The recorder did not stop.');
    await saving;
    return { ...finished(), chunks };
  },
  async startReplay() {
    context.replayEnabledRef.current = true;
    await capture.startReplayBuffer();
    if (!context.replayRecorderRef.current) throw new Error(problems.at(-1) || 'The replay buffer did not start.');
    return { startedAt: Date.now(), mimeType: context.replayRecorderRef.current.mimeType, problems: [...problems] };
  },
  async saveReplay() {
    await capture.saveReplayBuffer();
    return finished();
  },
  stopReplay() {
    context.replayEnabledRef.current = false;
    capture.stopReplayBuffer();
  }
};
