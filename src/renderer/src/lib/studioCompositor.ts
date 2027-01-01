// Bragbolt LIVE Studio - canvas compositor.
// Renders the active scene's visible layers (screen / webcam / image / text)
// in z-order onto an HTML5 canvas at the live quality spec, then exposes
// canvas.captureStream() so the exact same pixels go to WebRTC viewers, the
// live recorder, the replay/clip buffer and HypeTrim exports.

import { fileUrl } from './fileUrl';
import { createBroadcastWebcamHolder } from './broadcastWebcams';
import {
  getActiveScene,
  getStudioLayoutSnapshot,
  webcamDevicesForScenes,
  type StudioAspect,
  type StudioRect,
  type StudioScene
} from './studioScenes';

// ---------------------------------------------------------------------------
// Shared webcam manager (refcounted so preview + compositor share one stream)
// ---------------------------------------------------------------------------

type WebcamEntry = {
  /** Null while the getUserMedia request is still in flight. */
  stream: MediaStream | null;
  video: HTMLVideoElement | null;
  /** Number of outstanding acquireStudioWebcam callers (preview + broadcast). */
  refs: number;
  /** Shared in-flight request so simultaneous acquires never open two streams. */
  pending: Promise<MediaStream> | null;
};
const webcams = new Map<string, WebcamEntry>();

export async function listStudioCameras(): Promise<{ deviceId: string; label: string }[]> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter(d => d.kind === 'videoinput');
    return inputs.map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
  } catch {
    return [];
  }
}

function stopWebcamEntry(key: string, entry: WebcamEntry): void {
  if (webcams.get(key) !== entry) return;
  webcams.delete(key);
  entry.stream?.getTracks().forEach(t => t.stop());
  if (entry.video) entry.video.srcObject = null;
}

export async function acquireStudioWebcam(deviceId = ''): Promise<MediaStream> {
  const key = deviceId || 'default';
  const existing = webcams.get(key);
  if (existing) {
    // Deduplicate: a second caller while the camera is opening shares the same
    // getUserMedia promise instead of opening a parallel stream.
    existing.refs += 1;
    if (existing.stream) return existing.stream;
    return existing.pending!;
  }
  const entry: WebcamEntry = { stream: null, video: null, refs: 1, pending: null };
  webcams.set(key, entry);
  entry.pending = navigator.mediaDevices.getUserMedia({
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  }).then(stream => {
    entry.stream = stream;
    if (entry.refs <= 0) {
      // Every holder released while the camera was still opening.
      stopWebcamEntry(key, entry);
      return stream;
    }
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;
    void video.play().catch(() => undefined);
    entry.video = video;
    return stream;
  }).catch(err => {
    stopWebcamEntry(key, entry);
    throw err;
  }).finally(() => {
    entry.pending = null;
  });
  return entry.pending;
}

export function releaseStudioWebcam(deviceId = ''): void {
  const key = deviceId || 'default';
  const entry = webcams.get(key);
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs > 0) return;
  if (entry.pending) {
    // Still opening: the .then handler above stops the stream as soon as it
    // resolves because refs already reached zero.
    return;
  }
  stopWebcamEntry(key, entry);
}

export function studioWebcamVideo(deviceId = ''): HTMLVideoElement | null {
  return webcams.get(deviceId || 'default')?.video ?? null;
}

/** Test hook: number of cameras currently tracked (held or opening). */
export function studioWebcamCount(): number {
  return webcams.size;
}

// ---------------------------------------------------------------------------
// Broadcast-scoped camera ownership
// ---------------------------------------------------------------------------
// The holder is module-scoped and driven by the broadcast lifecycle
// (startBroadcast / releaseLiveMedia), NOT by the Studio view - navigating to
// Settings or Library cannot stop cameras the live scenes still need. Holds
// share the refcounted `webcams` map above, so preview acquires and broadcast
// holds coexist, and releaseBroadcastWebcams() frees them when the broadcast
// ends (or the app tears down).

const broadcastWebcams = createBroadcastWebcamHolder({
  devicesForScenes: webcamDevicesForScenes,
  acquire: acquireStudioWebcam,
  release: releaseStudioWebcam
});

/** Reconciles broadcast camera holds with the scenes that can go live. */
export function syncBroadcastWebcams(scenes: readonly StudioScene[]): void {
  broadcastWebcams.sync(scenes);
}

/** Releases every camera held for the broadcast. Safe to call when none are held. */
export function releaseBroadcastWebcams(): void {
  broadcastWebcams.releaseAll();
}

// ---------------------------------------------------------------------------
// Shared image cache (data URLs from the file picker, or local/remote paths)
// ---------------------------------------------------------------------------

const studioImages = new Map<string, HTMLImageElement>();
const imageLoads = new Map<string, Promise<HTMLImageElement | null>>();

export function resolveStudioImageSrc(src: string): string {
  if (/^(data:|https?:|blob:|file:)/.test(src)) return src;
  return fileUrl(src);
}

export function loadStudioImage(src: string): Promise<HTMLImageElement | null> {
  const cached = studioImages.get(src);
  if (cached) return Promise.resolve(cached);
  const pending = imageLoads.get(src);
  if (pending) return pending;
  const promise = new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image();
    img.onload = () => {
      studioImages.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = resolveStudioImageSrc(src);
  });
  imageLoads.set(src, promise);
  return promise;
}

export function studioImage(src?: string): HTMLImageElement | null {
  return src ? studioImages.get(src) ?? null : null;
}

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------

function coverDraw(
  ctx: CanvasRenderingContext2D,
  media: CanvasImageSource & { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number },
  dx: number, dy: number, dw: number, dh: number,
  mirror = false
) {
  const iw = (media as any).videoWidth || (media as any).naturalWidth || 0;
  const ih = (media as any).videoHeight || (media as any).naturalHeight || 0;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw / 2, dy + dh / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(media, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(media, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aspect: StudioAspect,
  scene: StudioScene
) {
  ctx.fillStyle = '#080c17';
  ctx.fillRect(0, 0, width, height);
  for (const layer of scene.layers) {
    if (!layer.visible) continue;
    const rect: StudioRect = aspect === 'vertical' ? layer.vertical : layer.landscape;
    const dx = rect.x * width;
    const dy = rect.y * height;
    const dw = rect.w * width;
    const dh = rect.h * height;
    if (layer.kind === 'screen') {
      const video = studioScreenVideo();
      if (video) coverDraw(ctx, video, dx, dy, dw, dh);
    } else if (layer.kind === 'webcam') {
      const video = studioWebcamVideo(layer.src);
      if (video) coverDraw(ctx, video, dx, dy, dw, dh, layer.mirror === true);
    } else if (layer.kind === 'image') {
      const img = layer.src ? studioImage(layer.src) : null;
      if (img) coverDraw(ctx, img, dx, dy, dw, dh);
    } else if (layer.kind === 'text') {
      const size = Math.max(12, Math.min(160, dh * 0.42));
      ctx.save();
      ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const color = layer.color || '#22d3ee';
      ctx.shadowColor = color;
      ctx.shadowBlur = size * 0.45;
      ctx.fillStyle = color;
      ctx.fillText(layer.text || ' ', dx + dw / 2, dy + dh / 2, dw * 0.96);
      ctx.restore();
    }
  }
}

// The compositor registers the capture video here so drawScene can find it
// without threading it through every call.
let activeScreenVideo: HTMLVideoElement | null = null;
function studioScreenVideo(): HTMLVideoElement | null {
  return activeScreenVideo;
}

// ---------------------------------------------------------------------------
// Compositor
// ---------------------------------------------------------------------------

export interface StudioCompositorOptions {
  width: number;
  height: number;
  fps?: number;
  /** Scene provider; defaults to the persisted active scene (live-updates). */
  getScene?: () => StudioScene;
}

export class StudioCompositor {
  readonly canvas: HTMLCanvasElement;
  readonly stream: MediaStream;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fps: number;
  private readonly getScene: () => StudioScene;
  private running = false;
  private raf = 0;
  private timer: number | null = null;
  private last = 0;
  private screenVideo: HTMLVideoElement | null = null;
  private previews: { canvas: HTMLCanvasElement; aspect: StudioAspect }[] = [];

  constructor(options: StudioCompositorOptions) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = options.width;
    this.canvas.height = options.height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.fps = options.fps ?? 60;
    this.getScene = options.getScene ?? (() => getActiveScene(getStudioLayoutSnapshot()));
    this.stream = this.canvas.captureStream(this.fps);
  }

  attachScreen(stream: MediaStream): void {
    const previous = activeScreenVideo;
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;
    void video.play().catch(() => undefined);
    this.screenVideo = video;
    activeScreenVideo = video;
    if (previous && previous !== video) previous.srcObject = null;
  }

  /** Register an extra canvas (e.g. the 9:16 HypeReel preview) drawn each frame. */
  addPreviewCanvas(canvas: HTMLCanvasElement, aspect: StudioAspect): void {
    if (!this.previews.some(p => p.canvas === canvas)) this.previews.push({ canvas, aspect });
  }

  removePreviewCanvas(canvas: HTMLCanvasElement): void {
    this.previews = this.previews.filter(p => p.canvas !== canvas);
  }

  private render(): void {
    let scene: StudioScene;
    try {
      scene = this.getScene();
    } catch {
      return;
    }
    drawScene(this.ctx, this.canvas.width, this.canvas.height, 'landscape', scene);
    for (const preview of this.previews) {
      const pctx = preview.canvas.getContext('2d');
      if (!pctx) continue;
      drawScene(pctx, preview.canvas.width, preview.canvas.height, preview.aspect, scene);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = 0;
    const frameMs = 1000 / this.fps;
    const tick = (now: number) => {
      if (!this.running) return;
      // requestAnimationFrame keeps the program feed smooth while the window is
      // visible; the interval below is the drift-compensated fallback that keeps
      // frames flowing when the window sits behind a full-screen game.
      if (now - this.last >= frameMs - 0.5) {
        this.last = now;
        this.render();
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    this.timer = window.setInterval(() => {
      if (!this.running) return;
      const now = performance.now();
      if (now - this.last >= frameMs) {
        this.last = now;
        this.render();
      }
    }, frameMs);
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.previews = [];
    if (this.screenVideo) {
      this.screenVideo.srcObject = null;
      this.screenVideo = null;
    }
    activeScreenVideo = null;
    this.stream.getTracks().forEach(t => t.stop());
  }
}
