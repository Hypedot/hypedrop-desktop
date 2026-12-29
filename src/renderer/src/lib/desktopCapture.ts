type CaptureOptions = {
  sourceId: string;
  width: number;
  height: number;
  fps: number;
  audio: boolean;
};

/**
 * Captures a screen or window, relaxing the request step by step instead of failing.
 * `audioMissing` tells the caller that sound was asked for but Windows did not provide it.
 */
export async function captureDesktop({ sourceId, width, height, fps, audio }: CaptureOptions) {
  const video = (exact: boolean) => ({
    mandatory: {
      chromeMediaSource: 'desktop',
      chromeMediaSourceId: sourceId,
      maxWidth: width,
      maxHeight: height,
      maxFrameRate: fps,
      ...(exact ? { minWidth: width, minHeight: height, minFrameRate: fps } : {})
    }
  });
  const attempts: any[] = [
    ...(audio
      ? [
          { audio: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId } }, video: video(true) },
          // Some window sources have no sound of their own; the PC's output still does.
          { audio: { mandatory: { chromeMediaSource: 'desktop' } }, video: video(true) }
        ]
      : []),
    { audio: false, video: video(true) },
    { audio: false, video: video(false) }
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (stream.getVideoTracks().length) {
        return { stream, audioMissing: audio && !stream.getAudioTracks().length };
      }
      stream.getTracks().forEach(track => track.stop());
      lastError = new Error('The selected window did not provide a video track.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
