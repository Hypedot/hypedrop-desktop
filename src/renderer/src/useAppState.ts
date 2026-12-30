import React, { useRef, useState } from "react";
import { getActivity, type ActivitySnapshot } from "./lib/activity";
import { type BroadcastHealth } from "./lib/broadcastHealth";
import { openCaptureFile } from "./lib/captureFile";
import { startCountdown } from "./lib/countdown";
import { useFollow } from "./lib/follows";
import { createLiveMixer } from "./lib/liveAudio";
import type { LivePassthrough } from "./lib/livePassthrough";
import { createLiveSwapQueue } from "./lib/liveSourceSwap";
import { LiveRecordingSession } from "./lib/liveRecordingSession";
import type { StudioCompositor } from "./lib/studioCompositor";
import { type ProfileProgress } from "./lib/profileProgress";
import { type QuestProgress, type QuestsShopData, type RewardItem } from "./lib/quests";
import {
  loadAudioSettings,
  loadQualitySettings,
  type AudioSettings,
  type RecordingQualitySettings,
} from "./lib/recordingSettings";
import { type SettingsTab } from './lib/settingsNavigation';
import { useProgression } from "./lib/useProgression";


export type Hotkeys = { record: string; replay: string; marker: string; taken: string[] };

export function useAppState() {
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [hasDismissedModal, setHasDismissedModal] = useState(false);

  const [activeView, setActiveView] = useState<'capture' | 'live' | 'discover' | 'library' | 'quests' | 'games' | 'challenges' | 'profile' | 'help' | 'settings' | 'creator' | 'hypereel'>('discover');
  const [session, setSession] = useState<any>(null);
  const [isModerator, setIsModerator] = useState(false);
  const [sources, setSources] = useState<any[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  // Seconds left before a recording begins, or null.
  const [countdown, setCountdown] = useState<number | null>(null);
  // The picture shown in the capture frame: whatever is being recorded or buffered right now.
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [selectedSource, setSelectedSource] = useState<any>(null);
  const [compressedVideo, setCompressedVideo] = useState<any>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloading' | 'downloaded' | 'error'>('idle');
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [updateVersion, setUpdateVersion] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateStatusKnown, setUpdateStatusKnown] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [appVersion, setAppVersion] = useState('...');
  const [detectedGame, setDetectedGame] = useState<any>({
    detected: false,
    game: 'Desktop',
    keywords: []
  });
  const [trimmingClip, setTrimmingClip] = useState<any>(null);
  const [isPro, setIsPro] = useState(false);
  const [profileProgress, setProfileProgress] = useState<ProfileProgress>(() => {
    const defaults: ProfileProgress = {
      xp: 0, level: 1, hypePoints: 0, nameColor: '#06B6D4', nameGlow: false, nameFont: 'Inter',
      isPro: false, proExpiresAt: null, activeBadge: null, chatFlair: null,
      nameAuraEnabled: false, nameAuraColor: '#06B6D4', isBetaTester: false,
      isHeadMod: false, isDeveloper: false, isModerator: false, activeIcon: null,
      // Reward ownership is re-verified from Supabase on every profile load;
      // the cache must never prove entitlement.
      nameGlowEntitled: false
    };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem('hd_profile_progress') || '{}'), nameGlowEntitled: false };
    } catch {
      return defaults;
    }
  });
  const [questsShopData, setQuestsShopData] = useState<QuestsShopData>({ quests: [], rewards: [], unclaimedCount: 0 });
  const [questsLoading, setQuestsLoading] = useState(false);
  const [questAction, setQuestAction] = useState<string | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [qualitySettings, setQualitySettings] = useState<RecordingQualitySettings>(() => loadQualitySettings());
  const [detectedGpus, setDetectedGpus] = useState<string[]>([]);
  const [showProModal, setShowProModal] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'yearly' | 'monthly'>('yearly');
  const [checkoutBanner, setCheckoutBanner] = useState<string | null>(null);
  // Derived from the settings the recorder really uses, so the buttons can never disagree with the result.
  const captureQuality = qualitySettings.height >= 2160 ? '4k' : `${qualitySettings.height}p`;
  const clipFps = qualitySettings.fps;
  const audioInputKey = JSON.stringify({ ...audioSettings, levels: null });
  const [clippingActive, setClippingActive] = useState(() => localStorage.getItem('hd_clipping_active') !== 'false');
  const [clipsLocation, setClipsLocation] = useState('');
  const [diskSpace, setDiskSpace] = useState<{ freeBytes: number; totalBytes: number; clipsBytes: number; clipsLocation: string } | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('video');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [autoGameCapture, setAutoGameCapture] = useState<boolean>(() => {
    return localStorage.getItem('hd_auto_game_capture') !== 'false';
  });
  const [systemAudioEnabled, setSystemAudioEnabled] = useState<boolean>(() => {
    return localStorage.getItem('hd_system_audio') !== 'false';
  });
  const [captureChimesEnabled, setCaptureChimesEnabled] = useState<boolean>(() => {
    return localStorage.getItem('hd_capture_chimes') !== 'false';
  });
  const [readyCardEnabled, setReadyCardEnabled] = useState<boolean>(() => {
    return localStorage.getItem('hd_ready_to_clip') !== 'false';
  });
  const [librarySearch, setLibrarySearch] = useState('');
  const [librarySort, setLibrarySort] = useState<'newest' | 'oldest'>('newest');
  const [featuredGame, setFeaturedGame] = useState('ANY GAME');
  const [challengeFilter, setChallengeFilter] = useState<'All' | 'Active' | 'Completed'>('All');
  const [challengeSearch, setChallengeSearch] = useState('');
  const [profileTab, setProfileTab] = useState<'Overview' | 'Published Clips' | 'Stats & Badges'>('Overview');
  const [profileAccent, setProfileAccent] = useState(() => localStorage.getItem('hd_profile_accent') || '#06B6D4');
  const [hotkeys, setHotkeys] = useState<Hotkeys>({ record: 'F8', replay: 'F9', marker: 'F10', taken: [] });
  const [lawsModalOpen, setLawsModalOpen] = useState(false);
  const [showBugReport, setShowBugReport] = useState(false);
  const [checklistCollapsed, setChecklistCollapsed] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [aspectMode, setAspectMode] = useState<'16:9' | '9:16'>('16:9');
  const [showChecklist, setShowChecklist] = useState(true);
  const [activitySnapshot, setActivitySnapshot] = useState<ActivitySnapshot>(() => getActivity());
  const [showLawsModal, setShowLawsModal] = useState(false);
  const [liveTab, setLiveTab] = useState<'watch' | 'broadcast'>('watch');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [streamQuality, setStreamQuality] = useState<'720p' | '1080p' | '1440p'>('720p');
  const [liveTitle, setLiveTitle] = useState('Live Gameplay');
  const [liveGame, setLiveGame] = useState('Gaming');
  const [livePrivacy, setLivePrivacy] = useState<'public' | 'private'>('public');
  const [livePassword, setLivePassword] = useState('');
  const [streamMode, setStreamMode] = useState<'stream' | 'watch_together'>('stream');
  const [watchUrlInput, setWatchUrlInput] = useState('');
  const [watchQueue, setWatchQueue] = useState<string[]>([]);
  const [watchSourceMode, setWatchSourceMode] = useState<'link' | 'screen'>('link');
  const [allowViewerLinks, setAllowViewerLinks] = useState(true);
  const [watchReaction, setWatchReaction] = useState<string | null>(null);
  const [privateWatchPassword, setPrivateWatchPassword] = useState('');
  const [privateWatchError, setPrivateWatchError] = useState('');
  const [pendingPrivateStream, setPendingPrivateStream] = useState<any>(null);
  const [isStartingStream, setIsStartingStream] = useState(false);
  const [activeLiveStreams, setActiveLiveStreams] = useState<any[]>([]);
  const [watchingStream, setWatchingStream] = useState<any>(null);
  const [liveRemoteStream, setLiveRemoteStream] = useState<MediaStream | null>(null);
  const [liveChatMessages, setLiveChatMessages] = useState<any[]>([]);
  // Kept apart from the viewer chat so watching another stream while live doesn't disconnect it.
  const [hostChatMessages, setHostChatMessages] = useState<any[]>([]);
  const [liveChatInput, setLiveChatInput] = useState('');
  const [chatEmoteOpen, setChatEmoteOpen] = useState(false);
  const [liveElapsed, setLiveElapsed] = useState(0);
  const [streamMuted, setStreamMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [watchedStreamMuted, setWatchedStreamMuted] = useState(false);
  const [creatorProfile, setCreatorProfile] = useState<{ username: string; userId: string } | null>(null);
  const [liveAlert, setLiveAlert] = useState<any>(null);
  const [broadcastHealth, setBroadcastHealth] = useState<BroadcastHealth | null>(null);
  const [chatSoundMuted, setChatSoundMuted] = useState(() => localStorage.getItem('hd_chat_sound_muted') === 'true');
  const [postStreamRecording, setPostStreamRecording] = useState<{
    tempPath: string;
    title: string;
    durationSec: number;
    startedAt: string;
    endedAt: string;
    viewersWatched: number;
  } | null>(null);
  const [isSavingLiveRecording, setIsSavingLiveRecording] = useState(false);
  const [showExitSavingConfirm, setShowExitSavingConfirm] = useState(false);
  const followTarget = activeView === 'creator'
    ? creatorProfile
    : watchingStream && { username: watchingStream.username, userId: watchingStream.user_id };
  const follow = useFollow(followTarget?.username, session?.user?.id, followTarget?.userId);

  // Replay Buffer state & refs
  const [replayEnabled, setReplayEnabled] = useState(false);
  const [replayDurationSec, setReplayDurationSec] = useState<number>(30);
  const [replayBufferedSec, setReplayBufferedSec] = useState(0);
  // Auto-Clips: audio spike detection that saves the replay buffer on its own.
  const [autoClipsEnabled, setAutoClipsEnabledState] = useState<boolean>(() => localStorage.getItem('hd_auto_clips') !== 'false');
  const [autoClipsSensitivity, setAutoClipsSensitivityState] = useState<number>(() => {
    const saved = Number(localStorage.getItem('hd_auto_clips_sensitivity'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 60;
  });

  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    return !localStorage.getItem('hypedrop_seen_welcome') && !localStorage.getItem('hd_guest');
  });
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const [isGuest, setIsGuest] = useState<boolean>(() => {
    return !!localStorage.getItem('hd_guest');
  });
  // Library state
  const [libraryData, setLibraryData] = useState<{ clips: any[], storageUsedMb: number }>({ clips: [], storageUsedMb: 0 });
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'drafts' | 'published' | 'favorites'>('all');
  const [isLibraryCollapsed, setIsLibraryCollapsed] = useState(false);


  const progression = useProgression({
    userId: session?.user?.id,
    clips: libraryLoaded ? libraryData.clips : null,
    streak: activitySnapshot.streak,
    isRecording, isBroadcasting,
    replayEnabled: replayEnabled && clippingActive,
    onProgress: setProfileProgress
  });
  // Sounds of the app itself would end up in the recording.
  const quietApp = isRecording || isBroadcasting || replayEnabled;

  // Hotkeys and system events are registered once, so they must reach the newest functions through a ref.
  // Calling them directly would freeze the settings and account as they were at launch.
  const latestRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const countdownRef = useRef<ReturnType<typeof startCountdown> | null>(null);
  const stopRequestedRef = useRef(false);
  const replayRunRef = useRef(0);
  const isSavingReplayRef = useRef(false);
  const startTimeRef = useRef<number>(0);
  const selectedSourceRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureAudioMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);

  const replayRecorderRef = useRef<MediaRecorder | null>(null);
  const replayStreamRef = useRef<MediaStream | null>(null);
  const replayAudioMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);
  const headerChunkRef = useRef<Blob | null>(null);
  const rollingChunksRef = useRef<Blob[]>([]);
  const replayEnabledRef = useRef(false);
  const replayDurationSecRef = useRef<number>(30);
  const autoClipsEnabledRef = useRef(autoClipsEnabled);
  const autoClipsSensitivityRef = useRef(autoClipsSensitivity);
  const autoClipTimerRef = useRef<number | null>(null);
  const autoClipDetachRef = useRef<(() => void) | null>(null);
  const autoClipLoudStreakRef = useRef(0);
  const lastAutoClipAtRef = useRef(0);
  // Last detected-game flag, so the "Ready to clip" card only fires on the false -> true edge.
  const prevDetectedRef = useRef(false);
  const isRecordingRef = useRef(false);
  const isStartingRecordingRef = useRef(false);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);
  const liveCompositorRef = useRef<StudioCompositor | null>(null);
  // Stable canvas program feed used when the scene compositor cannot start;
  // keeps the recorded/WebRTC video track live across source swaps.
  const livePassthroughRef = useRef<LivePassthrough | null>(null);
  // The raw desktop capture feeding the broadcast; hot swaps replace it while
  // the composited program stream keeps running untouched.
  const liveCaptureRef = useRef<MediaStream | null>(null);
  // Serializes live source swaps; invalidated when the broadcast ends.
  const liveSwapQueueRef = useRef(createLiveSwapQueue());
  // Generation guard for the async live-recording file open.
  const liveRecordingSessionRef = useRef(new LiveRecordingSession());
  const streamMutedRef = useRef(false);
  const liveRecorderRef = useRef<MediaRecorder | null>(null);
  const liveRecordingStartedAtRef = useRef<number | null>(null);
  const liveClipBufferRef = useRef<{ header: Blob | null; chunks: Blob[] }>({ header: null, chunks: [] });
  const isSavingLiveClipRef = useRef(false);
  const liveChunkQueueRef = useRef<Promise<any>>(Promise.resolve());
  const chatSoundMutedRef = useRef(chatSoundMuted);
  const healthCheckRef = useRef<(() => void) | null>(null);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);
  const liveWatchVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveBroadcastChannelRef = useRef<any>(null);
  const liveViewerChannelRef = useRef<any>(null);
  const liveChatChannelRef = useRef<any>(null);
  const liveHostChatChannelRef = useRef<any>(null);
  const livePeerRef = useRef<RTCPeerConnection | null>(null);
  const livePeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const liveStartedAtRef = useRef<number | null>(null);
  const livePeakViewersRef = useRef(0);
  const liveViewersWatchedRef = useRef<Set<string>>(new Set());
  const isBroadcastingRef = useRef(false);
  const liveViewerIdRef = useRef(`viewer-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const [formData, setFormData] = useState({
    title: "",
    discordHandle: localStorage.getItem("discordHandle") || "",
    region: localStorage.getItem("hd_default_region") || "EU",
    mode: localStorage.getItem("hd_default_mode") || "Veterans",
    category: "Bank Vault",
    webhookUrl: localStorage.getItem("webhookUrl") || ""
  });
  return {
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
    liveMixerRef, liveCompositorRef, livePassthroughRef, liveCaptureRef, liveSwapQueueRef, liveRecordingSessionRef, streamMutedRef, liveRecorderRef, liveRecordingStartedAtRef,
    liveClipBufferRef, isSavingLiveClipRef, liveChunkQueueRef, chatSoundMutedRef,
    healthCheckRef, livePreviewRef, liveWatchVideoRef, liveBroadcastChannelRef,
    liveViewerChannelRef, liveChatChannelRef, liveHostChatChannelRef, livePeerRef,
    livePeersRef, liveStartedAtRef, livePeakViewersRef, liveViewersWatchedRef,
    isBroadcastingRef, liveViewerIdRef, formData, setFormData,
  };
}


export interface AppActions {
  setAutoClipsEnabled(value: boolean): void;
  setAutoClipsSensitivity(value: number): void;
  checkModerator(userId: string): Promise<void>;
  handleSignOut(): Promise<void>;
  refreshLibrary(): Promise<void>;
  refreshDiskSpace(): Promise<void>;
  formatBytes(bytes: number): string;
  loadActiveStreams(): Promise<void>;
  formatLiveElapsed(seconds: number): string;
  sendLiveSignal(channel: any, payload: any): void;
  hotSwapCaptureSource(source: any): Promise<void>;
  extractWatchUrl(input: string): string;
  playWatchUrlNow(value?: string): void;
  addWatchQueueItem(value?: string): void;
  advanceWatchQueue(): void;
  emitWatchReaction(emoji: string): void;
  submitViewerWatchUrl(url: string): void;
  changeWatchSourceMode(mode: "link" | "screen"): Promise<void>;
  broadcastPlayback(action: "play" | "pause" | "seek" | "load", videoUrl: string, currentTime: number, playbackRate?: number): void;
  saveLiveClipSnapshot(seconds?: number): Promise<void>;
  syncLiveViewerCount(): Promise<void>;
  liveQualitySpec(quality: "720p" | "1080p" | "1440p"): { width: number; height: number; maxBitrate: number; };
  applyLiveQuality(quality: "720p" | "1080p" | "1440p"): Promise<void>;
  startLiveRecording(stream: MediaStream, title: string): Promise<void>;
  stopLiveRecording(): Promise<{ tempPath: string | null; size: number; incomplete?: boolean; } | null>;
  markCurrentActivity(): void;
  refreshAccountProgress(): Promise<void>;
  updateNameAura(patch: Pick<Partial<ProfileProgress>, "nameAuraEnabled" | "nameAuraColor">): Promise<void>;
  updateActiveIcon(icon: string | null): Promise<void>;
  refreshQuests(showErrors?: boolean): Promise<void>;
  trackQuestProgress(actionType: "clip_saved" | "chat_messages" | "watch_party_joined" | "stream_minutes", amount?: number): void;
  handleClaimQuest(quest: QuestProgress): Promise<void>;
  handleRedeemReward(reward: RewardItem): Promise<void>;
  openSponsoredOffer(url: string): void;
  awardXp(xpDelta: number): Promise<void>;
  startBroadcast(): Promise<void>;
  releaseLiveMedia(): void;
  toggleStreamMute(): void;
  setLiveLevel(source: "game" | "microphone", level: number): void;
  toggleMicMute(): void;
  savePostStreamRecording(): Promise<void>;
  confirmExitSaving(): Promise<void>;
  discardPostStreamRecording(): Promise<void>;
  endBroadcast(): Promise<void>;
  openCreatorProfile(stream: any): void;
  watchStream(stream: any): Promise<void>;
  unlockPrivateStream(): Promise<void>;
  stopWatching(): Promise<void>;
  sendLiveChat(channel: any, setMessages: React.Dispatch<React.SetStateAction<any[]>>): Promise<void>;
  renderLiveChat(messages: any[], send: () => void, sizeClass: string, streamerId?: string, streamerName?: string, hostChat?: boolean): React.JSX.Element;
  selectStreamQuality(quality: "720p" | "1080p" | "1440p"): void;
  resolveCaptureSource(): Promise<any>;
  refreshCaptureSources(): Promise<void>;
  truncateError(err: any): any;
  playConfiguredChime(type: "start" | "stop" | "clip"): void;
  startReplayBuffer(): Promise<void>;
  attachAutoClipMonitor(mixer: ReturnType<typeof createLiveMixer>): void;
  detachAutoClipMonitor(): void;
  stopReplayBuffer(): void;
  saveReplayBuffer(auto?: boolean): Promise<void>;
  startRecording(): Promise<void>;
  saveRecording(file: Awaited<ReturnType<typeof openCaptureFile>>, duration: number): Promise<void>;
  openInPublisher(video: { path: string; size?: number; libraryId?: string; publishedUrl?: string | null; durationSec?: number; source?: string; }, title: string): void;
  chooseSource(id: string): void;
  clipActions(clip: any): { onOpen: () => void; onFavorite: () => undefined; onTrim: () => void; onHypeTrim: () => void; onDelete: () => undefined; onCopyLink: () => void; };
  selectCaptureQuality(quality: "1080p" | "1440p" | "4k"): void;
  updateQualitySettings(next: RecordingQualitySettings): void;
  toggleRecording(): void;
  stopRecording(): void;
  requireAccount(action: string): boolean;
  handlePublish(postToHypeReel?: boolean): Promise<void>;
  handleImport(): Promise<void>;
  resolveAutoClip(id: string, keep: boolean): Promise<void>;
  toggleFavorite(id: string): Promise<void>;
  deleteClip(id: string): Promise<void>;
  quickRepair(): Promise<void>;
  diagnosticReport(): { version: string; activeView: "capture" | "live" | "discover" | "library" | "quests" | "games" | "challenges" | "profile" | "help" | "settings" | "creator" | "hypereel"; detectedGame: any; sourceCount: number; clipCount: number; storageUsedMb: number; isPro: boolean; isRecording: boolean; replayEnabled: boolean; captureQuality: string; };
  bugDiagnostics(): { os: string; gpu: string[]; encoder: "gpu" | "cpu"; gpuEncoder: string; fps: number; bitrateKbps: number; autoClips: boolean; isGuest: boolean; reportedAt: string; version: string; activeView: "capture" | "live" | "discover" | "library" | "quests" | "games" | "challenges" | "profile" | "help" | "settings" | "creator" | "hypereel"; detectedGame: any; sourceCount: number; clipCount: number; storageUsedMb: number; isPro: boolean; isRecording: boolean; replayEnabled: boolean; captureQuality: string; };
  openBugReport(): void;
  handleSettingsSearch(value: string): void;
  openSignIn(): void;
  handleProUpgrade(): void;
  settingsCard(title: string, description: string, content: React.ReactNode): React.JSX.Element;
  renderSettingsCard(tab: SettingsTab): React.JSX.Element;
}
export type AppBindings = ReturnType<typeof useAppState> & AppActions & {
  canUseAnimatedIcons: boolean;
  autoClips: any[];
  liveUsername: any;
  proPassTimeLeft: string | null;
  updateProps: { state: "error" | "idle" | "available" | "downloading" | "downloaded"; version: string | null; percent: number; error: string | null; blocked: boolean; onDownload: () => void; onInstall: () => void; onDownloadInstaller: () => void | undefined; };
  canModerate: boolean;
  accountSettingsItems: { category: string; id: SettingsTab; label: string; }[];
};

