import { waitForAudibleTrack } from './audioTrack.ts';

type CaptureOptions = {
  sourceId: string;
  width: number;
  height: number;
  fps: number;
  audio: boolean;
};

/**
 * Captures a screen or window with Electron's display media loopback audio.
 * The main process picks `sourceId` in setDisplayMediaRequestHandler, so tell it which source we want first.
 * `audioMissing` tells the caller that sound was asked for but Windows did not provide a live track.
 */
export async function captureDesktop({ sourceId, width, height, fps, audio }: CaptureOptions) {
  window.electronAPI?.setCaptureSource?.(sourceId);
  // getDisplayMedia rejects mandatory constraints like maxWidth/chromeMediaSource; the handler in main picks the source.
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: Boolean(audio) }).catch(err => {
    throw err?.name === 'AbortError' ? new Error('This source could not be captured. Check that its window is still open.') : err;
  });
  const videoTracks = stream.getVideoTracks();
  if (!videoTracks.length) {
    stream.getTracks().forEach(track => track.stop());
    throw new Error('The selected window did not provide a video track.');
  }

  // Best effort: display tracks often keep their native size and frame rate. Encoding scales to the chosen quality.
  await Promise.all(videoTracks.map(async track => {
    try {
      await track.applyConstraints?.({
        width: { ideal: width, max: width },
        height: { ideal: height, max: height },
        frameRate: { max: fps }
      });
    } catch { /* Keep the native track; downstream recording and streaming scale it. */ }
  }));

  const audioTracks = stream.getAudioTracks();
  // A live loopback track can be temporarily muted while Windows switches or
  // recovers an audio endpoint. Give it a short grace period before treating
  // desktop audio as missing and stopping the track.
  const audioMissing = Boolean(audio) && !(await waitForAudibleTrack(audioTracks));
  if (audioMissing) {
    // Do not leave a dead or persistently muted track in the audio mixer.
    audioTracks.forEach(track => track.stop());
  }
  return { stream, audioMissing };
}
