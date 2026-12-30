import { Send, Smile } from "lucide-react";
import AnimatedIcon, {
  AnimatedChatText,
  FREE_EMOTE_KEYS,
  PRO_EMOTE_KEYS,
  UserAnimatedBadge,
  iconLabel,
} from "./components/AnimatedIcon";
import BetaBadge from "./components/BetaBadge";
import { chatFlairStyle, isChatMessage } from './lib/chatPresentation';
import { captureDesktop } from "./lib/desktopCapture";
import { createLiveMixer, requestMicrophone } from "./lib/liveAudio";
import { createLivePassthrough } from "./lib/livePassthrough";
import { releaseBroadcastWebcams, StudioCompositor, syncBroadcastWebcams } from "./lib/studioCompositor";
import { getActiveScene, getStudioLayoutSnapshot, verticalComposition } from "./lib/studioScenes";
import { persistAudioSettings } from "./lib/recordingSettings";
import { supabase } from "./lib/supabase";
import { ensureUsername } from "./lib/username";
import { liveRoom, openHostSignaling, openViewerSignaling, type Signal } from './lib/liveSignaling';
import { joinStream, removalReason, watchForRemoval } from './lib/viewerAccess';
import type { AppBindings } from './useAppState';
import { playChatChime } from "./utils/sound";

type LiveStudioBindings = Pick<AppBindings,
  | 'allowViewerLinks' | 'audioSettings' | 'awardXp' | 'canUseAnimatedIcons'
  | 'chatEmoteOpen' | 'chatSoundMuted' | 'chatSoundMutedRef' | 'clippingActive'
  | 'healthCheckRef' | 'hotSwapCaptureSource' | 'isBroadcasting' | 'isGuest'
  | 'isPro' | 'isSavingLiveClipRef' | 'isSavingLiveRecording' | 'isStartingStream'
  | 'liveBroadcastChannelRef' | 'liveChatChannelRef' | 'liveChatInput' | 'liveChunkQueueRef'
  | 'liveClipBufferRef' | 'liveCompositorRef' | 'livePassthroughRef' | 'liveCaptureRef' | 'liveGame' | 'liveHostChatChannelRef' | 'liveMixerRef'
  | 'liveRecordingSessionRef' | 'liveSwapQueueRef'
  | 'livePassword' | 'livePeakViewersRef' | 'livePeerRef' | 'livePeersRef'
  | 'livePreviewRef' | 'livePrivacy' | 'liveRecorderRef' | 'liveRecordingStartedAtRef'
  | 'liveStartedAtRef' | 'liveStreamRef' | 'liveTitle' | 'liveViewerChannelRef'
  | 'liveViewerIdRef' | 'liveViewersWatchedRef' | 'markCurrentActivity' | 'micMuted'
  | 'openSignIn' | 'pendingPrivateStream' | 'playConfiguredChime' | 'postStreamRecording'
  | 'privateWatchPassword' | 'profileProgress' | 'progression' | 'qualitySettings'
  | 'refreshLibrary' | 'requireAccount' | 'resolveCaptureSource' | 'session'
  | 'setActiveLiveStreams' | 'setActiveView' | 'setAudioSettings' | 'setChatEmoteOpen'
  | 'setChatSoundMuted' | 'setCreatorProfile' | 'setErrorBanner' | 'setHasMic'
  | 'setHostChatMessages' | 'setIsBroadcasting' | 'setIsSavingLiveRecording' | 'setIsStartingStream'
  | 'setLiveChatInput' | 'setLiveChatMessages' | 'setLiveElapsed' | 'setLiveRemoteStream'
  | 'setLiveTab' | 'setMicMuted' | 'setPendingPrivateStream' | 'setPostStreamRecording'
  | 'setPrivateWatchError' | 'setPrivateWatchPassword' | 'setShowExitSavingConfirm' | 'setShowProModal'
  | 'setStreamMuted' | 'setStreamQuality' | 'setSuccessBanner' | 'setWatchQueue'
  | 'setWatchReaction' | 'setWatchSourceMode' | 'setWatchUrlInput' | 'setWatchedStreamMuted'
  | 'setWatchingStream' | 'streamMode' | 'streamMutedRef' | 'streamQuality'
  | 'systemAudioEnabled' | 'trackQuestProgress' | 'truncateError' | 'watchQueue'
  | 'watchSourceMode' | 'watchUrlInput' | 'watchingStream'
>;

export const NO_GAME_AUDIO = 'Windows did not provide game audio for this source. The microphone and picture still work.';
// Newest chunks kept beyond the replay length, so a clean keyframe always precedes the part that is saved.
export const REPLAY_SPARE_CHUNKS = 3;
export const LIVE_CLIP_SECONDS = 30;

// STUN lets broadcaster and viewers on different networks discover their public addresses.
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};


/** Goes up with every stream opened or closed, so a slow join cannot open a stream the viewer already left. */
let watchRequest = 0;
let stopRemovalWatch: (() => void) | null = null;
let hostSignaling: ReturnType<typeof openHostSignaling> | null = null;
let viewerSignaling: ReturnType<typeof openViewerSignaling> | null = null;

/** LiveStudio actions. Dependencies are listed in the binding type below. */
export function createLiveStudioActions(getContext: () => LiveStudioBindings) {
  async function loadActiveStreams() {
    const { setActiveLiveStreams } = getContext();
    try {
      const { data, error } = await supabase
        .from('live_streams')
        .select('*')
        .eq('is_live', true)
        .or('is_private.is.false,is_private.is.null')
        .order('started_at', { ascending: false });
      if (error) throw error;
      let rows: any[] = data || [];
      if (rows.length) {
        const profileResult = await (supabase as any).from('profiles')
          .select('id,name_aura_enabled,name_aura_color,name_color,active_badge,active_icon')
          .in('id', rows.map((row: any) => row.user_id));
        if (!profileResult.error) {
          const profiles = new Map((profileResult.data || []).map((profile: any) => [profile.id, profile]));
          rows = rows.map((row: any) => ({ ...row, ...(profiles.get(row.user_id) || {}) }));
        }
      }
      setActiveLiveStreams(rows);
    } catch (err) {
      console.error('Failed to load live streams:', err);
      setActiveLiveStreams([]);
    }
  }

  function formatLiveElapsed(seconds: number) {
    const hours = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const minutes = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${hours}:${minutes}:${secs}`;
  }

  function extractWatchUrl(input: string) {
    const value = input.trim();
    const youtube = value.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (youtube?.[1]) return `https://www.youtube.com/watch?v=${youtube[1]}`;
    return value;
  }

  function playWatchUrlNow(value = getContext().watchUrlInput) {
    const { setWatchQueue, setWatchUrlInput, isBroadcasting, session } = getContext();
    const url = extractWatchUrl(value);
    if (!url) return;
    setWatchQueue(queue => [url, ...queue.filter(item => item !== url)]);
    setWatchUrlInput('');
    broadcastPlayback('load', url, 0, 1);
    if (isBroadcasting) void supabase.from('live_streams').update({ watch_url: url }).eq('user_id', session?.user?.id);
  }

  function addWatchQueueItem(value = getContext().watchUrlInput) {
    const { watchQueue, setWatchQueue, setWatchUrlInput, isBroadcasting, session, liveBroadcastChannelRef } = getContext();
    const url = extractWatchUrl(value);
    if (!url) return;
    const next = Array.from(new Set([...watchQueue, url]));
    setWatchQueue(next);
    setWatchUrlInput('');
    if (isBroadcasting) {
      void supabase.from('live_streams').update({ watch_queue: next }).eq('user_id', session?.user?.id);
      void liveBroadcastChannelRef.current?.send({ type: 'broadcast', event: 'watch-queue', payload: { queue: next } });
    }
  }

  function advanceWatchQueue() {
    const { watchQueue, setWatchQueue, isBroadcasting, session } = getContext();
    const next = watchQueue.slice(1);
    const url = next[0];
    setWatchQueue(next);
    if (url) broadcastPlayback('load', url, 0, 1);
    if (isBroadcasting) void supabase.from('live_streams').update({ watch_url: url || null, watch_queue: next }).eq('user_id', session?.user?.id);
  }

  function emitWatchReaction(emoji: string) {
    const { setWatchReaction, liveBroadcastChannelRef } = getContext();
    setWatchReaction(emoji);
    window.setTimeout(() => setWatchReaction(current => current === emoji ? null : current), 1800);
    void liveBroadcastChannelRef.current?.send({ type: 'broadcast', event: 'watch-reaction', payload: { emoji } });
  }

  function submitViewerWatchUrl(url: string) {
    const { watchingStream, setWatchUrlInput } = getContext();
    const clean = extractWatchUrl(url);
    if (!clean || watchingStream?.allow_viewer_links === false) return;
    viewerSignaling?.send({ type: 'watch-queue-add', url: clean });
    setWatchUrlInput('');
  }

  async function changeWatchSourceMode(mode: 'link' | 'screen') {
    const { setWatchSourceMode, isBroadcasting, resolveCaptureSource, hotSwapCaptureSource } = getContext();
    setWatchSourceMode(mode);
    if (mode !== 'screen' || !isBroadcasting) return;
    const source = await resolveCaptureSource();
    if (source) await hotSwapCaptureSource(source);
  }

  function broadcastPlayback(action: 'play' | 'pause' | 'seek' | 'load', videoUrl: string, currentTime: number, playbackRate = 1) {
    const { liveBroadcastChannelRef } = getContext();
    if (!liveBroadcastChannelRef.current) return;
    void liveBroadcastChannelRef.current.send({
      type: 'broadcast',
      event: 'watch-playback',
      payload: {
        action,
        videoUrl,
        currentTime,
        playbackRate,
        updatedAt: Date.now()
      }
    });
  }

  async function saveLiveClipSnapshot(requestedSeconds = LIVE_CLIP_SECONDS) {
    const { clippingActive, setErrorBanner, isSavingLiveClipRef, liveClipBufferRef, qualitySettings, trackQuestProgress, progression, refreshLibrary, playConfiguredChime, setSuccessBanner } = getContext();
    if (!clippingActive) {
      setErrorBanner('Clipping is paused. Enable it in Clip Settings.');
      return;
    }
    if (isSavingLiveClipRef.current) return;
    const { header, chunks } = liveClipBufferRef.current;
    if (!header || !chunks.length) {
      setErrorBanner('The stream has only just started. Try again in a moment.');
      return;
    }
    isSavingLiveClipRef.current = true;
    try {
      const targetSeconds = [10, 15, 30].includes(requestedSeconds) ? requestedSeconds : LIVE_CLIP_SECONDS;
      const duration = Math.min(chunks.length + 1, targetSeconds);
      const blob = new Blob([header, ...chunks]);
      const raw = await window.electronAPI.saveVideo({ buffer: new Uint8Array(await blob.arrayBuffer()), duration });
      const compressed = await window.electronAPI.compressVideo({
        inputPath: raw.filePath,
        outputPath: raw.filePath.replace('.webm', '.mp4'),
        duration,
        tailSec: duration,
        quality: qualitySettings
      });
      await window.electronAPI.saveClip({
        filePath: compressed.path,
        title: `Live Clip ${new Date().toLocaleTimeString()}`,
        durationSec: duration,
        source: 'live',
        temporary: true,
        studioLayout: verticalComposition(getActiveScene(getStudioLayoutSnapshot()))
      });
      trackQuestProgress('clip_saved');
      progression.track('clips');
      await refreshLibrary();
      playConfiguredChime('clip');
      setSuccessBanner(`Last ${duration}s saved to your clips.`);
      setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err) {
      console.error('[Live Clip] Background save failed:', err);
      setErrorBanner('Live clip save failed. Your stream is still running.');
    } finally {
      isSavingLiveClipRef.current = false;
    }
  }

  async function syncLiveViewerCount() {
    const { session, livePeersRef, livePeakViewersRef } = getContext();
    if (!session?.user?.id) return;
    const count = livePeersRef.current.size;
    livePeakViewersRef.current = Math.max(livePeakViewersRef.current, count);
    await supabase.from('live_streams').update({ viewer_count: count }).eq('user_id', session.user.id);
  }

  function liveQualitySpec(quality: '720p' | '1080p' | '1440p') {
    if (quality === '1440p') return { width: 2560, height: 1440, maxBitrate: 12_000_000 };
    if (quality === '1080p') return { width: 1920, height: 1080, maxBitrate: 6_000_000 };
    return { width: 1280, height: 720, maxBitrate: 2_500_000 };
  }

  async function applyLiveQuality(quality: '720p' | '1080p' | '1440p') {
    const { isPro, setShowProModal, setStreamQuality, isBroadcasting, liveStreamRef, livePeersRef } = getContext();
    if (quality !== '720p' && !isPro) {
      setShowProModal(true);
      return;
    }
    setStreamQuality(quality);
    if (!isBroadcasting) return;
    const spec = liveQualitySpec(quality);
    const videoTrack = liveStreamRef.current?.getVideoTracks()[0];
    try {
      await videoTrack?.applyConstraints({
        width: { ideal: spec.width },
        height: { ideal: spec.height },
        frameRate: { ideal: 60 }
      });
    } catch (err) {
      console.warn('[Live Quality] Capture constraint update failed:', err);
    }
    for (const peer of livePeersRef.current.values()) {
      for (const sender of peer.getSenders()) {
        if (sender.track?.kind !== 'video') continue;
        const parameters = sender.getParameters();
        parameters.encodings = parameters.encodings?.length
          ? parameters.encodings.map(enc => ({ ...enc, maxBitrate: spec.maxBitrate }))
          : [{ maxBitrate: spec.maxBitrate }];
        void sender.setParameters(parameters).catch((err: any) =>
          console.warn('[Live Quality] Sender bitrate update failed:', err)
        );
      }
    }
  }

  async function startLiveRecording(stream: MediaStream, title: string) {
    const { qualitySettings, liveClipBufferRef, liveChunkQueueRef, liveRecorderRef, liveRecordingStartedAtRef, liveRecordingSessionRef } = getContext();
    const api = window.electronAPI;
    if (!api?.startLiveRecording) return;
    try {
      // The file open is async: if endBroadcast/releaseLiveMedia invalidated
      // the session while it was in flight, open() returns null (and has
      // already discarded the temp file) - never start a recorder then.
      const tempPath = await liveRecordingSessionRef.current.open(
        {
          start: recordingTitle => api.startLiveRecording!(recordingTitle),
          discard: path => api.discardLiveRecording?.(path)
        },
        title
      );
      if (!tempPath) return;
      const candidates = stream.getAudioTracks().length
        ? ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm']
        : ['video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: qualitySettings.bitrateKbps * 1000,
        videoKeyFrameIntervalDuration: 1000
      } as MediaRecorderOptions);
      liveClipBufferRef.current = { header: null, chunks: [] };
      liveChunkQueueRef.current = Promise.resolve();
      recorder.ondataavailable = event => {
        if (!event.data?.size) return;
        const buffer = liveClipBufferRef.current;
        if (!buffer.header) buffer.header = event.data;
        else {
          buffer.chunks.push(event.data);
          if (buffer.chunks.length > LIVE_CLIP_SECONDS + REPLAY_SPARE_CHUNKS) buffer.chunks.shift();
        }
        // One at a time, so chunks always reach the file in order.
        liveChunkQueueRef.current = liveChunkQueueRef.current
          .then(() => event.data.arrayBuffer())
          .then(buffer => window.electronAPI?.writeLiveRecordingChunk(new Uint8Array(buffer)))
          .catch(err => console.error('[Live Recording] Lost a chunk:', err));
      };
      liveRecorderRef.current = recorder;
      liveRecordingStartedAtRef.current = Date.now();
      recorder.start(1000);
    } catch (err) {
      console.error('[Live Recording] Could not start recording:', err);
      liveRecorderRef.current = null;
      liveRecordingStartedAtRef.current = null;
    }
  }

  async function stopLiveRecording() {
    const { liveRecorderRef, liveClipBufferRef, liveChunkQueueRef, liveRecordingStartedAtRef, setErrorBanner } = getContext();
    const recorder = liveRecorderRef.current;
    liveRecorderRef.current = null;
    liveClipBufferRef.current = { header: null, chunks: [] };
    if (!recorder || recorder.state === 'inactive') return null;
    await new Promise<void>(resolve => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    await liveChunkQueueRef.current;
    const result = await window.electronAPI?.stopLiveRecording();
    liveRecordingStartedAtRef.current = null;
    if (result?.incomplete) setErrorBanner('The disk stopped accepting the live recording. The saved portion may be incomplete.');
    if (!result?.tempPath || result.size < 1000) return null;
    return result;
  }

  async function startBroadcast() {
    const {
    session, isGuest, setShowProModal, requireAccount,
    isBroadcasting, isStartingStream, livePrivacy, livePassword,
    setErrorBanner, setIsStartingStream, streamQuality, streamMode,
    watchSourceMode, resolveCaptureSource, systemAudioEnabled, liveStreamRef,
    audioSettings, liveMixerRef, liveCompositorRef, livePassthroughRef, liveCaptureRef, streamMutedRef, setStreamMuted,
    setMicMuted, setHasMic, livePreviewRef, liveTitle,
    liveGame, isPro, watchQueue, allowViewerLinks,
    truncateError, liveStartedAtRef, livePeakViewersRef, liveViewersWatchedRef,
    setLiveElapsed, setHostChatMessages, setIsBroadcasting, markCurrentActivity,
    awardXp, trackQuestProgress, livePeersRef, healthCheckRef,
    setWatchQueue, setWatchReaction, liveBroadcastChannelRef, chatSoundMutedRef,
    liveHostChatChannelRef,
  } = getContext();
    if (!session || isGuest) {
      setShowProModal(false);
      requireAccount('Going live on HypeDrop LIVE');
      return;
    }
    if (isBroadcasting || isStartingStream) return;
    if (livePrivacy === 'private' && !livePassword.trim()) {
      setErrorBanner('Enter a password for the private stream.');
      return;
    }
    setIsStartingStream(true);
    setErrorBanner(null);

    try {
      const username = await ensureUsername(session.user);
      const dimensions = liveQualitySpec(streamQuality);
      const needsScreenCapture = streamMode !== 'watch_together' || watchSourceMode === 'screen';
      const source = needsScreenCapture ? await resolveCaptureSource() : null;
      if (needsScreenCapture && !source) throw new Error('No capture source available');
      let stream: MediaStream;
      if (source) {
        const captured = await captureDesktop({
          sourceId: source.id, width: dimensions.width, height: dimensions.height, fps: 60, audio: systemAudioEnabled
        });
        stream = captured.stream;
        if (captured.audioMissing) setErrorBanner(NO_GAME_AUDIO);
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const context = canvas.getContext('2d');
        if (context) {
          context.fillStyle = '#060709';
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        stream = canvas.captureStream(1);
      }

      liveStreamRef.current = stream;
      liveCaptureRef.current = source ? stream : null;
      const mic = await requestMicrophone(audioSettings);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      liveMixerRef.current = mixer;
      // HypeDrop LIVE Studio compositor: the outgoing program is the canvas
      // render of the active scene (screen + webcam + image + text layers), so
      // WebRTC viewers, the recorder and the clip buffer all see the same
      // composited picture the creator sees in the preview.
      let programStream = mixer.stream;
      if (source) {
        try {
          const compositor = new StudioCompositor({
            width: dimensions.width,
            height: dimensions.height,
            fps: 60
          });
          compositor.attachScreen(stream);
          compositor.start();
          liveCompositorRef.current = compositor;
          // Scene switches are instant while live: every saved scene's cameras
          // must stay acquired for the whole broadcast, even if the studio
          // view unmounts (Settings, Library, ...). Released in releaseLiveMedia.
          syncBroadcastWebcams(getStudioLayoutSnapshot().scenes);
          programStream = new MediaStream([
            ...compositor.stream.getVideoTracks(),
            ...mixer.stream.getAudioTracks()
          ]);
        } catch (compositorError) {
          console.warn('[Live Studio] Compositor unavailable, trying raw passthrough:', compositorError);
          liveCompositorRef.current = null;
          try {
            // No scene compositing, but the program still gets a stable canvas
            // track so recording and viewers survive mid-broadcast source swaps.
            const passthrough = createLivePassthrough({
              width: dimensions.width,
              height: dimensions.height,
              fps: 60
            });
            passthrough.attachScreen(stream);
            passthrough.start();
            livePassthroughRef.current = passthrough;
            programStream = new MediaStream([
              ...passthrough.stream.getVideoTracks(),
              ...mixer.stream.getAudioTracks()
            ]);
          } catch (passthroughError) {
            console.warn('[Live Studio] Passthrough unavailable, streaming raw capture:', passthroughError);
          }
        }
      }
      liveStreamRef.current = programStream;
      streamMutedRef.current = false;
      setStreamMuted(false);
      setMicMuted(false);
      setHasMic(!!mic);
      if (livePreviewRef.current) livePreviewRef.current.srcObject = programStream;
      void startLiveRecording(programStream, liveTitle);
      const startedAt = new Date().toISOString();
      try {
        const liveRow = {
          user_id: session.user.id,
          username,
          title: liveTitle,
          game: liveGame,
          quality: `${streamQuality} 60fps${streamQuality !== '720p' ? ' PRO' : ''}`,
          is_pro: isPro,
          is_live: true,
          started_at: startedAt,
          viewer_count: 0,
          is_private: livePrivacy === 'private',
          stream_password: livePrivacy === 'private' ? livePassword : null,
          stream_mode: streamMode,
          watch_source_mode: watchSourceMode,
          watch_url: watchQueue[0] || null,
          watch_queue: watchQueue,
          allow_viewer_links: allowViewerLinks
        };
        const result = await supabase.from('live_streams').upsert(liveRow, { onConflict: 'user_id' });
        if (result.error) {
          const { watch_source_mode: _sourceMode, allow_viewer_links: _allowLinks, ...compatibleRow } = liveRow;
          const fallback = await supabase.from('live_streams').upsert(compatibleRow, { onConflict: 'user_id' });
          if (fallback.error) throw fallback.error;
        }
      } catch (err: any) {
        setErrorBanner(`Live preview is ready, but stream status failed: ${truncateError(err)}`);
      }

      liveStartedAtRef.current = Date.now();
      livePeakViewersRef.current = 0;
      liveViewersWatchedRef.current = new Set();
      setLiveElapsed(0);
      setHostChatMessages([]);
      setIsBroadcasting(true);
      markCurrentActivity();
      void awardXp(150);
      if (streamMode === 'watch_together') trackQuestProgress('watch_party_joined');

      await hostSignaling?.close();
      const connections = new Map<string, string>();
      const addSuggestedLink = (link: unknown) => {
        if (!allowViewerLinks || typeof link !== 'string') return;
        const url = extractWatchUrl(link);
        if (!url) return;
        setWatchQueue(queue => {
          const next = Array.from(new Set([...queue, url]));
          void supabase.from('live_streams').update({ watch_queue: next }).eq('user_id', session.user.id);
          void roomChannel.send({ type: 'broadcast', event: 'watch-queue', payload: { queue: next } });
          return next;
        });
      };
      const answerViewer = async (from: string, signal: Signal) => {
        if (!liveStreamRef.current) return;
        if (signal.type === 'watch-queue-add') return addSuggestedLink(signal.url);
        let peer = livePeersRef.current.get(from);
        if (signal.type === 'bye') {
          peer?.close();
          livePeersRef.current.delete(from);
          liveViewersWatchedRef.current.add(from);
          void syncLiveViewerCount();
          return;
        }
        // Viewers repeat an offer until they hear back. Answering it twice would break the connection.
        if (signal.type === 'offer' && peer && connections.get(from) === signal.connection) return;
        // Late candidates from a viewer who already left must not open an empty connection.
        if (!peer && signal.type !== 'offer') return;
        // A new offer means the viewer rejoined with a fresh connection, so the old peer is dead.
        if (!peer || signal.type === 'offer') {
          peer?.close();
          peer = new RTCPeerConnection(RTC_CONFIG);
          const viewerPeer = peer;
          viewerPeer.oniceconnectionstatechange = () => {
            healthCheckRef.current?.();
            if (viewerPeer.iceConnectionState === 'disconnected') void syncLiveViewerCount();
            if (viewerPeer.iceConnectionState !== 'failed') return;
            // Report the failure for a while, then forget the connection; it cannot recover.
            window.setTimeout(() => {
              if (livePeersRef.current.get(from) !== viewerPeer) return;
              viewerPeer.close();
              livePeersRef.current.delete(from);
              liveViewersWatchedRef.current.add(from);
              void syncLiveViewerCount();
            }, 10000);
          };
          liveStreamRef.current.getTracks().forEach(track => peer?.addTrack(track, liveStreamRef.current!));
          const qualitySpec = liveQualitySpec(streamQuality);
          peer?.getSenders().forEach(sender => {
            if (sender.track?.kind !== 'video') return;
            const parameters = sender.getParameters();
            parameters.encodings = parameters.encodings?.length
              ? parameters.encodings.map(enc => ({ ...enc, maxBitrate: qualitySpec.maxBitrate }))
              : [{ maxBitrate: qualitySpec.maxBitrate }];
            void sender.setParameters(parameters).catch(() => {});
          });
          peer.onicecandidate = event => {
            if (event.candidate) signaling.send(from, { type: 'ice', connection: signal.connection, data: event.candidate.toJSON() });
          };
          livePeersRef.current.set(from, peer);
          connections.set(from, signal.connection);
          liveViewersWatchedRef.current.add(from);
          void syncLiveViewerCount();
        }
        if (signal.type === 'offer') {
          await peer.setRemoteDescription(new RTCSessionDescription(signal.data));
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          signaling.send(from, {
            type: 'answer',
            connection: signal.connection,
            data: { type: answer.type, sdp: answer.sdp },
            streamMuted: streamMutedRef.current
          });
        } else if (signal.type === 'ice') {
          await peer.addIceCandidate(new RTCIceCandidate(signal.data));
        }
      };
      const signaling = openHostSignaling(supabase, session.user.id, {
        onSignal: answerViewer,
        onEnded: isEnded => {
          let changed = false;
          livePeersRef.current.forEach((peer, from) => {
            if (!isEnded(from)) return;
            peer.close();
            livePeersRef.current.delete(from);
            changed = true;
          });
          if (changed) void syncLiveViewerCount();
        },
        onProblem: setErrorBanner
      });
      hostSignaling = signaling;
      const roomChannel = liveRoom(supabase, session.user.id);
      void Promise.resolve(supabase.realtime.setAuth()).then(() => roomChannel.subscribe());
      liveBroadcastChannelRef.current = roomChannel;

      const chatChannel = supabase
        .channel(`live-chat-${session.user.id}`)
        .on('broadcast', { event: 'chat' }, ({ payload }: any) => {
          if (isChatMessage(payload)) {
            setHostChatMessages(messages => [...messages.slice(-49), payload]);
            if (payload.user_id !== session.user.id && !chatSoundMutedRef.current) playChatChime();
          }
        })
        .subscribe();
      liveHostChatChannelRef.current = chatChannel;
    } catch (err: any) {
      releaseLiveMedia();
      setIsBroadcasting(false);
      setErrorBanner(truncateError(err));
    } finally {
      setIsStartingStream(false);
    }
  }

  function releaseLiveMedia() {
    const { liveStreamRef, liveMixerRef, liveCompositorRef, livePassthroughRef, liveCaptureRef, liveSwapQueueRef, liveRecordingSessionRef } = getContext();
    // Abort queued/in-flight source swaps and any still-opening recording
    // file BEFORE the tracks and temp files are released.
    liveSwapQueueRef.current.invalidate();
    liveRecordingSessionRef.current.invalidate();
    liveCompositorRef.current?.stop();
    liveCompositorRef.current = null;
    livePassthroughRef.current?.stop();
    livePassthroughRef.current = null;
    releaseBroadcastWebcams();
    liveCaptureRef.current?.getTracks().forEach(track => track.stop());
    liveCaptureRef.current = null;
    liveStreamRef.current?.getTracks().forEach(track => track.stop());
    liveStreamRef.current = null;
    liveMixerRef.current?.close();
    liveMixerRef.current = null;
  }

  function toggleStreamMute() {
    const { streamMutedRef, liveMixerRef, setStreamMuted, liveBroadcastChannelRef, session } = getContext();
    const muted = !streamMutedRef.current;
    streamMutedRef.current = muted;
    liveMixerRef.current?.setStreamMuted(muted);
    setStreamMuted(muted);
    void liveBroadcastChannelRef.current?.send({
      type: 'broadcast',
      event: 'audio-state',
      payload: { from: session?.user?.id, streamMuted: muted }
    });
  }

  function setLiveLevel(source: 'game' | 'microphone', level: number) {
    const { audioSettings, setAudioSettings } = getContext();
    const next = { ...audioSettings, levels: { ...audioSettings.levels, [source]: level } };
    setAudioSettings(next);
    persistAudioSettings(next);
  }

  function toggleMicMute() {
    const { liveMixerRef, micMuted, setMicMuted } = getContext();
    liveMixerRef.current?.setMicMuted(!micMuted);
    setMicMuted(!micMuted);
  }

  async function savePostStreamRecording() {
    const { postStreamRecording, isSavingLiveRecording, setIsSavingLiveRecording, qualitySettings, trackQuestProgress, progression, refreshLibrary, setPostStreamRecording, setSuccessBanner, setActiveView, setErrorBanner, truncateError } = getContext();
    if (!postStreamRecording || isSavingLiveRecording) return;
    setIsSavingLiveRecording(true);
    try {
      const entry = await window.electronAPI.saveLiveRecording({ ...postStreamRecording, quality: qualitySettings });
      trackQuestProgress('clip_saved');
      progression.track('clips');
      await refreshLibrary();
      setPostStreamRecording(null);
      setSuccessBanner('Saved to Clips!');
      setTimeout(() => setSuccessBanner(null), 3000);
      setActiveView('library');
    } catch (err: any) {
      setErrorBanner(truncateError(err));
    } finally {
      setIsSavingLiveRecording(false);
    }
  }

  async function confirmExitSaving() {
    const { postStreamRecording, setShowExitSavingConfirm, setIsSavingLiveRecording, setPostStreamRecording } = getContext();
    if (!postStreamRecording) return;
    try {
      await window.electronAPI.cancelLiveSave(postStreamRecording.tempPath);
    } catch (err) {
      console.error('[Live Recording] Could not cancel FFmpeg save:', err);
    } finally {
      setShowExitSavingConfirm(false);
      setIsSavingLiveRecording(false);
      setPostStreamRecording(null);
    }
  }

  async function discardPostStreamRecording() {
    const { postStreamRecording, setPostStreamRecording } = getContext();
    if (!postStreamRecording) return;
    try {
      await window.electronAPI.discardLiveRecording(postStreamRecording.tempPath);
    } catch (err) {
      console.error('[Live Recording] Could not discard temp recording:', err);
    } finally {
      setPostStreamRecording(null);
    }
  }

  async function endBroadcast() {
    const { liveStartedAtRef, livePeersRef, liveBroadcastChannelRef, liveHostChatChannelRef, setIsBroadcasting, setLiveElapsed, setPostStreamRecording, liveTitle, livePeakViewersRef, liveViewersWatchedRef, session, liveSwapQueueRef, liveRecordingSessionRef } = getContext();
    // Invalidate FIRST: a startLiveRecording still awaiting the main-process
    // file open must abort (and discard its temp file) instead of creating a
    // recorder after stopLiveRecording has already looked for one.
    liveSwapQueueRef.current.invalidate();
    liveRecordingSessionRef.current.invalidate();
    const durationSec = liveStartedAtRef.current
      ? Math.max(1, Math.round((Date.now() - liveStartedAtRef.current) / 1000))
      : 1;
    const startedAtDisplay = liveStartedAtRef.current
      ? new Date(liveStartedAtRef.current).toLocaleString()
      : '—';
    const recording = await stopLiveRecording();
    releaseLiveMedia();
    livePeersRef.current.forEach(peer => peer.close());
    livePeersRef.current.clear();
    await hostSignaling?.close();
    hostSignaling = null;
    if (liveBroadcastChannelRef.current) {
      await supabase.removeChannel(liveBroadcastChannelRef.current);
      liveBroadcastChannelRef.current = null;
    }
    if (liveHostChatChannelRef.current) {
      await supabase.removeChannel(liveHostChatChannelRef.current);
      liveHostChatChannelRef.current = null;
    }
    liveStartedAtRef.current = null;
    setIsBroadcasting(false);
    setLiveElapsed(0);
    if (recording?.tempPath) {
      setPostStreamRecording({
        tempPath: recording.tempPath,
        title: liveTitle || 'Live Gameplay',
        durationSec,
        startedAt: startedAtDisplay,
        endedAt: new Date().toLocaleString(),
        viewersWatched: Math.max(livePeakViewersRef.current, liveViewersWatchedRef.current.size)
      });
    }
    if (session?.user?.id) {
      await supabase.from('live_streams').update({
        is_live: false,
        viewer_count: 0,
        stream_password: null
      }).eq('user_id', session.user.id);
    }
  }

  function openCreatorProfile(stream: any) {
    const { setCreatorProfile, setActiveView } = getContext();
    // The profile would otherwise open behind the fullscreen player.
    if (document.fullscreenElement) void document.exitFullscreen();
    setCreatorProfile({ username: stream.username, userId: stream.user_id });
    setActiveView('creator');
  }

  async function watchStream({ joinPassword, ...stream }: any) {
    const {
    setPendingPrivateStream, setPrivateWatchError, setPrivateWatchPassword, isBroadcasting,
    session, setLiveTab, watchingStream, setWatchingStream,
    setLiveChatMessages, liveViewerIdRef, setWatchedStreamMuted, livePeerRef,
    setLiveRemoteStream, liveViewerChannelRef, liveChatChannelRef, trackQuestProgress, setErrorBanner,
  } = getContext();
    if (stream.is_private) {
      setPendingPrivateStream(stream);
      setPrivateWatchError('');
      setPrivateWatchPassword('');
      return;
    }
    // Watching yourself would reuse, and later remove, the host's own channels.
    if (isBroadcasting && stream.user_id === session?.user?.id) {
      setLiveTab('broadcast');
      return;
    }
    // A new start time means the streamer restarted, so the old connection is dead.
    if (watchingStream?.user_id === stream.user_id && watchingStream?.started_at === stream.started_at) return;
    await stopWatching();
    const request = ++watchRequest;
    const userId = session?.user?.id;
    if (!userId && joinPassword) {
      setErrorBanner('Sign in to watch private streams.');
      return;
    }
    // Guests have no account to give a session to.
    if (userId) {
      const access = await joinStream(supabase, stream.user_id, joinPassword);
      if (request !== watchRequest) return;
      if (!access.ok) {
        setErrorBanner(access.reason);
        return;
      }
      if (access.hasSession) stopRemovalWatch = watchForRemoval(supabase, stream.user_id, userId, () => {
        void removalReason(supabase, stream.user_id).then(setErrorBanner);
        void stopWatching();
      });
    }
    setWatchingStream(stream);
    setLiveChatMessages([]);

    const channel = liveRoom(supabase, stream.user_id)
      .on('broadcast', { event: 'audio-state' }, ({ payload }: any) => {
        if (payload?.from === stream.user_id) setWatchedStreamMuted(!!payload.streamMuted);
      })
      .on('broadcast', { event: 'watch-playback' }, ({ payload }: any) => {
        if (!payload?.videoUrl) return;
        // Follow the host to the next video, not only the one that was playing on arrival.
        setWatchingStream((current: any) => current && current.watch_url !== payload.videoUrl
          ? { ...current, watch_url: payload.videoUrl }
          : current);
        window.dispatchEvent(new CustomEvent('hypedrop-watch-playback', { detail: payload }));
      })
      .on('broadcast', { event: 'watch-queue' }, ({ payload }: any) => {
        if (!Array.isArray(payload?.queue)) return;
        setWatchingStream((current: any) => current ? { ...current, watch_queue: payload.queue, watch_url: payload.queue[0] || current.watch_url } : current);
      })
      .on('broadcast', { event: 'watch-reaction' }, ({ payload }: any) => {
        if (payload?.emoji) emitWatchReaction(payload.emoji);
      });
    void Promise.resolve(supabase.realtime.setAuth()).then(() => { if (request === watchRequest) channel.subscribe(); });

    let connection = '';
    const connect = () => {
      const current = livePeerRef.current;
      // Back after a lost connection to the server: the video itself may never have stopped.
      if (current && !['failed', 'disconnected', 'closed'].includes(current.connectionState)) return;
      current?.close();
      const peer = new RTCPeerConnection(RTC_CONFIG);
      const id = connection = Math.random().toString(36).slice(2);
      livePeerRef.current = peer;
      // Without these the offer has no media sections, so the broadcaster cannot send anything back.
      peer.addTransceiver('video', { direction: 'recvonly' });
      peer.addTransceiver('audio', { direction: 'recvonly' });
      peer.ontrack = event => setLiveRemoteStream(event.streams[0] || null);
      peer.onicecandidate = event => {
        if (event.candidate) signaling.send({ type: 'ice', connection: id, data: event.candidate.toJSON() });
      };
      const offer = () => signaling.send({ type: 'offer', connection: id, data: { type: 'offer', sdp: peer.localDescription!.sdp } });
      void peer.createOffer().then(async description => {
        await peer.setLocalDescription(description);
        offer();
        // A stream that just went live may not be listening yet.
        for (let attempt = 0; attempt < 5; attempt++) {
          await new Promise(resolve => window.setTimeout(resolve, 4000));
          if (livePeerRef.current !== peer || peer.remoteDescription || peer.signalingState === 'closed') return;
          offer();
        }
      }).catch(err => console.warn('[Live] Could not open the stream:', err));
    };
    const signaling = openViewerSignaling(supabase, {
      streamerId: stream.user_id,
      userId,
      clientId: liveViewerIdRef.current.toLowerCase(),
      onReady: connect,
      onSignal: async signal => {
        // An answer to an earlier attempt does not fit this connection.
        if (signal.connection !== connection) return;
        if (signal.type === 'answer') {
          setWatchedStreamMuted(!!signal.streamMuted);
          await livePeerRef.current?.setRemoteDescription(new RTCSessionDescription(signal.data));
        } else if (signal.type === 'ice') {
          await livePeerRef.current?.addIceCandidate(new RTCIceCandidate(signal.data));
        }
      },
      onRefused: reason => {
        if (request !== watchRequest) return;
        void stopWatching();
        setErrorBanner(reason);
      }
    });
    viewerSignaling = signaling;
    liveViewerChannelRef.current = channel;

    const chatChannel = supabase
      .channel(`live-chat-${stream.user_id}`)
      .on('broadcast', { event: 'chat' }, ({ payload }: any) => {
        if (isChatMessage(payload)) setLiveChatMessages(messages => [...messages.slice(-49), payload]);
      })
      .subscribe();
    liveChatChannelRef.current = chatChannel;
    if (stream.stream_mode === 'watch_together') trackQuestProgress('watch_party_joined');
  }

  async function unlockPrivateStream() {
    const { pendingPrivateStream, privateWatchPassword, setPrivateWatchError, setPendingPrivateStream } = getContext();
    if (!pendingPrivateStream) return;
    try {
      const { data, error } = await (supabase as any).rpc('verify_stream_password', {
        p_streamer_username: pendingPrivateStream.username,
        p_password: privateWatchPassword
      });
      if (error) throw error;
      if (data !== true) {
        setPrivateWatchError('Incorrect password.');
        return;
      }
      const stream = pendingPrivateStream;
      setPendingPrivateStream(null);
      await watchStream({ ...stream, is_private: false, joinPassword: privateWatchPassword });
    } catch (err: any) {
      setPrivateWatchError(err?.message || 'Could not verify password.');
    }
  }

  async function stopWatching() {
    watchRequest++;
    stopRemovalWatch?.();
    stopRemovalWatch = null;
    const { liveViewerChannelRef, liveChatChannelRef, livePeerRef, setLiveRemoteStream, setWatchedStreamMuted, setWatchingStream } = getContext();
    const signaling = viewerSignaling, channels = [liveViewerChannelRef.current, liveChatChannelRef.current].filter(Boolean);
    // Everything ends right here. The goodbyes below take a moment and must not touch a stream opened meanwhile.
    viewerSignaling = null;
    liveViewerChannelRef.current = null;
    liveChatChannelRef.current = null;
    livePeerRef.current?.close();
    livePeerRef.current = null;
    setLiveRemoteStream(null);
    setWatchedStreamMuted(false);
    setWatchingStream(null);
    await Promise.all([signaling?.close(), ...channels.map(channel => supabase.removeChannel(channel))]);
  }

  async function sendLiveChat(channel: any, setMessages: AppBindings['setLiveChatMessages']) {
    const { liveChatInput, session, setLiveChatInput, profileProgress, trackQuestProgress, setErrorBanner, truncateError } = getContext();
    const text = liveChatInput.trim();
    const user = session?.user;
    if (!user || !text || !channel) return;
    setLiveChatInput('');
    try {
      const username = await ensureUsername(user);
      const payload = {
        user_id: user.id,
        username,
        level: profileProgress.level,
        name_color: profileProgress.nameColor,
        name_glow: profileProgress.nameGlow,
        name_font: profileProgress.nameFont,
        name_aura_enabled: profileProgress.nameAuraEnabled,
        name_aura_color: profileProgress.nameAuraColor,
        active_badge: profileProgress.activeBadge,
        chat_flair: profileProgress.chatFlair,
        active_icon: profileProgress.activeIcon,
        beta_tester: profileProgress.isBetaTester,
        text,
        timestamp: Date.now()
      };
      void channel.send({ type: 'broadcast', event: 'chat', payload });
      setMessages(messages => [...messages.slice(-49), payload]);
      trackQuestProgress('chat_messages');
    } catch (err: any) {
      setLiveChatInput(text);
      setErrorBanner(`Message not sent: ${truncateError(err)}`);
    }
  }

  function renderLiveChat(
    messages: any[],
    send: () => void,
    sizeClass: string,
    streamerId?: string,
    streamerName?: string,
    hostChat = false
  ) {
    const { chatSoundMuted, setChatSoundMuted, chatSoundMutedRef, session, chatEmoteOpen, canUseAnimatedIcons, setLiveChatInput, setChatEmoteOpen, setShowProModal, liveChatInput, openSignIn } = getContext();
    const fromStreamer = (message: any) =>
      message.user_id === streamerId || (!!streamerName && message.username.toLowerCase() === streamerName.toLowerCase());
  return (
      <div className={`${sizeClass} bg-surface border border-line rounded-2xl flex flex-col`}>
        <div className="p-4 border-b border-line flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Live Chat</h3>
            <p className="text-2xs text-dim">Everyone watching can read this</p>
          </div>
          {hostChat && (
            <button
              type="button"
              onClick={() => {
                const muted = !chatSoundMuted;
                setChatSoundMuted(muted);
                chatSoundMutedRef.current = muted;
                localStorage.setItem('hd_chat_sound_muted', String(muted));
              }}
              className={`px-2 py-1 rounded-lg border text-2xs font-bold whitespace-nowrap ${chatSoundMuted ? 'border-amber-500/50 bg-amber-500/10 text-amber-300' : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'}`}
            >
              {chatSoundMuted ? 'Unmute sound' : 'Mute sound'}
            </button>
          )}
        </div>
        {/* column-reverse keeps the newest message in view without scroll bookkeeping */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col-reverse gap-3">
          {messages.map((message, index) => (
            <div key={`${message.timestamp}-${index}`} className="text-xs break-words">
              <span
                className="font-semibold"
                style={{
                  color: Number(message.level || 1) >= 3 && message.name_color ? message.name_color : '#67E8F9',
                  textShadow: Number(message.level || 1) >= 5 && message.name_glow ? '0 0 8px currentColor' : undefined,
                  fontFamily: Number(message.level || 1) >= 7
                    ? message.name_font === 'Mono' ? 'JetBrains Mono, monospace'
                      : message.name_font === 'Orbitron' ? 'Orbitron, sans-serif'
                      : message.name_font === 'Serif' ? 'Georgia, serif'
                      : 'Inter, sans-serif'
                    : undefined,
                  ...chatFlairStyle(message.chat_flair),
                  ...(message.name_aura_enabled ? {
                    color: message.name_aura_color || '#06B6D4',
                    textShadow: `0 0 8px ${message.name_aura_color || '#06B6D4'}, 0 0 18px ${message.name_aura_color || '#06B6D4'}66`
                  } : {})
                }}
              >
                <UserAnimatedBadge icon={message.active_icon} size={14} className="mr-1" />
                {message.username}
              </span>
              {message.active_badge && (
                <span className="ml-1 text-2xs" title={String(message.active_badge)}>{message.active_badge}</span>
              )}
              {message.beta_tester && <BetaBadge className="ml-1 align-middle" />}
              {Number(message.level || 1) > 1 && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-amber-500/15 text-2xs font-bold text-amber-300">LVL {message.level}</span>
              )}
              {Number(message.level || 1) >= 10 && (
                <span className="ml-1 text-2xs" title="Crown flair">👑</span>
              )}
              {fromStreamer(message) && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-signal/15 text-2xs font-bold text-signal">(Streamer)</span>
              )}
              <p className="text-soft mt-0.5"><AnimatedChatText text={message.text} /></p>
            </div>
          )).reverse()}
        </div>
        <div className="p-3 border-t border-line flex gap-2">
          {session?.user ? (
            <div className="relative flex min-w-0 flex-1 gap-2">
              {chatEmoteOpen && (
                <div className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-2xl border border-line bg-sheet p-3 shadow-2xl">
                  <p className="mb-2 text-2xs font-bold uppercase tracking-wider text-dim">Emotes</p>
                  <div className="grid grid-cols-5 gap-1">
                    {[...FREE_EMOTE_KEYS, ...(canUseAnimatedIcons ? PRO_EMOTE_KEYS : [])].map(key => (
                      <button
                        key={key}
                        title={iconLabel(key)}
                        onClick={() => {
                          setLiveChatInput(value => `${value ? `${value} ` : ''}:${key}:`);
                          setChatEmoteOpen(false);
                        }}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-well transition-colors hover:border-soft"
                      >
                        <AnimatedIcon icon={key} size={17} />
                      </button>
                    ))}
                  </div>
                  {!canUseAnimatedIcons && PRO_EMOTE_KEYS.length > 0 && (
                    <button
                      onClick={() => { setChatEmoteOpen(false); setShowProModal(true); }}
                      className="mt-2 w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-2xs font-bold text-amber-300 hover:bg-amber-500/20"
                    >
                      Unlock PRO emotes
                    </button>
                  )}
                </div>
              )}
              <button
                onClick={() => setChatEmoteOpen(open => !open)}
                aria-label="Insert an emote"
                aria-expanded={chatEmoteOpen}
                className={`grid h-[34px] w-[34px] flex-shrink-0 place-items-center rounded-lg border ${chatEmoteOpen ? 'border-ice bg-iris/30 text-white' : 'border-line bg-well text-soft hover:text-white'}`}
              >
                <Smile size={15} />
              </button>
              <input
                value={liveChatInput}
                onChange={e => setLiveChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') send(); }}
                maxLength={240}
                placeholder="Say something..."
                className="min-w-0 flex-1 bg-well border border-line rounded-lg px-3 py-2 text-xs"
              />
              <button onClick={send} className="px-3 rounded-lg bg-ice text-ink"><Send size={15} aria-label="Send" /></button>
            </div>
          ) : (
            <button onClick={openSignIn} className="w-full py-2 rounded-lg bg-signal hover:bg-signal/80 text-xs font-bold">
              Sign in to comment in Live Chat
            </button>
          )}
        </div>
      </div>
    );
  }

  return {
    loadActiveStreams, formatLiveElapsed, extractWatchUrl,
    playWatchUrlNow, addWatchQueueItem, advanceWatchQueue, emitWatchReaction,
    submitViewerWatchUrl, changeWatchSourceMode, broadcastPlayback, saveLiveClipSnapshot,
    syncLiveViewerCount, liveQualitySpec, applyLiveQuality, startLiveRecording,
    stopLiveRecording, startBroadcast, releaseLiveMedia, toggleStreamMute,
    setLiveLevel, toggleMicMute, savePostStreamRecording, confirmExitSaving,
    discardPostStreamRecording, endBroadcast, openCreatorProfile, watchStream,
    unlockPrivateStream, stopWatching, sendLiveChat, renderLiveChat,
  };
}
