import { Minus, Square, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import AppModals from "./components/AppModals";
import { nameAuraStyle } from './lib/chatPresentation';
import { settingsGroups, settingsItems, type SettingsTab } from './lib/settingsNavigation';


import Backdrop from "./components/Backdrop";
import CaptureBar from "./components/CaptureBar";
import Celebrations from "./components/Celebrations";
import ClipPublisher from "./components/ClipPublisher";
import ClipTrimmer from "./components/ClipTrimmer";
import HighlightStudio from "./components/HighlightStudio";
import { markMoment } from "./lib/highlights";
import Countdown from "./components/Countdown";
import CreatorProfile from "./components/CreatorProfile";
import HypeReelFeed from "./components/HypeReelFeed";
import NavRail from "./components/NavRail";
import PulseField from "./components/PulseField";
import ReportBugModal from "./components/ReportBugModal";
import UpdatePill from "./components/UpdatePill";
import WelcomeScreen from "./components/WelcomeScreen";
import { releaseNotes } from "./data/releaseNotes";
import { markActivity } from "./lib/activity";
import { createHealthMonitor } from "./lib/broadcastHealth";
import { watchGoLiveAlerts } from "./lib/follows";
import { formatProTimeLeft, isEffectivePro } from "./lib/profileProgress";
import { pulse, revealFrom } from "./lib/pulse";
import { supabase } from "./lib/supabase";
import { ensureUsername } from "./lib/username";
import HubViews from './views/HubViews';
import LiveStudioView from './views/LiveStudioView';
import SettingsView from './views/SettingsView';

import { useAppState, type AppActions, type AppBindings, type Hotkeys } from './useAppState';

declare global {
  interface Window {
    __testUpdater?: (state: 'idle' | 'available' | 'downloading' | 'downloaded', percent?: number) => void;
    electronAPI: {
      mirrorBugReport: (url: string, payload: unknown) => Promise<void>;
    minimizeWindow: () => void;
    toggleMaximizeWindow: () => void;
    closeWindow: () => void;
      getAppVersion: () => Promise<string>;
      getClipThumbnail: (filePath: string) => Promise<string | null>;
      getSources: () => Promise<any[]>;
      setCaptureSource: (sourceId: string) => void;
      getClipsLocation: () => Promise<{ clipsLocation: string }>;
      chooseClipsLocation: () => Promise<{ clipsLocation: string; changed: boolean }>;
      openClipsLocation: (location: string) => Promise<string>;
      getDiskSpace: () => Promise<{ freeBytes: number; totalBytes: number; clipsBytes: number; clipsLocation: string }>;
      setClippingActive: (active: boolean) => void;
      startLiveRecording: (title: string) => Promise<string>;
      writeLiveRecordingChunk: (bytes: Uint8Array) => void;
      openCaptureFile: () => Promise<string>;
      writeCaptureFile: (id: string, bytes: Uint8Array) => Promise<void>;
      closeCaptureFile: (id: string, discard?: boolean) => Promise<{ filePath: string; size: number } | null>;
      setLiveActive: (active: boolean) => void;
      setUpdateActivity: (busy: boolean) => void;
      getHotkeys: () => Promise<Hotkeys>;
      setHotkey: (action: 'record' | 'replay' | 'marker', accelerator: string) => Promise<Hotkeys & { ok: boolean }>;
      onMarkMoment: (callback: (takenKey?: string) => void) => () => void;
      markMoment: (seconds: number) => Promise<{ ok: boolean; count: number }>;
      onBeforeQuit: (callback: () => Promise<void>) => () => void;
      stopLiveRecording: () => Promise<{ tempPath: string | null; size: number; incomplete?: boolean }>;
      saveLiveRecording: (data: any) => Promise<any>;
      discardLiveRecording: (tempPath: string) => Promise<any>;
      cancelLiveSave: (tempPath: string) => Promise<any>;
      compressVideo: (data: any) => Promise<any>;
      saveVideo: (data: any) => Promise<any>;
      onRecordingStatus: (callback: (isRecording: boolean) => void) => () => void;
      checkForUpdates: () => Promise<any>;
      downloadUpdate: () => Promise<any>;
      installUpdate: () => void;
      getUpdateStatus: () => Promise<{ state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }>;
      onUpdaterStatus: (callback: (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }) => void) => () => void;
      onUpdateStatus: (callback: (status: any) => void) => () => void;
      sendRecordingStarted: () => void;
      sendRecordingCountdown: () => void;
      sendRecordingStopped: () => void;
      installUpdateNow: () => void;
      publishClip: (data: any) => Promise<any>;
      onSaveReplayHotkey: (callback: () => void) => () => void;
      notifyReplaySaved: (seconds: number) => void;
      listLibrary: () => Promise<any>;
      saveClip: (data: any) => Promise<any>;
      toggleFavorite: (id: string) => Promise<any>;
      markUnpublished: (id: string) => Promise<any>;
      deleteClip: (id: string) => Promise<any>;
      importClip: () => Promise<any>;
      quitApp: () => void;
      uninstallApp: () => Promise<{ success: boolean; message?: string }>;
      detectGame?: () => Promise<any>;
      showReadyToClip?: (data: { game?: string; thumbnail?: string; icon?: string; bufferSeconds?: number }) => void;
      trimClip?: (data: { inputPath: string; startSec: number; endSec: number }) => Promise<any>;
      exportHypereel?: (data: { inputPath: string; startSec?: number; endSec?: number; mode?: 'center' | 'blur'; caption?: string; focusX?: number; focusY?: number }) => Promise<any>;
      resolveAutoClip?: (id: string, keep: boolean) => Promise<any>;
      onAuthCallback?: (callback: (url: string) => void) => () => void;
      startOAuth?: (url: string) => Promise<any>;
      openExternal?: (url: string) => void;
      getVideoGpus?: () => Promise<string[]>;
    };
    api?: {
      checkForUpdates?: () => Promise<any>;
      downloadUpdate?: () => Promise<any>;
      installUpdate?: () => void;
      onUpdaterStatus?: (callback: (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded'; version?: string; percent?: number; message?: string }) => void) => () => void;
      onAuthCallback?: (callback: (url: string) => void) => () => void;
      startOAuth?: (url: string) => Promise<any>;
    };
  }
}

import { createAccountActions } from './accountActions';
import { createCaptureActions } from './captureActions';
import { createClipLibraryActions } from './clipLibraryActions';
import { createLiveStudioActions } from './liveStudioActions';
import { publicStreamsOnly } from './lib/liveAudience';

export default function App() {
  const [updateNotes, setUpdateNotes] = useState<{ version?: string; title: string; highlights: string[] } | null>(null);
  const [showUpdateNotes, setShowUpdateNotes] = useState(false);
  const state = useAppState();
  const {
    showLiveModal, setShowLiveModal, hasDismissedModal, setHasDismissedModal,
    activeView, setActiveView, session, setSession,
    isModerator, setIsModerator, sources, setSources,
    isRecording, setIsRecording, recordingElapsed, setRecordingElapsed,
    countdown, setCountdown, previewStream, setPreviewStream,
    selectedSource, setSelectedSource, compressedVideo, setCompressedVideo,
    isPublishing, setIsPublishing, statusMessage, setStatusMessage,
    errorBanner, setErrorBanner, successBanner, setSuccessBanner,
    updateState, setUpdateState, downloadPercent, setDownloadPercent,
    updateVersion, setUpdateVersion, updateError, setUpdateError,
    updateStatusKnown, setUpdateStatusKnown, updateChecking, setUpdateChecking,
    appVersion, setAppVersion, detectedGame, setDetectedGame,
    trimmingClip, setTrimmingClip, isPro, setIsPro,
    profileProgress, setProfileProgress, questsShopData, setQuestsShopData,
    questsLoading, setQuestsLoading, questAction, setQuestAction,
    audioSettings, setAudioSettings, qualitySettings, setQualitySettings,
    detectedGpus, setDetectedGpus, showProModal, setShowProModal,
    billingCycle, setBillingCycle, checkoutBanner, setCheckoutBanner,
    captureQuality, clipFps, audioInputKey, clippingActive,
    setClippingActive, clipsLocation, setClipsLocation, diskSpace,
    setDiskSpace, settingsTab, setSettingsTab, settingsSearch,
    setSettingsSearch, autoGameCapture, setAutoGameCapture, systemAudioEnabled,
    setSystemAudioEnabled, captureChimesEnabled, setCaptureChimesEnabled, readyCardEnabled,
    setReadyCardEnabled, librarySearch, setLibrarySearch, librarySort,
    setLibrarySort, featuredGame, setFeaturedGame, challengeFilter,
    setChallengeFilter, challengeSearch, setChallengeSearch, profileTab,
    setProfileTab, profileAccent, setProfileAccent, hotkeys,
    setHotkeys, lawsModalOpen, setLawsModalOpen, showBugReport,
    setShowBugReport, checklistCollapsed, setChecklistCollapsed, chatCollapsed,
    setChatCollapsed, aspectMode, setAspectMode, showChecklist,
    setShowChecklist, activitySnapshot, setActivitySnapshot, showLawsModal,
    setShowLawsModal, liveTab, setLiveTab, isBroadcasting,
    setIsBroadcasting, streamQuality, setStreamQuality, liveTitle,
    setLiveTitle, liveGame, setLiveGame, livePrivacy,
    setLivePrivacy, livePassword, setLivePassword, streamMode,
    setStreamMode, watchUrlInput, setWatchUrlInput, watchQueue,
    setWatchQueue, watchSourceMode, setWatchSourceMode, allowViewerLinks,
    setAllowViewerLinks, watchReaction, setWatchReaction, privateWatchPassword,
    setPrivateWatchPassword, privateWatchError, setPrivateWatchError, pendingPrivateStream,
    setPendingPrivateStream, isStartingStream, setIsStartingStream, activeLiveStreams,
    setActiveLiveStreams, watchingStream, setWatchingStream, liveRemoteStream,
    setLiveRemoteStream, liveChatMessages, setLiveChatMessages, hostChatMessages,
    setHostChatMessages, liveChatInput, setLiveChatInput, chatEmoteOpen,
    setChatEmoteOpen, liveElapsed, setLiveElapsed, streamMuted,
    setStreamMuted, micMuted, setMicMuted, hasMic,
    setHasMic, watchedStreamMuted, setWatchedStreamMuted, creatorProfile,
    setCreatorProfile, liveAlert, setLiveAlert, broadcastHealth,
    setBroadcastHealth, chatSoundMuted, setChatSoundMuted, postStreamRecording,
    setPostStreamRecording, isSavingLiveRecording, setIsSavingLiveRecording, showExitSavingConfirm,
    setShowExitSavingConfirm, followTarget, follow, replayEnabled,
    setReplayEnabled, replayDurationSec, setReplayDurationSec, replayBufferedSec,
    setReplayBufferedSec, autoClipsEnabled, setAutoClipsEnabledState, autoClipsSensitivity,
    setAutoClipsSensitivityState, showWelcome, setShowWelcome, showWhatsNew,
    setShowWhatsNew, showReleaseNotes, setShowReleaseNotes, isGuest,
    setIsGuest, libraryData, setLibraryData, libraryLoaded,
    setLibraryLoaded, libraryFilter, setLibraryFilter, isLibraryCollapsed,
    setIsLibraryCollapsed, progression, quietApp, latestRef,
    scrollRef, pageRef, countdownRef, stopRequestedRef,
    replayRunRef, isSavingReplayRef, startTimeRef, selectedSourceRef,
    mediaRecorderRef, streamRef, captureAudioMixerRef, replayRecorderRef,
    replayStreamRef, replayAudioMixerRef, headerChunkRef, rollingChunksRef,
    replayEnabledRef, replayDurationSecRef, autoClipsEnabledRef, autoClipsSensitivityRef,
    autoClipTimerRef, autoClipDetachRef, autoClipLoudStreakRef, lastAutoClipAtRef,
    prevDetectedRef, isRecordingRef, isStartingRecordingRef, liveStreamRef,
    liveMixerRef, liveCompositorRef, streamMutedRef, liveRecorderRef, liveRecordingStartedAtRef,
    liveClipBufferRef, isSavingLiveClipRef, liveChunkQueueRef, chatSoundMutedRef,
    healthCheckRef, livePreviewRef, liveWatchVideoRef, liveBroadcastChannelRef,
    liveViewerChannelRef, liveChatChannelRef, liveHostChatChannelRef, livePeerRef,
    livePeersRef, liveStartedAtRef, livePeakViewersRef, liveViewersWatchedRef,
    isBroadcastingRef, liveViewerIdRef, formData, setFormData,
  } = state;
  // Derived values are read lazily because some are calculated below the action setup.
  const getContext = (): AppBindings => ({
    ...state,
    ...actions,
    get canUseAnimatedIcons() { return canUseAnimatedIcons; },
    get autoClips() { return autoClips; },
    get liveUsername() { return liveUsername; },
    get proPassTimeLeft() { return proPassTimeLeft; },
    get updateProps() { return updateProps; },
    get canModerate() { return canModerate; },
    get accountSettingsItems() { return accountSettingsItems; }
  });
  const capture = createCaptureActions(getContext);
  const liveStudio = publicStreamsOnly(getContext, createLiveStudioActions);
  const clipLibrary = createClipLibraryActions(getContext);
  const account = createAccountActions(getContext);
  const markThisMoment = () => void markMoment({
    startedAt: liveRecordingStartedAtRef.current,
    mark: window.electronAPI.markMoment,
    onMarked: message => {
      setSuccessBanner(message);
      setTimeout(() => setSuccessBanner(null), 3000);
    },
    onProblem: setErrorBanner
  });
  const actions: AppActions = { ...capture, ...liveStudio, ...clipLibrary, ...account };
  const {
    setAutoClipsEnabled, setAutoClipsSensitivity, checkModerator, handleSignOut,
    refreshLibrary, refreshDiskSpace, formatBytes, loadActiveStreams,
    formatLiveElapsed, hotSwapCaptureSource, extractWatchUrl,
    playWatchUrlNow, addWatchQueueItem, advanceWatchQueue, emitWatchReaction,
    submitViewerWatchUrl, changeWatchSourceMode, broadcastPlayback, saveLiveClipSnapshot,
    syncLiveViewerCount, liveQualitySpec, applyLiveQuality, startLiveRecording,
    stopLiveRecording, markCurrentActivity, refreshAccountProgress, updateNameAura,
    updateActiveIcon, refreshQuests, trackQuestProgress, handleClaimQuest,
    handleRedeemReward, openSponsoredOffer, awardXp, startBroadcast,
    releaseLiveMedia, toggleStreamMute, setLiveLevel, toggleMicMute,
    savePostStreamRecording, confirmExitSaving, discardPostStreamRecording, endBroadcast,
    openCreatorProfile, watchStream, unlockPrivateStream, stopWatching,
    sendLiveChat, renderLiveChat, selectStreamQuality, resolveCaptureSource,
    refreshCaptureSources, truncateError, playConfiguredChime, startReplayBuffer,
    attachAutoClipMonitor, detachAutoClipMonitor, stopReplayBuffer, saveReplayBuffer,
    startRecording, saveRecording, openInPublisher, chooseSource,
    clipActions, selectCaptureQuality, updateQualitySettings, toggleRecording,
    stopRecording, requireAccount, handlePublish, handleImport,
    resolveAutoClip, toggleFavorite, deleteClip, unpublishClip, quickRepair,
    diagnosticReport, bugDiagnostics, openBugReport, handleSettingsSearch,
    openSignIn, handleProUpgrade, settingsCard, renderSettingsCard,
  } = actions;
  latestRef.current = { startRecording, stopRecording, saveReplayBuffer, startReplayBuffer, saveLiveClipSnapshot, endBroadcast, session, allowViewerLinks };
  const updateActivityBusy = isRecording || countdown !== null || isBroadcasting || isStartingStream ||
    !!watchingStream || isSavingLiveRecording || !!postStreamRecording;
  useLayoutEffect(() => {
    window.electronAPI?.setUpdateActivity?.(updateActivityBusy);
  }, [updateActivityBusy]);

  
  useEffect(() => {
    window.electronAPI?.getAppVersion()
      .then(version => {
        setAppVersion(version);
        const previousVersion = localStorage.getItem('hypedrop_last_seen_version');
        const hasNotes = releaseNotes.some(note => note.version.replace(/^v/i, '') === version.replace(/^v/i, ''));
        if (previousVersion !== version && hasNotes) setShowWhatsNew(true);
        localStorage.setItem('hypedrop_last_seen_version', version);
      })
      .catch(() => setAppVersion('unknown'));
    refreshLibrary();
    void window.electronAPI?.getVideoGpus?.().then(setDetectedGpus).catch(() => {});
    Promise.all([
      window.electronAPI?.getClipsLocation?.(),
      window.electronAPI?.getDiskSpace?.()
    ]).then(([location, space]) => {
      if (location?.clipsLocation) setClipsLocation(location.clipsLocation);
      if (space) setDiskSpace(space);
    }).catch(() => {});
    // Check supabase session if any
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session) {
          setSession(data.session);
          checkModerator(data.session.user.id);
        }
      } catch (err) {
        console.error('Failed to restore Supabase session:', err);
      }
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event: any, sess: any) => {
      setSession((prev: any) => {
        if (
          prev?.access_token === sess?.access_token &&
          prev?.user?.id === sess?.user?.id &&
          prev?.user?.updated_at === sess?.user?.updated_at
        ) {
          return prev;
        }
        return sess;
      });
      if (sess?.user?.id) {
        checkModerator(sess.user.id);
      } else {
        setIsModerator(false);
      }
    });

    const handleAuthCallback = async (callbackUrl: string) => {
      try {
        const url = new URL(callbackUrl);
        const code = url.searchParams.get('code');
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          if (data?.session) {
            setSession(data.session);
            setShowWelcome(false);
            setIsGuest(false);
            checkModerator(data.session.user.id);
            localStorage.setItem('hypedrop_seen_welcome', 'true');
            localStorage.removeItem('hd_guest');
          }
        } else if (url.hash) {
          const hashParams = new URLSearchParams(url.hash.slice(1));
          const access_token = hashParams.get('access_token');
          const refresh_token = hashParams.get('refresh_token');
          if (access_token && refresh_token) {
            const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
            if (error) throw error;
            if (data?.session) {
              setSession(data.session);
              setShowWelcome(false);
              setIsGuest(false);
              checkModerator(data.session.user.id);
              localStorage.setItem('hypedrop_seen_welcome', 'true');
              localStorage.removeItem('hd_guest');
            }
          }
        }
      } catch (err) {
        console.error("Auth callback error:", err);
      }
    };

    const cleanupElectronAPI = (window as any).electronAPI?.onAuthCallback ? (window as any).electronAPI.onAuthCallback(handleAuthCallback) : undefined;

    window.electronAPI.getSources().then(sources => {
      setSources(sources);
      if (sources.length > 0) {
        setSelectedSource(sources[0]);
        selectedSourceRef.current = sources[0];
        window.electronAPI.setCaptureSource(sources[0].id);
      }
    });

    const cleanupRecordingStatus = window.electronAPI?.onRecordingStatus((status: boolean) => {
      if (localStorage.getItem('hd_clipping_active') === 'false') {
        window.electronAPI?.sendRecordingStopped();
        return;
      }
      if (isBroadcastingRef.current) {
        void latestRef.current.saveLiveClipSnapshot();
      } else if (status) {
        latestRef.current.startRecording();
      } else {
        latestRef.current.stopRecording();
      }
    });
    window.electronAPI?.setClippingActive(localStorage.getItem('hd_clipping_active') !== 'false');
    void window.electronAPI?.getHotkeys().then(current => {
      setHotkeys(current);
      if (current.taken.length) {
        setErrorBanner(`${current.taken.join(' and ')} is already used by another program. Choose another key in Settings → Keybinds.`);
      }
    }).catch(() => {});

    const cleanupMarkMoment = window.electronAPI?.onMarkMoment?.(takenKey => {
      if (takenKey) {
        setErrorBanner(`${takenKey} is already used by another program, so it cannot mark moments. Choose another key in Settings → Keybinds.`);
        return;
      }
      markThisMoment();
    });

    const cleanupBeforeQuit = window.electronAPI?.onBeforeQuit(async () => {
      const userId = latestRef.current.session?.user?.id;
      if (!isBroadcastingRef.current || !userId) return;
      await (supabase as any).from('live_streams').update({ is_live: false, viewer_count: 0, stream_password: null }).eq('user_id', userId);
    });

    const handleUpdaterStatus = (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string; notes?: { title: string; highlights: string[] } }) => {
      if (status.state === 'available' || (status.state === 'downloading' && status.notes)) {
        setUpdateNotes({ version: status.version, title: status.notes?.title || 'HypeDrop Studio update', highlights: status.notes?.highlights || [] });
        if (status.state === 'available') setShowUpdateNotes(true);
      }
      if (status.state === 'idle' || status.state === 'error') setShowUpdateNotes(false);
      setUpdateStatusKnown(true);
      // An idle status that carries a message is the "checking for updates" ping: it resets stale
      // states but must not count as a confirmed "Up to date".
      setUpdateChecking(status.state === 'idle' && !!status.message);
      if (status.state) setUpdateState(status.state);
      if (typeof status.percent === 'number') setDownloadPercent(status.percent);
      if (status.version) setUpdateVersion(status.version);
      // Only an error carries a message; every other status clears any previous failure.
      setUpdateError(status.state === 'error' ? (status.message || 'Update failed') : null);
    };

    const cleanupUpdate = window.electronAPI?.onUpdaterStatus 
      ? window.electronAPI.onUpdaterStatus(handleUpdaterStatus)
      : (window.electronAPI?.onUpdateStatus ? window.electronAPI.onUpdateStatus((s: any) => {
          setUpdateStatusKnown(true);
          setUpdateChecking(false);
          if (s.state === 'ready') setUpdateState('downloaded');
          else if (s.state) setUpdateState(s.state);
          if (s.percent) setDownloadPercent(s.percent);
          if (s.version) setUpdateVersion(s.version);
          setUpdateError(s.state === 'error' ? (s.message || 'Update failed') : null);
        }) : () => {});

    // The startup check can finish before this view mounts, so read the current status once.
    void window.electronAPI?.getUpdateStatus?.().then(handleUpdaterStatus).catch(() => {});

    if (import.meta.env.DEV) {
      (window as any).__testUpdater = (state: 'idle' | 'available' | 'downloading' | 'downloaded', percent = 0) => {
        setUpdateState(state);
        setDownloadPercent(percent);
        console.log('[TestUpdater] set state:', state, percent);
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey && e.shiftKey && e.code === 'KeyU') {
          e.preventDefault();
          setUpdateState(prev => {
            if (prev === 'idle') return 'available';
            if (prev === 'available') {
              setDownloadPercent(64);
              return 'downloading';
            }
            if (prev === 'downloading') return 'downloaded';
            return 'idle';
          });
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      var cleanupDevUpdater = () => {
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      var cleanupDevUpdater = () => {};
    }

    const cleanupReplayHotkey = window.electronAPI.onSaveReplayHotkey(() => {
      if (localStorage.getItem('hd_clipping_active') === 'false') return;
      latestRef.current.saveReplayBuffer();
    });

  return () => {
      cleanupUpdate();
      cleanupReplayHotkey();
      cleanupElectronAPI?.();
      cleanupRecordingStatus?.();
      cleanupBeforeQuit?.();
      cleanupMarkMoment?.();
      authListener?.subscription?.unsubscribe();
      stopReplayBuffer();
      cleanupDevUpdater();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    ensureUsername(session.user).catch(err => console.error('Failed to assign a default username:', err));
    void refreshAccountProgress();
    void refreshQuests();
  }, [session?.user?.id]);

  // Refresh roles/icons whenever Settings opens so head-mod state is never stale.
  useEffect(() => {
    if (activeView === 'settings' && session?.user?.id) void refreshAccountProgress();
  }, [activeView, session?.user?.id]);

  useEffect(() => {
    if (!session?.user) {
      setIsPro(false);
      setQuestsShopData({ quests: [], rewards: [], unclaimedCount: 0 });
      return;
    }
    const updateEffectivePro = () => setIsPro(isEffectivePro(profileProgress));
    updateEffectivePro();
    const interval = window.setInterval(updateEffectivePro, 60000);
  return () => window.clearInterval(interval);
  }, [session?.user?.id, profileProgress.isPro, profileProgress.proExpiresAt]);

  const shownViewRef = useRef(activeView);
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
    if (shownViewRef.current === activeView) return;
    shownViewRef.current = activeView;
    pulse({ power: 0.9 });
    if (pageRef.current) revealFrom(pageRef.current);
  }, [activeView]);

  useEffect(() => {
    if (!isRecording) {
      setRecordingElapsed(0);
      return;
    }
    const interval = window.setInterval(() => {
      if (startTimeRef.current) {
        setRecordingElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 1000);
  return () => window.clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    const owner = session?.user?.id || 'guest';
    setActivitySnapshot(markActivity(owner));
    if (session?.user?.id) {
      const xpDay = `hd_daily_xp_${session.user.id}_${new Date().toISOString().slice(0, 10)}`;
      if (!localStorage.getItem(xpDay)) {
        localStorage.setItem(xpDay, '1');
        void awardXp(50);
      }
    }
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user) return;
    return watchGoLiveAlerts(session.user.id, setLiveAlert);
  }, [session?.user?.id]);

  useEffect(() => {
    isBroadcastingRef.current = isBroadcasting;
    window.electronAPI?.setLiveActive(isBroadcasting);
  }, [isBroadcasting]);

  useEffect(() => {
    if (!isSavingLiveRecording) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowExitSavingConfirm(true);
      }
    };
    window.addEventListener('keydown', handleEscape);
  return () => window.removeEventListener('keydown', handleEscape);
  }, [isSavingLiveRecording]);

  useEffect(() => {
    if (!isBroadcasting) {
      setBroadcastHealth(null);
      return;
    }
    const check = createHealthMonitor();
    let cancelled = false;
    const run = async () => {
      const result = await check([...livePeersRef.current.values()], liveStreamRef.current?.getVideoTracks()[0]);
      if (!cancelled) setBroadcastHealth(result);
    };
    healthCheckRef.current = () => void run();
    void run();
    const interval = window.setInterval(run, 2000);
  return () => {
      cancelled = true;
      healthCheckRef.current = null;
      window.clearInterval(interval);
    };
  }, [isBroadcasting]);

  useEffect(() => {
    if (!isBroadcasting) return;
    const interval = window.setInterval(() => {
      if (liveStartedAtRef.current) {
        setLiveElapsed(Math.floor((Date.now() - liveStartedAtRef.current) / 1000));
      }
    }, 1000);
  return () => window.clearInterval(interval);
  }, [isBroadcasting]);

  useEffect(() => {
    if (!isBroadcasting) return;
    const interval = window.setInterval(() => {
      trackQuestProgress('stream_minutes', 5);
    }, 5 * 60 * 1000);
  return () => window.clearInterval(interval);
  }, [isBroadcasting, session?.user?.id]);

  useEffect(() => {
    const syncPlayback = (event: Event) => {
      const payload = (event as CustomEvent<any>).detail;
      if (!payload) return;
      const video = liveWatchVideoRef.current;
      if (video && video.src) {
        if (payload.playbackRate) video.playbackRate = payload.playbackRate;
        if (typeof payload.currentTime === 'number' && Math.abs(video.currentTime - payload.currentTime) > 1.25) video.currentTime = payload.currentTime;
        if (payload.action === 'play' || payload.action === 'load') void video.play().catch(() => {});
        if (payload.action === 'pause') video.pause();
        return;
      }
      const iframe = document.querySelector<HTMLIFrameElement>('[data-watch-iframe="true"]');
      iframe?.contentWindow?.postMessage(JSON.stringify({
        event: 'command',
        func: payload.action === 'play' ? 'playVideo' : payload.action === 'pause' ? 'pauseVideo' : 'seekTo',
        args: payload.action === 'seek' ? [payload.currentTime || 0, true] : []
      }), '*');
    };
    window.addEventListener('hypedrop-watch-playback', syncPlayback);
  return () => window.removeEventListener('hypedrop-watch-playback', syncPlayback);
  }, []);

  useEffect(() => {
    if (!audioSettings.pushToTalk || !audioSettings.pushToTalkKey) {
      liveMixerRef.current?.setPushToTalkPressed(true);
      captureAudioMixerRef.current?.setPushToTalkPressed(true);
      replayAudioMixerRef.current?.setPushToTalkPressed(true);
      return;
    }
    const down = (event: KeyboardEvent) => {
      if (event.code === audioSettings.pushToTalkKey) {
        liveMixerRef.current?.setPushToTalkPressed(true);
        captureAudioMixerRef.current?.setPushToTalkPressed(true);
        replayAudioMixerRef.current?.setPushToTalkPressed(true);
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === audioSettings.pushToTalkKey) {
        liveMixerRef.current?.setPushToTalkPressed(false);
        captureAudioMixerRef.current?.setPushToTalkPressed(false);
        replayAudioMixerRef.current?.setPushToTalkPressed(false);
      }
    };
    liveMixerRef.current?.setPushToTalkPressed(false);
    captureAudioMixerRef.current?.setPushToTalkPressed(false);
    replayAudioMixerRef.current?.setPushToTalkPressed(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
  return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [audioSettings.pushToTalk, audioSettings.pushToTalkKey]);

  useEffect(() => {
    // Reassigning the same stream would restart playback, so only attach to a new element or stream.
    if (livePreviewRef.current && liveStreamRef.current && livePreviewRef.current.srcObject !== liveStreamRef.current) {
      livePreviewRef.current.srcObject = liveStreamRef.current;
    }
  }, [isBroadcasting, liveTab, activeView, showWelcome]);

  useEffect(() => {
    if (liveWatchVideoRef.current && liveRemoteStream && liveWatchVideoRef.current.srcObject !== liveRemoteStream) {
      liveWatchVideoRef.current.srcObject = liveRemoteStream;
    }
  }, [liveRemoteStream, liveTab, activeView, showWelcome]);

  useEffect(() => {
    void loadActiveStreams();
    const channel = supabase
      .channel('live-stream-directory')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_streams' }, () => {
        void loadActiveStreams();
      })
      .subscribe();

    const handleBeforeUnload = () => {
      if (isBroadcastingRef.current) void latestRef.current.endBroadcast();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
  return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const res = await window.electronAPI?.detectGame?.();
        if (!alive || !res) return;
        const nowDetected = Boolean(res.detected);
        // Edge trigger: only when a target comes up (false -> true), not on every poll.
        if (nowDetected && !prevDetectedRef.current && localStorage.getItem('hd_ready_to_clip') !== 'false') {
          let thumbnail: string | undefined;
          try {
            const latest = await window.electronAPI?.getSources?.();
            const keywords: string[] = res.keywords || [];
            const match = latest?.find((source: any) =>
              source.id?.startsWith('window:') &&
              keywords.some(keyword => source.name?.toLowerCase().includes(keyword.toLowerCase()))
            );
            thumbnail = match?.thumbnail;
          } catch {}
          if (alive) {
            window.electronAPI?.showReadyToClip?.({ game: res.game, thumbnail, icon: res.icon, bufferSeconds: replayDurationSecRef.current });
          }
        }
        prevDetectedRef.current = nowDetected;
        setDetectedGame(res);
      } catch (e) {}
    };
    const gameInterval = setInterval(check, 15000);
    void check();
    return () => { alive = false; clearInterval(gameInterval); };
  }, []);

  useEffect(() => {
    autoClipsEnabledRef.current = autoClipsEnabled;
    autoClipsSensitivityRef.current = autoClipsSensitivity;
  }, [autoClipsEnabled, autoClipsSensitivity]);

  useEffect(() => {
    replayEnabledRef.current = replayEnabled;
    replayDurationSecRef.current = replayDurationSec;

    if (replayEnabled && !isRecording) {
      startReplayBuffer();
    } else {
      stopReplayBuffer();
    }

  return () => {
      stopReplayBuffer();
    };
  }, [
    replayEnabled, replayDurationSec, isRecording, systemAudioEnabled, selectedSource?.id,
    qualitySettings.width, qualitySettings.height, qualitySettings.fps, qualitySettings.bitrateKbps, audioInputKey
  ]);

  useEffect(() => {
    // Volume changes apply at once, without restarting a capture.
    const { game, microphone } = audioSettings.levels;
    [liveMixerRef, captureAudioMixerRef, replayAudioMixerRef].forEach(mixer => mixer.current?.setLevels(game, microphone));
  }, [audioSettings.levels.game, audioSettings.levels.microphone]);

  useEffect(() => {
    selectedSourceRef.current = selectedSource;
  }, [selectedSource]);

  const canUseAnimatedIcons = isPro || profileProgress.isHeadMod || profileProgress.isDeveloper;

  // Auto-Clips waiting for review stay out of the normal grids until kept.
  const autoClips = libraryData.clips.filter((clip: any) => clip.source === 'auto' && clip.pendingReview);

  const filteredClips = libraryData.clips.filter(clip => {
    if (clip.pendingReview) return false;
    if (libraryFilter === 'favorites') return clip.favorite;
    if (libraryFilter === 'published') return !!clip.publishedUrl;
    if (libraryFilter === 'drafts') return !clip.publishedUrl;
    return true;
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const liveUsername = session?.user?.user_metadata?.username || '';
  const proPassTimeLeft = profileProgress.isPro ? null : formatProTimeLeft(profileProgress.proExpiresAt);

  const libraryVisibleClips = libraryData.clips
    .filter(clip => {
      if (clip.pendingReview) return false;
      if (libraryFilter === 'favorites' && !clip.favorite) return false;
      if (libraryFilter === 'published' && !clip.publishedUrl) return false;
      if (libraryFilter === 'drafts' && clip.publishedUrl) return false;
      if (librarySearch && !String(clip.title || '').toLowerCase().includes(librarySearch.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => {
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return librarySort === 'newest' ? bTime - aTime : aTime - bTime;
    });

  const totalCaptureSeconds = libraryData.clips.reduce((sum, clip) => sum + (Number(clip.durationSec) || 0), 0);
  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return minutes > 0 ? `${minutes}m ${remaining}s` : `${remaining}s`;
  };
  const formatStorage = (mb: number) => mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;

  const featuredGames = [
    'ANY GAME', 'ROB RUN', 'Roblox', 'VALORANT', 'Minecraft', 'Counter-Strike 2',
    'Apex Legends', 'Rocket League', 'GTA V / FiveM'
  ];
  const challengeMilestones = [
    { title: 'First Drop', progress: Math.min(100, libraryData.clips.length * 100), target: 'Create 1 clip', completed: libraryData.clips.length >= 1 },
    { title: 'Highlight Curator', progress: Math.min(100, libraryData.clips.filter(c => c.favorite).length * 25), target: 'Favorite 4 clips', completed: libraryData.clips.filter(c => c.favorite).length >= 4 },
    { title: 'Community Broadcaster', progress: Math.min(100, libraryData.clips.filter(c => c.publishedUrl).length * 20), target: 'Publish 5 clips', completed: libraryData.clips.filter(c => c.publishedUrl).length >= 5 },
    { title: 'Clip Vault', progress: Math.min(100, libraryData.clips.length * 10), target: 'Save 10 clips', completed: libraryData.clips.length >= 10 },
    { title: 'Ultra-HD Creator', progress: isPro ? 100 : 0, target: 'Unlock HypeDrop Pro', completed: isPro }
  ];

  const updateProps = {
    state: updateState,
    version: updateVersion,
    percent: downloadPercent,
    error: updateError,
    // An explicit restart is available only after active sessions and saves finish.
    blocked: updateActivityBusy,
    onDownload: () => {
      setDownloadPercent(0);
      setUpdateError(null);
      setUpdateState('downloading');
      void window.electronAPI?.downloadUpdate();
    },
    onInstall: () => window.electronAPI?.installUpdate(),
    // Fallback when the in-app updater cannot download: hand the user the installer directly.
    onDownloadInstaller: () => window.electronAPI?.openExternal?.('https://github.com/Hypedot/hypedrop-desktop/releases/latest')
  };

  // Bug Triage is moderator-only: it never appears in the nav or in search for anyone else.
  const canModerate = isModerator || profileProgress.isModerator || profileProgress.isHeadMod;
  const settingsItemVisible = (item: { id: SettingsTab }) =>
    (item.id !== 'bugtriage' || canModerate) &&
    (item.id !== 'usermgmt' || profileProgress.isHeadMod);
  const accountSettingsItems = settingsItems.filter(settingsItemVisible);
  const normalizedSettingsSearch = settingsSearch.trim().toLowerCase();
  const filteredSettingsGroups = settingsGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        settingsItemVisible(item) &&
        (!normalizedSettingsSearch ||
        `${group.category} ${item.label}`.toLowerCase().includes(normalizedSettingsSearch))
      )
    }))
    .filter(group => group.items.length > 0);
  const visibleSettingsTabs: SettingsTab[] = normalizedSettingsSearch
    ? accountSettingsItems
        .filter(item => `${item.category} ${item.label}`.toLowerCase().includes(normalizedSettingsSearch))
        .map(item => item.id)
    : [settingsTab];

  if (showWelcome) {
  return (
      <WelcomeScreen 
        onGetStarted={() => {
          localStorage.setItem('hypedrop_seen_welcome', 'true');
          localStorage.setItem('hd_guest', '1');
          setShowWelcome(false);
        }} 
        onSignedIn={() => {
          localStorage.setItem('hypedrop_seen_welcome', 'true');
          localStorage.removeItem('hd_guest');
          setIsGuest(false);
          setShowWelcome(false);
        }}
      />
    );
  }

  return (
    <div className="relative flex h-screen w-screen overflow-hidden select-none pt-8 text-chalk">
      <Backdrop />
      <PulseField quiet={quietApp} />
      <div className="absolute top-0 left-0 right-0 h-8 z-50 flex items-center justify-between px-3" style={{ WebkitAppRegion: 'drag' } as any}>
        <div className="pl-2 text-xs font-medium text-soft">HypeDrop Studio</div>
        <div className="flex items-center gap-2 pl-2" style={{ WebkitAppRegion: 'no-drag' } as any}>
          {updateNotes && updateState !== 'idle' && updateState !== 'error' && (
            <button onClick={() => setShowUpdateNotes(value => !value)} className="rounded-md px-2 py-1 text-xs text-cyan-300 hover:bg-surface" aria-expanded={showUpdateNotes}>Update notes</button>
          )}
          <UpdatePill {...updateProps} />
          <button onClick={() => window.electronAPI?.minimizeWindow?.()} className="w-7 h-7 flex items-center justify-center text-dim hover:text-white hover:bg-surface rounded-md" title="Minimize">
            <Minus size={14} />
          </button>
          <button onClick={() => window.electronAPI?.toggleMaximizeWindow?.()} className="w-7 h-7 flex items-center justify-center text-dim hover:text-white hover:bg-surface rounded-md" title="Maximize / Restore">
            <Square size={13} />
          </button>
          <button onClick={() => window.electronAPI?.closeWindow?.()} className="w-7 h-7 flex items-center justify-center text-dim hover:text-white hover:bg-red-400 rounded-md" title="Close">
            <X size={14} />
          </button>
        </div>
      </div>
      {showUpdateNotes && updateNotes && updateState !== 'idle' && updateState !== 'error' && (
        <aside className="absolute right-4 top-9 z-[70] w-80 rounded-xl border border-cyan-500/30 bg-sheet p-4 shadow-2xl" aria-label="Update notes">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-2xs font-bold uppercase text-cyan-300">Release notes {updateNotes.version}</p>
              <h2 className="mt-1 text-sm font-bold">{updateNotes.title}</h2>
            </div>
            <button onClick={() => setShowUpdateNotes(false)} aria-label="Close update notes" className="rounded p-1 text-soft hover:text-white"><X size={15} /></button>
          </div>
          <ul className="mt-3 max-h-48 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-soft">
            {updateNotes.highlights.map(item => <li key={item}>{item}</li>)}
            {!updateNotes.highlights.length && <li>See Updates &amp; About for available release notes.</li>}
          </ul>
        </aside>
      )}
      <NavRail
        isPro={isPro}
        activeView={activeView}
        setActiveView={setActiveView}
        onPro={() => setShowProModal(true)}
        isBroadcasting={isBroadcasting}
        activeLiveStreams={activeLiveStreams.length}
        unclaimedQuests={questsShopData.unclaimedCount}
        level={profileProgress.level}
        xp={profileProgress.xp}
        onReportBug={openBugReport}
      />
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {activeView === 'hypereel' && (
          <HypeReelFeed
            session={session}
            onCreate={() => {
              const latest = libraryData.clips[0];
              if (latest?.filePath) {
                const duration = Number(latest.durationSec) || 0;
                setTrimmingClip({ ...latest, durationSec: duration > 60 ? 60 : duration, maxSec: 60, startSec: 0, hypeTrim: true });
                setActiveView('capture');
                scrollRef.current?.scrollTo(0, 0);
              } else {
                setActiveView('library');
                setLibrarySearch('');
                setLibraryFilter('all');
              }
            }}
            onClose={() => setActiveView('discover')}
          />
        )}
        <div ref={scrollRef} data-page-viewport className={activeView === 'live' && liveTab === 'broadcast' && streamMode !== 'watch_together'
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'scroll-fade flex-1 overflow-y-auto'}>
          <div ref={pageRef} className={activeView === 'live' && liveTab === 'broadcast' && streamMode !== 'watch_together'
            ? 'mx-auto flex min-h-0 w-full max-w-[1800px] flex-1 flex-col px-3 py-2 lg:px-4'
            : 'w-full max-w-[1520px] mx-auto px-6 lg:px-8 py-6 min-h-[calc(100vh-56px)] flex flex-col'}>
            {activeView === 'capture' && compressedVideo && (
              <ClipPublisher
                key={compressedVideo.path}
                video={compressedVideo}
                onUnpublish={unpublishClip}
                form={formData}
                onChange={patch => setFormData(current => ({ ...current, ...patch }))}
                publishing={isPublishing}
                onPublish={handlePublish}
                libraryClips={libraryData.clips}
                onHypeTrim={() => {
                  const clip = libraryData.clips.find(item => item.id === compressedVideo.libraryId);
                  if (clip) {
                    const duration = Number(clip.durationSec) || 0;
                    setTrimmingClip({ ...clip, durationSec: duration > 60 ? 60 : duration, maxSec: 60, startSec: 0, hypeTrim: true });
                    setActiveView('capture');
                  }
                }}
                onTrimToSixty={() => {
                  const clip = libraryData.clips.find(item => item.id === compressedVideo.libraryId);
                  if (clip) {
                    const duration = Number(clip.durationSec) || 0;
                    setTrimmingClip({ ...clip, durationSec: duration > 60 ? 60 : duration, maxSec: 60, startSec: 0, hypeTrim: true });
                    setActiveView('capture');
                  }
                }}
                onTrim={() => {
                  const clip = libraryData.clips.find(item => item.id === compressedVideo.libraryId);
                  if (clip) setTrimmingClip(clip);
                }}
                onCopyLink={url => {
                  void navigator.clipboard.writeText(url);
                  setSuccessBanner('Link copied!');
                  setTimeout(() => setSuccessBanner(null), 2500);
                }}
                onClose={() => setCompressedVideo(null)}
                betaTester={profileProgress.isBetaTester}
              />
            )}
            <HubViews ctx={{
              sources, selectedSource, chooseSource, refreshCaptureSources, recordingElapsed, previewStream, clipActions,
              activeLiveStreams, watchStream,
              activeView, setActiveView, session, isModerator, isRecording, isGuest, isPro,
              openInPublisher, hotkeys, latestRelease: releaseNotes[0], statusMessage, errorBanner, setErrorBanner, successBanner, setSuccessBanner,
              setTrimmingClip, captureQuality, selectCaptureQuality, toggleRecording, toggleFavorite, deleteClip,
              saveReplayBuffer, replayEnabled, setReplayEnabled, replayDurationSec, setReplayDurationSec, replayBufferedSec,
              autoClipsEnabled, setAutoClipsEnabled, autoClipsSensitivity, setAutoClipsSensitivity, autoClips,
              keepAutoClip: (id: string) => void resolveAutoClip(id, true),
              discardAutoClip: (id: string) => void resolveAutoClip(id, false),
              filteredClips, libraryVisibleClips, libraryData, libraryFilter, setLibraryFilter,
              librarySearch, setLibrarySearch, librarySort, setLibrarySort, handleImport,
              liveTab, setLiveTab, streamMode, setStreamMode,
              featuredGame, setFeaturedGame, featuredGames, detectedGame,
              challengeMilestones, challengeFilter, setChallengeFilter, challengeSearch, setChallengeSearch,
              questsShopData, questsLoading, questAction, refreshQuests, handleClaimQuest, handleRedeemReward, openSponsoredOffer,
              profileProgress, liveUsername, formData, setSettingsTab,
              profileTab, setProfileTab, profileAccent, setProfileAccent, proPassTimeLeft, nameAuraStyle,
              appVersion, quickRepair, diagnosticReport, activitySnapshot, totalCaptureSeconds, formatDuration,
              setShowProModal, openSignIn, career: progression.career, openBugReport
            }} />
            {activeView === 'creator' && creatorProfile && (
              <CreatorProfile
                username={creatorProfile.username}
                userId={creatorProfile.userId}
                follow={follow}
                signedIn={!!session?.user}
                isOwn={creatorProfile.userId === session?.user?.id}
                onBack={() => { setActiveView('live'); setLiveTab('watch'); }}
                onSignIn={openSignIn}
              />
            )}
            <LiveStudioView ctx={{ 
              micAvailable: hasMic, hotkeys, chooseSource,
              streamMuted, micMuted, toggleStreamMute, toggleMicMute, saveLiveClipSnapshot, setActiveView,
              liveElapsed, markThisMoment,
              audioLevels: audioSettings.levels, setLiveLevel,
              liveQualitySpec, audioSettings, setAudioSettings, liveMixerRef, liveCompositorRef, setErrorBanner, systemAudioEnabled,
              activeView, watchingStream, activeLiveStreams, liveTab, setLiveTab,
              isBroadcasting, isRecording, streamMode, setStreamMode, startBroadcast, endBroadcast,
              isStartingStream, session, liveTitle, setLiveTitle, selectedSource,
              setSelectedSource, selectedSourceRef, refreshCaptureSources, sources,
              hotSwapCaptureSource, liveGame, setLiveGame, livePrivacy, setLivePrivacy,
              livePassword, setLivePassword, streamQuality, setStreamQuality: selectStreamQuality,
              liveUsername, setSuccessBanner, showLawsModal, setShowLawsModal,
              showChecklist, setShowChecklist, livePreviewRef, watchUrlInput,
              setWatchUrlInput, watchQueue, playWatchUrlNow, addWatchQueueItem,
              advanceWatchQueue, watchSourceMode, changeWatchSourceMode,
              allowViewerLinks, setAllowViewerLinks, broadcastPlayback,
              emitWatchReaction, renderLiveChat, hostChatMessages,
              liveHostChatChannelRef, setHostChatMessages, sendLiveChat,
              liveWatchVideoRef, watchedStreamMuted, toggleWatchedStreamMute: () => setWatchedStreamMuted(m => !m), watchedStreamVolume: 1, changewatchedStreamVolume: 1, leaveWatchingStream: stopWatching, liveChatMessages, liveViewerChannelRef, setLiveChatMessages,
              follow, openSignIn, openCreatorProfile, joinWatchingStream: watchStream, unlockedPrivateStream: false, privateWatchPassword, setPrivateWatchPassword,
              privateWatchError, unlockPrivateStream, errorBanner, successBanner,
              broadcastHealth, supabase, isGuest, stopWatching,
              livePeerRef, liveChatChannelRef, setWatchReaction, watchReaction,
              submitViewerWatchUrl, watchStream, creatorProfile, setPendingPrivateStream,
              pendingPrivateStream, postStreamRecording, formatLiveElapsed,
              isPro, isModerator, formData, setSettingsTab, nameAuraStyle,
              profileProgress, proPassTimeLeft, profileTab, setProfileTab,
              profileAccent, setProfileAccent, detectedGame, featuredGame,
              setFeaturedGame, featuredGames, libraryData, totalCaptureSeconds,
              setLibrarySearch,
            }} />
            <SettingsView ctx={{ activeView, 
              settingsSearch, handleSettingsSearch, filteredSettingsGroups, settingsTab,
              setSettingsTab, normalizedSettingsSearch, settingsItems, visibleSettingsTabs,
              renderSettingsCard, setSettingsSearch
            }} />

        </div>
        </div>
        {(errorBanner || successBanner) && (
          <div role="status" className={`fixed bottom-28 left-1/2 z-[90] flex max-w-lg -translate-x-1/2 items-center gap-4 rounded-2xl px-5 py-4 text-sm text-chalk shadow-2xl ${errorBanner ? 'bg-red-900' : 'bg-emerald-900'}`}>
            <span>{errorBanner || successBanner}</span>
            <button onClick={() => { setErrorBanner(null); setSuccessBanner(null); }} aria-label="Dismiss"><X size={14} /></button>
          </div>
        )}
        {showBugReport && session?.user && (
          <ReportBugModal
            userId={session.user.id}
            diagnostics={bugDiagnostics()}
            onClose={() => setShowBugReport(false)}
            onSignIn={openSignIn}
          />
        )}
        {trimmingClip && (
          trimmingClip.markers?.length ? <HighlightStudio
            clip={trimmingClip}
            onClose={() => setTrimmingClip(null)}
            onTrimWhole={() => setTrimmingClip({ ...trimmingClip, markers: undefined })}
            onSaved={message => {
              trackQuestProgress('clip_saved');
              progression.track('trims');
              refreshLibrary();
              setSuccessBanner(message);
              setTimeout(() => setSuccessBanner(null), 3000);
            }}
          /> : <ClipTrimmer
            clip={trimmingClip}
            onClose={() => setTrimmingClip(null)}
            onTrimmed={() => {
              trackQuestProgress('clip_saved');
              progression.track('trims');
              refreshLibrary();
              setSuccessBanner('Clip trimmed successfully!');
              setTimeout(() => setSuccessBanner(null), 3000);
            }}
            onExported={(message, entry) => {
              trackQuestProgress('clip_saved');
              progression.track('clips');
              refreshLibrary();
              setSuccessBanner(message);
              setTimeout(() => setSuccessBanner(null), 3000);
              if (entry?.filePath) {
                openInPublisher({ path: entry.filePath, libraryId: entry.id, publishedUrl: entry.publishedUrl, durationSec: entry.durationSec, source: entry.source }, entry.title);
                setActiveView('capture');
                scrollRef.current?.scrollTo(0, 0);
              }
            }}
          />
        )}
        {activeView !== 'capture' && !isBroadcasting && (
          <CaptureBar ctx={{
            previewStream, selectedSource, detectedGame, isRecording, recordingElapsed, statusMessage, hotkeys, setActiveView,
            replayEnabled, setReplayEnabled, replayDurationSec, replayBufferedSec, saveReplayBuffer, toggleRecording
          }} />
        )}
        {countdown !== null && <Countdown value={countdown} hotkey={hotkeys.record} onCancel={stopRecording} />}
        <Celebrations
          items={progression.celebrations}
          onDone={progression.dismiss}
          paused={isRecording || isBroadcasting || countdown !== null || showWhatsNew || isSavingLiveRecording}
          quiet={quietApp}
        />
        <AppModals ctx={{ watchReaction, showWhatsNew, setShowWhatsNew, setShowReleaseNotes, showReleaseNotes, releaseNotes, appVersion, pendingPrivateStream, privateWatchPassword, setPrivateWatchPassword, unlockPrivateStream, privateWatchError, setPendingPrivateStream, showExitSavingConfirm, setShowExitSavingConfirm, confirmExitSaving, postStreamRecording, formatLiveElapsed, discardPostStreamRecording, isSavingLiveRecording, savePostStreamRecording, liveAlert, setLiveAlert, setActiveView, setLiveTab, watchStream, showProModal, setShowProModal, billingCycle, setBillingCycle, checkoutBanner, isPro, isStaff: isModerator || profileProgress.isHeadMod || profileProgress.isDeveloper, handleProUpgrade }} />
      </div>
    </div>
  

  );
}
