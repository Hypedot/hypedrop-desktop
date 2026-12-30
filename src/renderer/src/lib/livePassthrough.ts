// LIVE raw-fallback program feed.
//
// When the full LIVE Studio compositor cannot start, the broadcast still needs
// a STABLE video track: the MediaRecorder, WebRTC senders and viewers joining
// mid-stream all bind to whatever track the program stream carries, and that
// set cannot change once recording starts. This passthrough pipes the desktop
// capture through a canvas so `canvas.captureStream()` provides one track that
// keeps producing frames no matter how often the source is swapped - the same
// trick the scene compositor uses, without any scene/webcam layers.
//
// It exposes the small surface `swapLiveCaptureSource` needs (attachScreen)
// plus start/stop for the broadcast lifecycle.

export interface LivePassthroughOptions {
  width: number;
  height: number;
  fps?: number;
}

export interface LivePassthrough {
  /** Stable program stream: a single canvas video track. */
  readonly stream: MediaStream;
  /** Points the pipe at a new desktop capture; the track itself never changes. */
  attachScreen(source: MediaStream): void;
  start(): void;
  stop(): void;
}

export function createLivePassthrough(options: LivePassthroughOptions): LivePassthrough {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const fps = options.fps ?? 60;
  const stream = canvas.captureStream(fps);

  const video = document.createElement('video');
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;

  let running = false;
  let raf = 0;
  let timer: number | null = null;
  let last = 0;

  const draw = () => {
    if (!running) return;
    if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      // Cover-fit the capture into the program frame, same as the compositor.
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    }
  };

  const frameMs = 1000 / fps;
  const tick = (now: number) => {
    if (!running) return;
    if (now - last >= frameMs - 0.5) {
      last = now;
      draw();
    }
    raf = requestAnimationFrame(tick);
  };

  return {
    stream,
    attachScreen(source: MediaStream) {
      video.srcObject = source;
      void video.play().catch(() => undefined);
    },
    start() {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(tick);
      // Interval fallback keeps frames flowing while the window is hidden
      // behind a full-screen game, matching StudioCompositor.
      timer = window.setInterval(() => {
        if (!running) return;
        const now = performance.now();
        if (now - last >= frameMs) {
          last = now;
          draw();
        }
      }, frameMs);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
      video.srcObject = null;
      stream.getTracks().forEach(t => t.stop());
    }
  };
}
