import { openCaptureFile } from "./lib/captureFile";
import { chooseRecorderType, startRecorder } from "./lib/recorderCodec";
import { resolveCaptureSource as resolveCaptureSourceWithConsent } from "./lib/captureSource";
import { countdownEnabled, startCountdown } from "./lib/countdown";
import { captureDesktop } from "./lib/desktopCapture";
import { createLiveMixer, requestMicrophone } from "./lib/liveAudio";
import { swapLiveCaptureSource } from "./lib/liveSourceSwap";
import { MICROPHONE_LOST, microphoneProblem, microphoneWorkedBefore, rememberMicrophone } from "./lib/microphoneProblem";
import { persistQualitySettings, type RecordingQualitySettings } from "./lib/recordingSettings";
import type { AppBindings } from './useAppState';
import { playCaptureChime } from "./utils/sound";

type CaptureBindings = Pick<AppBindings,
  | 'audioSettings' | 'autoClipDetachRef' | 'autoClipLoudStreakRef' | 'autoClipTimerRef'
  | 'autoClipsEnabledRef' | 'autoClipsSensitivityRef' | 'autoGameCapture' | 'awardXp'
  | 'captureAudioMixerRef' | 'captureChimesEnabled' | 'clippingActive' | 'countdownRef'
  | 'detectedGame' | 'headerChunkRef' | 'isPro' | 'isRecording'
  | 'isRecordingRef' | 'isSavingReplayRef' | 'isStartingRecordingRef' | 'lastAutoClipAtRef'
  | 'latestRef' | 'liveCaptureRef' | 'liveCompositorRef' | 'liveMixerRef' | 'livePassthroughRef'
  | 'livePeersRef' | 'livePreviewRef' | 'liveQualitySpec' | 'liveRecorderRef' | 'liveStreamRef'
  | 'liveSwapQueueRef' | 'isBroadcastingRef' | 'markCurrentActivity'
  | 'mediaRecorderRef' | 'openInPublisher'
  | 'progression' | 'qualitySettings' | 'refreshLibrary' | 'replayAudioMixerRef'
  | 'replayDurationSecRef' | 'replayEnabledRef' | 'replayRecorderRef' | 'replayRunRef'
  | 'replayStreamRef' | 'rollingChunksRef' | 'saveRecording' | 'selectedSourceRef'
  | 'setActiveView' | 'setAutoClipsEnabledState' | 'setAutoClipsSensitivityState' | 'setCountdown'
  | 'setErrorBanner' | 'setIsRecording' | 'setPreviewStream' | 'setQualitySettings'
  | 'setReplayBufferedSec' | 'setReplayEnabled' | 'setSelectedSource' | 'setShowProModal'
  | 'setSources' | 'setStatusMessage' | 'setStreamQuality' | 'setSuccessBanner'
  | 'sources' | 'startTimeRef' | 'stopRequestedRef' | 'streamQuality'
  | 'streamRef' | 'systemAudioEnabled' | 'trackQuestProgress'
>;

import { NO_GAME_AUDIO, REPLAY_SPARE_CHUNKS } from './liveStudioActions';

// Instant replay restarts often, so it mentions the same microphone problem once.
let reportedMicrophoneProblem: string | null = null;

/** Capture actions. Dependencies are listed in the binding type below. */
export function createCaptureActions(getContext: () => CaptureBindings) {
  function setAutoClipsEnabled(value: boolean) {
    const { setAutoClipsEnabledState } = getContext();
    setAutoClipsEnabledState(value);
    localStorage.setItem('hd_auto_clips', String(value));
  }

  function setAutoClipsSensitivity(value: number) {
    const { setAutoClipsSensitivityState } = getContext();
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    setAutoClipsSensitivityState(clamped);
    localStorage.setItem('hd_auto_clips_sensitivity', String(clamped));
  }

  async function hotSwapCaptureSource(source: any) {
    const {
      liveQualitySpec, streamQuality, livePeersRef, liveStreamRef, livePreviewRef,
      liveCaptureRef, liveCompositorRef, livePassthroughRef, liveMixerRef, liveRecorderRef,
      liveSwapQueueRef, isBroadcastingRef,
      systemAudioEnabled, selectedSourceRef, setSelectedSource, setErrorBanner
    } = getContext();
    // Swaps run one at a time through the queue: a slower, older capture can
    // never resolve after a newer pick and steal the program feed back. Only
    // the newest enqueued swap may apply; invalidate() on broadcast end aborts
    // whatever is queued or mid-capture.
    return liveSwapQueueRef.current.enqueue(async isCurrent => {
      if (!isBroadcastingRef.current) return null;
      try {
        const spec = liveQualitySpec(streamQuality);
        const capture = await swapLiveCaptureSource({
          sourceId: source.id,
          width: spec.width,
          height: spec.height,
          fps: 60,
          audio: systemAudioEnabled,
          // The scene compositor and the raw-fallback passthrough both expose a
          // stable canvas track, so recording and future viewers keep working.
          compositor: liveCompositorRef.current ?? livePassthroughRef.current,
          mixer: liveMixerRef.current,
          peers: livePeersRef.current.values(),
          previousCapture: liveCaptureRef.current,
          capture: captureDesktop,
          shouldApply: () => isCurrent() && isBroadcastingRef.current,
          onAudioMissing: () => { if (isCurrent()) setErrorBanner(NO_GAME_AUDIO); },
          onProgramVideoTrack: (track: any) => {
            // Degraded raw mode only: the recorded stream's track set is frozen,
            // so rebuild the program stream (a new object - the recorder keeps
            // the old one) for viewers joining after this swap.
            if (!isCurrent()) return;
            const current = liveStreamRef.current;
            if (!current) return;
            liveStreamRef.current = new MediaStream([track, ...current.getAudioTracks()]);
          },
          onRecordingLimited: () => {
            // Degraded raw mode only: MediaRecorder still holds the previous
            // (now stopped) video track, so warn instead of freezing silently.
            if (isCurrent() && liveRecorderRef.current && liveRecorderRef.current.state !== 'inactive') {
              setErrorBanner('Source switched, but the local recording cannot follow it without the studio compositor - the recording will freeze on the previous source.');
            }
          }
        });
        if (!capture) return null; // aborted: superseded or broadcast ended
        if (!isCurrent() || !isBroadcastingRef.current) {
          // The swap applied but was invalidated before it could commit
          // (raw-fallback path can finish a few replaceTrack awaits late).
          // Release the capture and leave the confirmed source untouched.
          capture.getTracks?.().forEach((track: any) => track.stop());
          return null;
        }
        // Only a fully applied swap updates the confirmed source - a failed
        // or aborted switch keeps showing (and keeps streaming) the previous
        // working source.
        liveCaptureRef.current = capture;
        selectedSourceRef.current = source;
        setSelectedSource(source);
        window.electronAPI?.setCaptureSource?.(source.id);
        if (livePreviewRef.current) livePreviewRef.current.srcObject = liveStreamRef.current;
        return capture;
      } catch (err: any) {
        if (isCurrent()) setErrorBanner(truncateError(err));
        return null;
      }
    });
  }

  function selectStreamQuality(quality: '720p' | '1080p' | '1440p') {
    const { isPro, setShowProModal, setStreamQuality } = getContext();
    if (quality !== '720p' && !isPro) {
      setShowProModal(true);
      return;
    }
    setStreamQuality(quality);
  }

  async function resolveCaptureSource() {
    const { setSources, selectedSourceRef, setSelectedSource, autoGameCapture, detectedGame, setErrorBanner } = getContext();
    try {
      return await resolveCaptureSourceWithConsent(
        {
          getSources: () => window.electronAPI.getSources(),
          onSources: setSources,
          onSelect: (source: any) => {
            selectedSourceRef.current = source;
            setSelectedSource(source);
            window.electronAPI.setCaptureSource(source.id);
          }
        },
        {
          selectedSource: selectedSourceRef.current,
          autoGameCapture,
          detectedGameKeywords: detectedGame?.keywords,
          confirmScreenFallback: ({ selected, fallback }) => {
            // Privacy first: without a real confirmation channel, do not widen capture.
            if (typeof window === 'undefined' || typeof window.confirm !== 'function') return false;
            return window.confirm(
              `“${selected}” is no longer available.\n\n` +
              `HypeDrop Studio wants to capture “${fallback}” instead - that can include the entire screen and windows you did not mean to share.\n\nContinue with the new source?`
            );
          },
          onFallbackDeclined: () => setErrorBanner('The selected source is no longer available. Choose a source to keep capturing.')
        }
      );
    } catch (err) {
      console.error('Failed to resolve capture source:', err);
      return selectedSourceRef.current;
    }
  }

  async function refreshCaptureSources() {
    const { setSources } = getContext();
    try {
      const latestSources = await window.electronAPI.getSources();
      setSources(latestSources);
    } catch (err) {
      console.error('Failed to refresh capture sources:', err);
    }
  }

  function truncateError(err: any) {
    const message = err?.message || String(err);
    return message.length > 220 ? `${message.slice(0, 217)}...` : message;
  }

  function playConfiguredChime(type: 'start' | 'stop' | 'clip') {
    const { captureChimesEnabled, audioSettings } = getContext();
    if (captureChimesEnabled && audioSettings.enabledSources.clipSound !== false) {
      playCaptureChime(type, (audioSettings.levels.clipSound ?? 100) / 100);
    }
  }

  /** Opens the microphone and says so when the player expects a voice that will not be there. */
  async function openMicrophone(audioMissing: boolean, repeat: boolean) {
    const { audioSettings, setErrorBanner } = getContext();
    let problem: string | null = null;
    const mic = await requestMicrophone(audioSettings, err => {
      problem = microphoneProblem(audioSettings, err, microphoneWorkedBefore());
    });
    if (mic) {
      rememberMicrophone();
      reportedMicrophoneProblem = null;
      const wanted = audioSettings.enabledSources.microphone !== false;
      // Stopping a track ourselves does not fire this, only losing the device does.
      mic.getAudioTracks().forEach(track => { track.onended = () => { if (wanted) setErrorBanner(MICROPHONE_LOST); }; });
    }
    const show = problem && (repeat || problem !== reportedMicrophoneProblem) ? problem : null;
    if (problem) reportedMicrophoneProblem = problem;
    const messages = [audioMissing ? NO_GAME_AUDIO : null, show].filter(Boolean);
    if (messages.length) setErrorBanner(messages.join(' '));
    return mic;
  }

  async function startReplayBuffer() {
    const {
    replayRunRef, qualitySettings, systemAudioEnabled, setErrorBanner,
    replayStreamRef, setPreviewStream, audioSettings, replayAudioMixerRef,
    headerChunkRef, rollingChunksRef, setReplayBufferedSec, replayRecorderRef,
    replayEnabledRef, latestRef, replayDurationSecRef, setReplayEnabled,
  } = getContext();
    stopReplayBuffer();
    // Settings can change while the capture is still opening; only the newest start may continue.
    const run = ++replayRunRef.current;
    const source = await resolveCaptureSource();
    if (!source || run !== replayRunRef.current) return;

    try {
      const { stream, audioMissing } = await captureDesktop({
        sourceId: source.id, width: qualitySettings.width, height: qualitySettings.height, fps: qualitySettings.fps, audio: systemAudioEnabled
      });
      if (run !== replayRunRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      replayStreamRef.current = stream;
      setPreviewStream(stream);
      const mic = await openMicrophone(audioMissing, false);
      if (run !== replayRunRef.current) {
        [stream, mic].forEach(input => input?.getTracks().forEach(track => track.stop()));
        return;
      }
      const mixer = createLiveMixer(stream, mic, audioSettings);
      replayAudioMixerRef.current = mixer;
      attachAutoClipMonitor(mixer);
      headerChunkRef.current = null;
      rollingChunksRef.current = [];
      setReplayBufferedSec(0);

      const recordingStream = mixer.recordingStream;
      const choice = await chooseRecorderType({
        stream: recordingStream, width: qualitySettings.width, height: qualitySettings.height,
        bitrateKbps: qualitySettings.bitrateKbps, cpuOnly: qualitySettings.encoder === 'cpu'
      });
      // stopReplayBuffer has closed everything already.
      if (run !== replayRunRef.current) return;
      stream.getVideoTracks()[0].onended = () => {
        // The captured window closed: pick a new source instead of buffering nothing.
        if (run === replayRunRef.current && replayEnabledRef.current) void latestRef.current.startReplayBuffer();
      };

      const attach = (recorder: MediaRecorder) => {
        replayRecorderRef.current = recorder;
        recorder.ondataavailable = async (e) => {
          if (!e.data || e.data.size === 0) return;
          if (replayRecorderRef.current !== recorder) return; // last chunk of a buffer that was replaced
          const bytes = new Uint8Array(await e.data.slice(0, 4).arrayBuffer());
          if (replayRecorderRef.current !== recorder) return;
          const hasHeader = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
          if (!headerChunkRef.current) {
            if (!hasHeader) {
              setErrorBanner('Replay buffer header not ready yet — keep recording for a moment.');
              return;
            }
            headerChunkRef.current = e.data;
          } else {
            rollingChunksRef.current.push(e.data);
            const maxChunks = replayDurationSecRef.current + REPLAY_SPARE_CHUNKS;
            while (rollingChunksRef.current.length > maxChunks) rollingChunksRef.current.shift();
          }
          const buffered = Math.min(rollingChunksRef.current.length, replayDurationSecRef.current);
          setReplayBufferedSec(buffered);
        };
      };
      startRecorder({
        stream: recordingStream, choice, attach,
        options: {
          videoBitsPerSecond: qualitySettings.bitrateKbps * 1000,
          // A keyframe every second lets a replay start cleanly at any point.
          videoKeyFrameIntervalDuration: 1000
        } as MediaRecorderOptions
      });
    } catch (err: any) {
      console.error("Failed to start replay buffer:", err);
      if (run !== replayRunRef.current) return;
      stopReplayBuffer();
      setReplayEnabled(false);
      setErrorBanner(`Replay buffer could not start: ${truncateError(err)}`);
    }
  }

  function attachAutoClipMonitor(mixer: ReturnType<typeof createLiveMixer>) {
    const { autoClipTimerRef, autoClipsEnabledRef, isRecordingRef, replayRecorderRef, autoClipLoudStreakRef, autoClipsSensitivityRef, lastAutoClipAtRef, rollingChunksRef, latestRef, autoClipDetachRef } = getContext();
    detachAutoClipMonitor();
    const audioTracks = mixer.stream.getAudioTracks();
    if (!audioTracks.length) return;
    try {
      const source = mixer.context.createMediaStreamSource(new MediaStream(audioTracks));
      const analyser = mixer.context.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      autoClipTimerRef.current = window.setInterval(() => {
        if (!autoClipsEnabledRef.current || isRecordingRef.current || !replayRecorderRef.current) {
          autoClipLoudStreakRef.current = 0;
          return;
        }
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) {
          const value = (samples[i] - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / samples.length);
        // Sensitivity 100 catches quiet reactions (~0.08 RMS); 0 needs a real shout (~0.5 RMS).
        const threshold = 0.5 - (autoClipsSensitivityRef.current / 100) * 0.42;
        autoClipLoudStreakRef.current = rms > threshold ? autoClipLoudStreakRef.current + 1 : 0;
        const cooledDown = Date.now() - lastAutoClipAtRef.current > 35000;
        const enoughBuffered = rollingChunksRef.current.length >= 5;
        if (autoClipLoudStreakRef.current >= 2 && cooledDown && enoughBuffered) {
          autoClipLoudStreakRef.current = 0;
          lastAutoClipAtRef.current = Date.now();
          void latestRef.current.saveReplayBuffer(true);
        }
      }, 120);
      autoClipDetachRef.current = () => {
        try { source.disconnect(); analyser.disconnect(); } catch {}
      };
    } catch (err) {
      console.warn('[Auto-Clips] Audio monitor unavailable:', err);
    }
  }

  function detachAutoClipMonitor() {
    const { autoClipTimerRef, autoClipDetachRef, autoClipLoudStreakRef } = getContext();
    if (autoClipTimerRef.current !== null) {
      window.clearInterval(autoClipTimerRef.current);
      autoClipTimerRef.current = null;
    }
    autoClipDetachRef.current?.();
    autoClipDetachRef.current = null;
    autoClipLoudStreakRef.current = 0;
  }

  function stopReplayBuffer() {
    const { replayRunRef, replayRecorderRef, replayStreamRef, setPreviewStream, replayAudioMixerRef, setReplayBufferedSec } = getContext();
    replayRunRef.current++;
    detachAutoClipMonitor();
    if (replayRecorderRef.current && replayRecorderRef.current.state !== "inactive") {
      try {
        replayRecorderRef.current.stop();
      } catch {}
    }
    replayRecorderRef.current = null;
    const ended = replayStreamRef.current;
    if (replayStreamRef.current) {
      replayStreamRef.current.getTracks().forEach(t => t.stop());
      replayStreamRef.current = null;
      // A recording that has just begun may already be in the frame.
      setPreviewStream(current => (current === ended ? null : current));
    }
    replayAudioMixerRef.current?.close();
    replayAudioMixerRef.current = null;
    setReplayBufferedSec(0);
  }

  async function saveReplayBuffer(auto = false) {
    const {
    clippingActive, autoClipsEnabledRef, replayEnabledRef, isRecordingRef,
    isSavingReplayRef, headerChunkRef, rollingChunksRef, setErrorBanner,
    replayRecorderRef, replayDurationSecRef, setStatusMessage, markCurrentActivity,
    qualitySettings, setSuccessBanner, refreshLibrary, trackQuestProgress,
    progression, openInPublisher, setActiveView, awardXp,
  } = getContext();
    if (!clippingActive) return;
    if (auto && !autoClipsEnabledRef.current) return;
    if (!replayEnabledRef.current) return;
    if (isRecordingRef.current || isSavingReplayRef.current) return;
    if (!headerChunkRef.current || rollingChunksRef.current.length === 0) {
      setErrorBanner("Replay buffer not ready yet (buffering...)");
      return;
    }

    isSavingReplayRef.current = true;
    try {
      const headerBytes = new Uint8Array(await headerChunkRef.current.slice(0, 4).arrayBuffer());
      if (!(headerBytes[0] === 0x1a && headerBytes[1] === 0x45 && headerBytes[2] === 0xdf && headerBytes[3] === 0xa3)) {
        setErrorBanner('Replay buffer header not ready yet — keep recording for a moment.');
        return;
      }
      playConfiguredChime('start');
      const mimeType = replayRecorderRef.current?.mimeType || 'video/webm';
      const blob = new Blob([headerChunkRef.current, ...rollingChunksRef.current], { type: mimeType });

      if (blob.size < 1000) {
        setErrorBanner("Replay buffer too small");
        return;
      }

      const duration = Math.min(rollingChunksRef.current.length + 1, replayDurationSecRef.current);
      setStatusMessage("SAVING REPLAY...");
      const array = new Uint8Array(await blob.arrayBuffer());

      const result = await window.electronAPI.saveVideo({
        buffer: array,
        fileName: "replay_" + Date.now() + ".webm",
        duration
      });

      playConfiguredChime('clip');

      window.electronAPI.notifyReplaySaved(duration);
      markCurrentActivity();

      setStatusMessage("COMPRESSING REPLAY...");
      const compressed = await window.electronAPI.compressVideo({
        inputPath: result.filePath,
        outputPath: result.filePath.replace(".webm", ".mp4"),
        duration: result.duration,
        tailSec: duration,
        quality: qualitySettings
      });

      const libraryEntry = await window.electronAPI.saveClip({
        filePath: compressed.path,
        title: `${auto ? 'Auto-Clip' : 'Replay'} ${new Date().toLocaleTimeString()}`,
        durationSec: Math.round(duration),
        source: auto ? 'auto' : 'replay',
        temporary: true,
        pendingReview: auto
      });
      if (auto) {
        // Non-intrusive: a small pill plus a quiet banner, and the clip waits in the review tray
        // instead of opening the publisher.
        // A recording that began meanwhile has its own status.
        setStatusMessage(current => (current === 'COMPRESSING REPLAY...' ? '' : current));
        setSuccessBanner('Auto-Clip saved — review it under Session Auto-Clips in your Library.');
        setTimeout(() => setSuccessBanner(null), 4000);
        refreshLibrary();
      } else {
        trackQuestProgress('clip_saved');
        progression.track('clips');
        progression.track('replays');
        openInPublisher({ path: libraryEntry.filePath, size: compressed.size, libraryId: libraryEntry.id }, libraryEntry.title);
        setStatusMessage("READY TO PREVIEW & PUBLISH");
        refreshLibrary();
        setActiveView('capture');
        void awardXp(25);
      }
    } catch (err: any) {
      setErrorBanner("Error saving replay: " + truncateError(err));
      setStatusMessage("");
    } finally {
      isSavingReplayRef.current = false;
    }
  }

  async function startRecording() {
    const {
    isStartingRecordingRef, isRecordingRef, stopRequestedRef, countdownRef,
    captureAudioMixerRef, streamRef, setPreviewStream, setIsRecording,
    setStatusMessage, setErrorBanner, setCountdown, captureChimesEnabled,
    audioSettings, markCurrentActivity, qualitySettings, systemAudioEnabled,
    mediaRecorderRef, startTimeRef, saveRecording, latestRef,
  } = getContext();
    if (isStartingRecordingRef.current || isRecordingRef.current) return;
    isStartingRecordingRef.current = true;
    stopRequestedRef.current = false;
    let file: Awaited<ReturnType<typeof openCaptureFile>> | null = null;
    let stream: MediaStream | null = null;
    const fail = (message: string) => {
      countdownRef.current?.cancel();
      stream?.getTracks().forEach(track => track.stop());
      captureAudioMixerRef.current?.close();
      captureAudioMixerRef.current = null;
      streamRef.current = null;
      setPreviewStream(null);
      void file?.discard();
      window.electronAPI?.sendRecordingStopped();
      isRecordingRef.current = false;
      setIsRecording(false);
      setStatusMessage("");
      if (message) setErrorBanner(message);
    };

    try {
      setErrorBanner(null);
      setStatusMessage("STARTING...");
      // The capture opens during the countdown, so zero really is the first moment recorded.
      let counted: Promise<boolean> = Promise.resolve(true);
      if (countdownEnabled()) {
        window.electronAPI?.sendRecordingCountdown?.();
        countdownRef.current = startCountdown(
          setCountdown,
          captureChimesEnabled && audioSettings.enabledSources.clipSound !== false,
          (audioSettings.levels.clipSound ?? 100) / 100
        );
        counted = countdownRef.current.done;
      } else {
        playConfiguredChime('start');
      }
      const source = await resolveCaptureSource();
      if (!source) return fail("No capture source is available.");
      markCurrentActivity();

      const captured = await captureDesktop({
        sourceId: source.id, width: qualitySettings.width, height: qualitySettings.height, fps: qualitySettings.fps, audio: systemAudioEnabled
      });
      stream = captured.stream;
      streamRef.current = stream;
      setPreviewStream(stream);
      const mic = await openMicrophone(captured.audioMissing, true);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      captureAudioMixerRef.current = mixer;
      file = await openCaptureFile();
      const recordingStream = mixer.recordingStream;
      // Still during the countdown, so testing the graphics card does not delay the recording.
      const choice = await chooseRecorderType({
        stream: recordingStream, width: qualitySettings.width, height: qualitySettings.height,
        bitrateKbps: qualitySettings.bitrateKbps, cpuOnly: qualitySettings.encoder === 'cpu'
      });
      // The record key was pressed again before zero.
      if (!(await counted) || stopRequestedRef.current) return fail("");

      const output = file;
      const attach = (recorder: MediaRecorder) => {
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = event => { if (event.data.size > 0) output.write(event.data); };
        recorder.onstop = () => {
          const duration = (Date.now() - startTimeRef.current) / 1000;
          mixer.close();
          if (captureAudioMixerRef.current === mixer) captureAudioMixerRef.current = null;
          streamRef.current = null;
        setPreviewStream(null);
          void saveRecording(output, duration);
        };
      };
      // The game or window closed: finish the clip normally instead of recording a frozen picture.
      stream.getVideoTracks()[0].onended = () => latestRef.current.stopRecording();

      startRecorder({
        stream: recordingStream, choice, attach,
        options: { videoBitsPerSecond: qualitySettings.bitrateKbps * 1000 },
        onReplaced: () => {
          startTimeRef.current = Date.now();
          setErrorBanner('The graphics card did not record, so recording continues without it. The first seconds are missing.');
        }
      });
      window.electronAPI?.sendRecordingStarted();
      startTimeRef.current = Date.now();
      isRecordingRef.current = true;
      setIsRecording(true);
      setStatusMessage("RECORDING...");
    } catch (err: any) {
      fail("Failed to start recording: " + truncateError(err));
    } finally {
      isStartingRecordingRef.current = false;
      countdownRef.current = null;
    }
  }

  function chooseSource(id: string) {
    const { sources, setSelectedSource, selectedSourceRef } = getContext();
    const source = sources.find(item => item.id === id);
    if (!source) return;
    setSelectedSource(source);
    selectedSourceRef.current = source;
    window.electronAPI.setCaptureSource(source.id);
  }

  function selectCaptureQuality(quality: '1080p' | '1440p' | '4k') {
    const { isPro, setShowProModal, qualitySettings } = getContext();
    if (quality !== '1080p' && !isPro) {
      setShowProModal(true);
      return;
    }
    const [width, height, bitrateKbps] = quality === '4k' ? [3840, 2160, 40000]
      : quality === '1440p' ? [2560, 1440, 20000]
      : [1920, 1080, 12000];
    updateQualitySettings({ ...qualitySettings, preset: quality === '1080p' ? 'high' : 'custom', width, height, bitrateKbps, fps: 60 });
  }

  function updateQualitySettings(next: RecordingQualitySettings) {
    const { setQualitySettings } = getContext();
    setQualitySettings(next);
    persistQualitySettings(next);
  }

  function toggleRecording() {
    const { clippingActive, setErrorBanner, isRecording, isStartingRecordingRef } = getContext();
    if (!clippingActive) {
      setErrorBanner('Clipping is paused. Enable it in Clip Settings.');
      return;
    }
    if (isRecording || isStartingRecordingRef.current) {
      stopRecording();
    } else {
      startRecording();
    }

  }

  function stopRecording() {
    const { isStartingRecordingRef, stopRequestedRef, countdownRef, mediaRecorderRef, isRecordingRef, setIsRecording } = getContext();
    if (isStartingRecordingRef.current) {
      stopRequestedRef.current = true;
      countdownRef.current?.cancel();
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      playConfiguredChime('stop');
      window.electronAPI.sendRecordingStopped();
      mediaRecorderRef.current.stop();
      isRecordingRef.current = false;
      setIsRecording(false);
    }
  }

  return {
    setAutoClipsEnabled, setAutoClipsSensitivity, hotSwapCaptureSource, selectStreamQuality,
    resolveCaptureSource, refreshCaptureSources, truncateError, playConfiguredChime,
    startReplayBuffer, attachAutoClipMonitor, detachAutoClipMonitor, stopReplayBuffer,
    saveReplayBuffer, startRecording, chooseSource, selectCaptureQuality,
    updateQualitySettings, toggleRecording, stopRecording,
  };
}
