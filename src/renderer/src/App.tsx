import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import { 
  Video, 
  Library, 
  Settings, 
  Download, 
  Star, 
  Trash2, 
  Share2, 
  Send,
  Play, 
  CheckCircle2, 
  AlertCircle, 
  Zap, 
  Search,
  LayoutGrid,
  FileVideo,
  Monitor,
  ExternalLink,
  ChevronRight,
  HardDrive,
  Globe,
  LogOut,
  LogIn,
  RefreshCw,
  ArrowDownToLine,
  Scissors,
  Sparkles,
  Film,
  Gamepad2,
  Trophy,
  UserRound,
  HelpCircle,
  Flame,
  Clock,
  Palette,
  Copy,
  Wrench,
  ChevronDown,
  Radio,
  Gift,
  Minus,
  Square,
  X,
  Bug,
  Smile
} from "lucide-react";
import { GuestStreamWelcome, PreLiveLawsModal, PreFlightChecklist } from "./components/StudioModals";
import BroadcastDock from "./components/BroadcastDock";
import AppModals from "./components/AppModals";


import CommunityFeed from "./components/CommunityFeed";
import Backdrop from "./components/Backdrop";
import CaptureBar from "./components/CaptureBar";
import NavRail from "./components/NavRail";
import PulseField from "./components/PulseField";
import Countdown from "./components/Countdown";
import Celebrations from "./components/Celebrations";
import { pulse, revealFrom } from "./lib/pulse";
import { countdownEnabled, startCountdown } from "./lib/countdown";
import { useProgression } from "./lib/useProgression";
import EffectSettings from "./components/EffectSettings";
import ClipTrimmer from "./components/ClipTrimmer";
import logoSvg from "./assets/logo.svg";
import { supabase } from "./lib/supabase";
import { ensureUsername } from "./lib/username";
import { createLiveMixer, requestMicrophone } from "./lib/liveAudio";
import UsernameEditor from "./components/UsernameEditor";
import { useFollow, watchGoLiveAlerts } from "./lib/follows";
import { createHealthMonitor, type BroadcastHealth } from "./lib/broadcastHealth";
import VolumeControl from "./components/VolumeControl";
import FullscreenButton from "./components/FullscreenButton";
import ViewerContextMenu from "./components/ViewerContextMenu";
import FollowControl from "./components/FollowControl";
import CreatorProfile from "./components/CreatorProfile";
import AdSlot from "./components/AdSlot";
import StreakWidget from "./components/StreakWidget";
import LiveStudioView from './views/LiveStudioView';
import SettingsView from './views/SettingsView';
import HubViews from './views/HubViews';
import { playCaptureChime, playChatChime } from "./utils/sound";
import {
  formatProTimeLeft,
  isEffectivePro,
  loadProfileProgress,
  saveProfileProgress,
  type ProfileProgress
} from "./lib/profileProgress";
import { releaseNotes } from "./data/releaseNotes";
import { getActivity, markActivity, type ActivitySnapshot } from "./lib/activity";
import QuestsShop from "./components/QuestsShop";
import WelcomeScreen from "./components/WelcomeScreen";
import AudioSettingsPanel from "./components/AudioSettingsPanel";
import RecordingQualityPanel from "./components/RecordingQualityPanel";
import WatchPartyTheater from "./components/WatchPartyTheater";
import ClipPublisher from "./components/ClipPublisher";
import HypeReelFeed from "./components/HypeReelFeed";
import UpdatePill from "./components/UpdatePill";
import HotkeyField from "./components/HotkeyField";
import BetaBadge from "./components/BetaBadge";
import BetaKeyRedeem from "./components/BetaKeyRedeem";
import BugTriage from "./components/BugTriage";
import ReportBugModal from "./components/ReportBugModal";
import UserManagement from "./components/UserManagement";
import AnimatedIcon, {
  AnimatedChatText,
  ANIMATED_ICON_KEYS,
  FREE_EMOTE_KEYS,
  PRO_EMOTE_KEYS,
  UserAnimatedBadge,
  iconLabel
} from "./components/AnimatedIcon";
import { fileUrl } from "./lib/fileUrl";
import { captureDesktop } from "./lib/desktopCapture";
import { openCaptureFile } from "./lib/captureFile";
import {
  loadAudioSettings,
  loadQualitySettings,
  persistAudioSettings,
  persistQualitySettings,
  type AudioSettings,
  type RecordingQualitySettings
} from "./lib/recordingSettings";
import {
  claimQuestReward,
  incrementQuestProgress,
  loadQuestsShop,
  redeemReward,
  type QuestProgress,
  type QuestsShopData,
  type RewardItem
} from "./lib/quests";

type Hotkeys = { record: string; replay: string; taken: string[] };

declare global {
  interface Window {
    __testUpdater?: (state: 'idle' | 'available' | 'downloading' | 'downloaded', percent?: number) => void;
    electronAPI: {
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
      getHotkeys: () => Promise<Hotkeys>;
      setHotkey: (action: 'record' | 'replay', accelerator: string) => Promise<Hotkeys & { ok: boolean }>;
      onBeforeQuit: (callback: () => Promise<void>) => () => void;
      stopLiveRecording: () => Promise<{ tempPath: string | null; size: number }>;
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
      deleteClip: (id: string) => Promise<any>;
      importClip: () => Promise<any>;
      quitApp: () => void;
      uninstallApp: () => Promise<{ success: boolean; message?: string }>;
      detectGame?: () => Promise<any>;
      showReadyToClip?: (data: { game?: string; thumbnail?: string; icon?: string; bufferSeconds?: number }) => void;
      trimClip?: (data: { inputPath: string; startSec: number; endSec: number }) => Promise<any>;
      exportHypereel?: (data: { inputPath: string; startSec?: number; endSec?: number; mode?: 'center' | 'blur'; caption?: string }) => Promise<any>;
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

type SettingsTab =
  | 'profile'
  | 'integrations'
  | 'video'
  | 'replay'
  | 'keybinds'
  | 'audio'
  | 'storage'
  | 'publishing'
  | 'overlay'
  | 'updates'
  | 'bugtriage'
  | 'usermgmt';

const settingsGroups: { category: string; items: { id: SettingsTab; label: string }[] }[] = [
  {
    category: 'Account',
    items: [
      { id: 'profile', label: 'Profile & Plan' },
      { id: 'integrations', label: 'Discord & Web Hub' },
      { id: 'bugtriage', label: 'Bug Triage' },
      { id: 'usermgmt', label: 'User Management' }
    ]
  },
  {
    category: 'Capture',
    items: [
      { id: 'video', label: 'Quality' },
      { id: 'replay', label: 'Replay & Game Detect' },
      { id: 'keybinds', label: 'Keybinds' },
      { id: 'audio', label: 'Audio Sources' }
    ]
  },
  {
    category: 'Clips',
    items: [
      { id: 'storage', label: 'Local Storage' },
      { id: 'publishing', label: 'Cloud Defaults' }
    ]
  },
  {
    category: 'App',
    items: [
      { id: 'overlay', label: 'Overlay & Chimes' },
      { id: 'updates', label: 'Updates & About' }
    ]
  }
];

const settingsItems = settingsGroups.flatMap(group =>
  group.items.map(item => ({ ...item, category: group.category }))
);

const NO_GAME_AUDIO = 'Windows did not provide game audio for this source. The microphone and picture still work.';
// Newest chunks kept beyond the replay length, so a clean keyframe always precedes the part that is saved.
const REPLAY_SPARE_CHUNKS = 3;
const LIVE_CLIP_SECONDS = 30;

// STUN lets broadcaster and viewers on different networks discover their public addresses.
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

// Drops guest and malformed messages. Broadcast channels are public, so this is not proof of identity.
function isChatMessage(message: any) {
  return !!message
    && typeof message.user_id === 'string' && /^[0-9a-f-]{36}$/i.test(message.user_id)
    && typeof message.username === 'string' && !!message.username.trim() && message.username.length <= 40
    && message.username.toLowerCase() !== 'guest'
    && typeof message.text === 'string' && !!message.text.trim() && message.text.length <= 240;
}

function chatFlairStyle(flair: unknown): React.CSSProperties {
  if (typeof flair !== 'string' || !flair.trim()) return {};
  const value = flair.trim().toLowerCase();
  if (/^#[0-9a-f]{3,8}$/i.test(value) || /^(rgb|hsl)a?\(/.test(value)) return { color: flair, textShadow: `0 0 8px ${flair}` };
  if (value === 'gold' || value === 'royal') return { color: '#FCD34D', textShadow: '0 0 9px rgba(251,191,36,.75)' };
  if (value === 'fire') return { color: '#FB7185', textShadow: '0 0 9px rgba(255,70,85,.8)' };
  if (value === 'ice' || value === 'neon') return { color: '#67E8F9', textShadow: '0 0 9px rgba(6,182,212,.8)' };
  if (value === 'rainbow') {
    return {
      background: 'linear-gradient(90deg,#22d3ee,#a78bfa,#f472b6,#fbbf24)',
      WebkitBackgroundClip: 'text',
      color: 'transparent'
    };
  }
  return {};
}

function nameAuraStyle(profile: Pick<ProfileProgress, 'nameAuraEnabled' | 'nameAuraColor' | 'nameGlow' | 'nameColor'>): React.CSSProperties {
  const enabled = profile.nameAuraEnabled ?? profile.nameGlow;
  const color = profile.nameAuraColor || profile.nameColor || '#06B6D4';
  return {
    color,
    textShadow: enabled ? `0 0 8px ${color}, 0 0 18px ${color}66` : undefined
  };
}

export default function App() {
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
      isHeadMod: false, isDeveloper: false, isModerator: false, activeIcon: null
    };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem('hd_profile_progress') || '{}') };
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
  const [hotkeys, setHotkeys] = useState<Hotkeys>({ record: 'F8', replay: 'F9', taken: [] });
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
  const [showWhatsNew, setShowWhatsNew] = useState(true);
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
  latestRef.current = {
    startRecording, stopRecording, saveReplayBuffer, startReplayBuffer, saveLiveClipSnapshot, endBroadcast, session
  };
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
  
  useEffect(() => {
    window.electronAPI?.getAppVersion()
      .then(version => {
        setAppVersion(version);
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

    const cleanupBeforeQuit = window.electronAPI?.onBeforeQuit(async () => {
      const userId = latestRef.current.session?.user?.id;
      if (!isBroadcastingRef.current || !userId) return;
      await (supabase as any).from('live_streams').update({ is_live: false, viewer_count: 0, stream_password: null }).eq('user_id', userId);
    });

    const handleUpdaterStatus = (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }) => {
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

  function setAutoClipsEnabled(value: boolean) {
    setAutoClipsEnabledState(value);
    localStorage.setItem('hd_auto_clips', String(value));
  }

  function setAutoClipsSensitivity(value: number) {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    setAutoClipsSensitivityState(clamped);
    localStorage.setItem('hd_auto_clips_sensitivity', String(clamped));
  }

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

  async function checkModerator(userId: string) {
    try {
      const [modResult, profileResult] = await Promise.all([
        supabase
          .from('moderators')
          .select('user_id')
          .eq('user_id', userId)
          .maybeSingle(),
        (supabase as any)
          .from('profiles')
          .select('is_moderator,is_head_mod')
          .eq('id', userId)
          .maybeSingle()
      ]);
      const { data, error } = modResult;
      setIsModerator((!error && !!data) || profileResult.data?.is_moderator === true || profileResult.data?.is_head_mod === true);
    } catch {
      setIsModerator(false);
    }
  }

  async function handleSignOut() {
    // Never leave the mic and screen streaming behind the sign-in screen.
    if (isBroadcasting) await endBroadcast();
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Failed to sign out from Supabase:', err);
    }
    setSession(null);
    setIsModerator(false);
    setIsPro(false);
    localStorage.removeItem('hd_guest');
    setShowWelcome(true);
  }

  async function refreshLibrary() {
    const data = await window.electronAPI.listLibrary();
    setLibraryData(data);
    setLibraryLoaded(true);
  }

  async function refreshDiskSpace() {
    try {
      setDiskSpace(await window.electronAPI.getDiskSpace());
    } catch (err) {
      console.error('Failed to read disk space:', err);
    }
  }

  function formatBytes(bytes: number) {
    if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`;
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${bytes} B`;
  }

  async function loadActiveStreams() {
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

  function sendLiveSignal(channel: any, payload: any) {
    void channel.send({ type: 'broadcast', event: 'signal', payload });
  }

  async function hotSwapCaptureSource(source: any) {
    try {
      const spec = liveQualitySpec(streamQuality);
      // The live audio mix keeps running, so only a new picture is needed.
      const { stream: capture } = await captureDesktop({ sourceId: source.id, width: spec.width, height: spec.height, fps: 60, audio: false });
      const newVideoTrack = capture.getVideoTracks()[0];
      for (const peer of livePeersRef.current.values()) {
        for (const sender of peer.getSenders()) {
          if (sender.track?.kind === 'video') await sender.replaceTrack(newVideoTrack);
        }
      }
      const oldVideoTracks = liveStreamRef.current?.getVideoTracks() ?? [];
      if (liveStreamRef.current) {
        oldVideoTracks.forEach(track => liveStreamRef.current?.removeTrack(track));
        liveStreamRef.current.addTrack(newVideoTrack);
      }
      oldVideoTracks.forEach(track => track.stop());
      if (livePreviewRef.current) livePreviewRef.current.srcObject = liveStreamRef.current;
    } catch (err: any) {
      setErrorBanner(truncateError(err));
    }
  }

  function extractWatchUrl(input: string) {
    const value = input.trim();
    const youtube = value.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (youtube?.[1]) return `https://www.youtube.com/watch?v=${youtube[1]}`;
    return value;
  }

  function playWatchUrlNow(value = watchUrlInput) {
    const url = extractWatchUrl(value);
    if (!url) return;
    setWatchQueue(queue => [url, ...queue.filter(item => item !== url)]);
    setWatchUrlInput('');
    broadcastPlayback('load', url, 0, 1);
    if (isBroadcasting) void supabase.from('live_streams').update({ watch_url: url }).eq('user_id', session?.user?.id);
  }

  function addWatchQueueItem(value = watchUrlInput) {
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
    const next = watchQueue.slice(1);
    const url = next[0];
    setWatchQueue(next);
    if (url) broadcastPlayback('load', url, 0, 1);
    if (isBroadcasting) void supabase.from('live_streams').update({ watch_url: url || null, watch_queue: next }).eq('user_id', session?.user?.id);
  }

  function emitWatchReaction(emoji: string) {
    setWatchReaction(emoji);
    window.setTimeout(() => setWatchReaction(current => current === emoji ? null : current), 1800);
    void liveBroadcastChannelRef.current?.send({ type: 'broadcast', event: 'watch-reaction', payload: { emoji } });
  }

  function submitViewerWatchUrl(url: string) {
    const clean = extractWatchUrl(url);
    if (!clean || watchingStream?.allow_viewer_links === false) return;
    void liveViewerChannelRef.current?.send({
      type: 'broadcast',
      event: 'watch-queue-add',
      payload: { url: clean }
    });
    setWatchUrlInput('');
  }

  async function changeWatchSourceMode(mode: 'link' | 'screen') {
    setWatchSourceMode(mode);
    if (mode !== 'screen' || !isBroadcasting) return;
    const source = await resolveCaptureSource();
    if (source) await hotSwapCaptureSource(source);
  }

  function broadcastPlayback(action: 'play' | 'pause' | 'seek' | 'load', videoUrl: string, currentTime: number, playbackRate = 1) {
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

  /** Saves the last seconds of the running stream, taken from the recording that is already being made. */
  async function saveLiveClipSnapshot() {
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
      const duration = Math.min(chunks.length + 1, LIVE_CLIP_SECONDS);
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
        temporary: true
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
    if (!window.electronAPI?.startLiveRecording) return;
    try {
      await window.electronAPI.startLiveRecording(title);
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
    if (!result?.tempPath || result.size < 1000) return null;
    return result;
  }

  function markCurrentActivity() {
    const owner = session?.user?.id || 'guest';
    setActivitySnapshot(markActivity(owner));
  }

  async function refreshAccountProgress() {
    const userId = session?.user?.id;
    if (!userId) return;
    const progress = await loadProfileProgress(userId);
    setProfileProgress(progress);
    setIsPro(isEffectivePro(progress));
  }

  async function updateNameAura(patch: Pick<Partial<ProfileProgress>, 'nameAuraEnabled' | 'nameAuraColor'>) {
    const next = { ...profileProgress, ...patch };
    setProfileProgress(next);
    saveProfileProgress(next);
    localStorage.setItem('hd_name_aura_enabled', String(next.nameAuraEnabled));
    localStorage.setItem('hd_name_aura_color', next.nameAuraColor);
    if (!session?.user?.id) return;
    const modern = {
      id: session.user.id,
      name_aura_enabled: next.nameAuraEnabled,
      name_aura_color: next.nameAuraColor
    };
    const { error } = await (supabase as any).from('profiles').upsert(modern, { onConflict: 'id' });
    if (error) {
      const fallback = await (supabase as any).from('profiles').upsert({
        id: session.user.id,
        name_glow: next.nameAuraEnabled,
        name_color: next.nameAuraColor
      }, { onConflict: 'id' });
      if (fallback.error) console.warn('[Profile] Name aura persisted locally only:', fallback.error);
    }
  }

  /** PRO/staff perk: equip an animated name icon saved on the profile row. */
  async function updateActiveIcon(icon: string | null) {
    const next = { ...profileProgress, activeIcon: icon };
    setProfileProgress(next);
    saveProfileProgress(next);
    if (!session?.user?.id) return;
    const { error } = await (supabase as any)
      .from('profiles')
      .upsert({ id: session.user.id, active_icon: icon }, { onConflict: 'id' });
    if (error) console.warn('[Profile] Animated icon saved locally only:', error);
  }

  const canUseAnimatedIcons = isPro || profileProgress.isHeadMod || profileProgress.isDeveloper;

  async function refreshQuests(showErrors = false) {
    const userId = session?.user?.id;
    if (!userId) {
      setQuestsShopData({ quests: [], rewards: [], unclaimedCount: 0 });
      return;
    }
    setQuestsLoading(true);
    try {
      const data = await loadQuestsShop(userId);
      setQuestsShopData(data);
    } catch (err: any) {
      console.error('Failed to load quests and rewards:', err);
      if (showErrors) setErrorBanner(`Could not refresh quests: ${truncateError(err)}`);
    } finally {
      setQuestsLoading(false);
    }
  }

  function trackQuestProgress(actionType: 'clip_saved' | 'chat_messages' | 'watch_party_joined' | 'stream_minutes', amount = 1) {
    if (!session?.user?.id) return;
    void incrementQuestProgress(actionType, amount)
      .then(() => refreshQuests())
      .catch(err => console.warn(`[QuestProgress] ${actionType} was not recorded:`, err));
  }

  async function handleClaimQuest(quest: QuestProgress) {
    if (!session?.user?.id) {
      requireAccount('Quest rewards');
      return;
    }
    setQuestAction(`quest:${quest.id}`);
    setErrorBanner(null);
    try {
      await claimQuestReward(quest);
      await Promise.all([refreshAccountProgress(), refreshQuests()]);
      setSuccessBanner('Quest reward claimed!');
      window.setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err: any) {
      setErrorBanner(`Could not claim quest reward: ${truncateError(err)}`);
    } finally {
      setQuestAction(null);
    }
  }

  async function handleRedeemReward(reward: RewardItem) {
    if (!session?.user?.id) {
      requireAccount('The rewards shop');
      return;
    }
    setQuestAction(`reward:${reward.id}`);
    setErrorBanner(null);
    try {
      await redeemReward(reward.id);
      await Promise.all([refreshAccountProgress(), refreshQuests()]);
      setSuccessBanner(`${reward.name} redeemed!`);
      window.setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err: any) {
      setErrorBanner(`Could not redeem reward: ${truncateError(err)}`);
    } finally {
      setQuestAction(null);
    }
  }

  function openSponsoredOffer(url: string) {
    const withSubId = url.split('{subid}').join(encodeURIComponent(session?.user?.id || ''));
    let parsed: URL;
    try {
      parsed = new URL(withSubId);
    } catch {
      setErrorBanner('This offer link is invalid.');
      return;
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      setErrorBanner('This offer link is not supported.');
      return;
    }
    window.electronAPI?.openExternal?.(parsed.toString());
  }

  async function awardXp(xpDelta: number) {
    await progression.award(xpDelta);
  }

  async function startBroadcast() {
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
      const mic = await requestMicrophone(audioSettings);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      liveMixerRef.current = mixer;
      liveStreamRef.current = mixer.stream;
      streamMutedRef.current = false;
      setStreamMuted(false);
      setMicMuted(false);
      setHasMic(!!mic);
      if (livePreviewRef.current) livePreviewRef.current.srcObject = mixer.stream;
      void startLiveRecording(mixer.recordingStream, liveTitle);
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

      const roomChannel = supabase
        .channel(`live-room-${session.user.id}`)
        .on('broadcast', { event: 'signal' }, async ({ payload }: any) => {
          if (!payload || payload.to !== session.user.id || !liveStreamRef.current) return;
          let peer = livePeersRef.current.get(payload.from);
          if (payload.type === 'bye') {
            peer?.close();
            livePeersRef.current.delete(payload.from);
            liveViewersWatchedRef.current.add(payload.from);
            void syncLiveViewerCount();
            return;
          }
          // Late candidates from a viewer who already left must not open an empty connection.
          if (!peer && payload.type !== 'offer') return;
          // A new offer means the viewer rejoined with a fresh connection, so the old peer is dead.
          if (!peer || payload.type === 'offer') {
            peer?.close();
            peer = new RTCPeerConnection(RTC_CONFIG);
            const viewerPeer = peer;
            viewerPeer.oniceconnectionstatechange = () => {
              healthCheckRef.current?.();
              if (viewerPeer.iceConnectionState === 'disconnected') void syncLiveViewerCount();
              if (viewerPeer.iceConnectionState !== 'failed') return;
              // Report the failure for a while, then forget the connection; it cannot recover.
              window.setTimeout(() => {
                if (livePeersRef.current.get(payload.from) !== viewerPeer) return;
                viewerPeer.close();
                livePeersRef.current.delete(payload.from);
                liveViewersWatchedRef.current.add(payload.from);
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
              if (event.candidate) sendLiveSignal(roomChannel, {
                from: session.user.id,
                to: payload.from,
                type: 'ice',
                data: event.candidate
              });
            };
            livePeersRef.current.set(payload.from, peer);
            liveViewersWatchedRef.current.add(payload.from);
            void syncLiveViewerCount();
          }
          if (payload.type === 'offer') {
            await peer.setRemoteDescription(new RTCSessionDescription(payload.data));
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            sendLiveSignal(roomChannel, {
              from: session.user.id,
              to: payload.from,
              type: 'answer',
              data: answer,
              streamMuted: streamMutedRef.current
            });
          } else if (payload.type === 'ice') {
            await peer.addIceCandidate(new RTCIceCandidate(payload.data));
          }
        })
        .on('broadcast', { event: 'watch-queue-add' }, ({ payload }: any) => {
          if (!allowViewerLinks || typeof payload?.url !== 'string') return;
          const url = extractWatchUrl(payload.url);
          if (!url) return;
          setWatchQueue(queue => {
            const next = Array.from(new Set([...queue, url]));
            void supabase.from('live_streams').update({ watch_queue: next }).eq('user_id', session.user.id);
            void roomChannel.send({ type: 'broadcast', event: 'watch-queue', payload: { queue: next } });
            return next;
          });
        })
        .on('broadcast', { event: 'watch-reaction' }, ({ payload }: any) => {
          if (!payload?.emoji) return;
          setWatchReaction(payload.emoji);
          window.setTimeout(() => setWatchReaction(current => current === payload.emoji ? null : current), 1800);
        })
        .subscribe();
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
    liveStreamRef.current?.getTracks().forEach(track => track.stop());
    liveStreamRef.current = null;
    liveMixerRef.current?.close();
    liveMixerRef.current = null;
  }

  function toggleStreamMute() {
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
    const next = { ...audioSettings, levels: { ...audioSettings.levels, [source]: level } };
    setAudioSettings(next);
    persistAudioSettings(next);
  }

  function toggleMicMute() {
    liveMixerRef.current?.setMicMuted(!micMuted);
    setMicMuted(!micMuted);
  }

  async function savePostStreamRecording() {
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
    // The profile would otherwise open behind the fullscreen player.
    if (document.fullscreenElement) void document.exitFullscreen();
    setCreatorProfile({ username: stream.username, userId: stream.user_id });
    setActiveView('creator');
  }

  async function watchStream(stream: any) {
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
    setWatchingStream(stream);
    setLiveChatMessages([]);

    const channel = supabase
      .channel(`live-room-${stream.user_id}`)
      .on('broadcast', { event: 'signal' }, async ({ payload }: any) => {
        if (!payload || payload.to !== liveViewerIdRef.current) return;
        if (payload.type === 'answer') {
          setWatchedStreamMuted(!!payload.streamMuted);
          await livePeerRef.current?.setRemoteDescription(new RTCSessionDescription(payload.data));
        } else if (payload.type === 'ice') {
          await livePeerRef.current?.addIceCandidate(new RTCIceCandidate(payload.data));
        }
      })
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
      })
      .subscribe(status => {
        if (status !== 'SUBSCRIBED') return;
        const peer = new RTCPeerConnection(RTC_CONFIG);
        livePeerRef.current = peer;
        // Without these the offer has no media sections, so the broadcaster cannot send anything back.
        peer.addTransceiver('video', { direction: 'recvonly' });
        peer.addTransceiver('audio', { direction: 'recvonly' });
        peer.ontrack = event => setLiveRemoteStream(event.streams[0] || null);
        peer.onicecandidate = event => {
          if (event.candidate) sendLiveSignal(channel, {
            from: liveViewerIdRef.current,
            to: stream.user_id,
            type: 'ice',
            data: event.candidate
          });
        };
        void peer.createOffer().then(async offer => {
          await peer.setLocalDescription(offer);
          sendLiveSignal(channel, {
            from: liveViewerIdRef.current,
            to: stream.user_id,
            type: 'offer',
            data: offer
          });
        });
      });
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
      await watchStream({ ...stream, is_private: false });
    } catch (err: any) {
      setPrivateWatchError(err?.message || 'Could not verify password.');
    }
  }

  async function stopWatching() {
    if (liveViewerChannelRef.current) {
      // Lets the broadcaster drop this connection instead of reporting it as lost.
      if (watchingStream) await liveViewerChannelRef.current.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: liveViewerIdRef.current, to: watchingStream.user_id, type: 'bye' }
      });
      await supabase.removeChannel(liveViewerChannelRef.current);
      liveViewerChannelRef.current = null;
    }
    if (liveChatChannelRef.current) {
      await supabase.removeChannel(liveChatChannelRef.current);
      liveChatChannelRef.current = null;
    }
    livePeerRef.current?.close();
    livePeerRef.current = null;
    setLiveRemoteStream(null);
    setWatchedStreamMuted(false);
    setWatchingStream(null);
  }

  async function sendLiveChat(channel: any, setMessages: typeof setLiveChatMessages) {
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

  function selectStreamQuality(quality: '720p' | '1080p' | '1440p') {
    if (quality !== '720p' && !isPro) {
      setShowProModal(true);
      return;
    }
    setStreamQuality(quality);
  }

  async function resolveCaptureSource() {
    try {
      const latestSources = await window.electronAPI.getSources();
      setSources(latestSources);
      const selectedWindow = selectedSourceRef.current?.id?.startsWith('window:')
        ? latestSources.find(source => source.id === selectedSourceRef.current.id)
        : null;
      if (selectedWindow) {
        selectedSourceRef.current = selectedWindow;
        setSelectedSource(selectedWindow);
        window.electronAPI.setCaptureSource(selectedWindow.id);
        return selectedWindow;
      }
      if (autoGameCapture && detectedGame?.keywords?.length) {
        const gameWindow = latestSources.find(source =>
          source.id.startsWith('window:') &&
          detectedGame.keywords.some((keyword: string) =>
            source.name?.toLowerCase().includes(keyword.toLowerCase())
          )
        );
        if (gameWindow) {
          selectedSourceRef.current = gameWindow;
          setSelectedSource(gameWindow);
          window.electronAPI.setCaptureSource(gameWindow.id);
          return gameWindow;
        }

      }

      if (!autoGameCapture && selectedSourceRef.current) {
        const current = latestSources.find(source => source.id === selectedSourceRef.current.id);
        if (current) {
          window.electronAPI.setCaptureSource(current.id);
          return current;
        }
      }

      const primaryScreen = latestSources.find(source => source.id.startsWith('screen:'));
      const fallback = primaryScreen || latestSources[0] || null;
      if (fallback) {
        selectedSourceRef.current = fallback;
        setSelectedSource(fallback);
        window.electronAPI.setCaptureSource(fallback.id);
      }
      return fallback;
    } catch (err) {
      console.error('Failed to resolve capture source:', err);
      return selectedSourceRef.current;
    }
  }

  async function refreshCaptureSources() {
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
    if (captureChimesEnabled && audioSettings.enabledSources.clipSound !== false) {
      playCaptureChime(type, (audioSettings.levels.clipSound ?? 100) / 100);
    }
  }

  async function startReplayBuffer() {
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
      if (audioMissing) setErrorBanner(NO_GAME_AUDIO);

      replayStreamRef.current = stream;
      setPreviewStream(stream);
      const mic = await requestMicrophone(audioSettings);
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
      const hasAudio = recordingStream.getAudioTracks().length > 0;
      const candidates = hasAudio
        ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm']
        : ['video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'];
      const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const videoBitsPerSecond = qualitySettings.bitrateKbps * 1000;
      const recorder = new MediaRecorder(recordingStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond,
        // A keyframe every second lets a replay start cleanly at any point.
        videoKeyFrameIntervalDuration: 1000
      } as MediaRecorderOptions);
      replayRecorderRef.current = recorder;
      stream.getVideoTracks()[0].onended = () => {
        // The captured window closed: pick a new source instead of buffering nothing.
        if (run === replayRunRef.current && replayEnabledRef.current) void latestRef.current.startReplayBuffer();
      };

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

      recorder.start(1000);
    } catch (err: any) {
      console.error("Failed to start replay buffer:", err);
      if (run !== replayRunRef.current) return;
      stopReplayBuffer();
      setReplayEnabled(false);
      setErrorBanner(`Replay buffer could not start: ${truncateError(err)}`);
    }
  }

  /**
   * Watches the mixed mic + desktop audio for sudden loud bursts. Two loud samples in a row
   * (~240 ms) count as a spike; a 35-second cooldown keeps Auto-Clips from flooding the library.
   */
  function attachAutoClipMonitor(mixer: ReturnType<typeof createLiveMixer>) {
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
    if (autoClipTimerRef.current !== null) {
      window.clearInterval(autoClipTimerRef.current);
      autoClipTimerRef.current = null;
    }
    autoClipDetachRef.current?.();
    autoClipDetachRef.current = null;
    autoClipLoudStreakRef.current = 0;
  }

  function stopReplayBuffer() {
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
      if (captured.audioMissing) setErrorBanner(NO_GAME_AUDIO);
      const mic = await requestMicrophone(audioSettings);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      captureAudioMixerRef.current = mixer;
      file = await openCaptureFile();
      // The record key was pressed again before zero.
      if (!(await counted) || stopRequestedRef.current) return fail("");

      const recordingStream = mixer.recordingStream;
      const candidates = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(recordingStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: qualitySettings.bitrateKbps * 1000
      });
      mediaRecorderRef.current = recorder;
      const output = file;
      recorder.ondataavailable = event => { if (event.data.size > 0) output.write(event.data); };
      recorder.onstop = () => {
        const duration = (Date.now() - startTimeRef.current) / 1000;
        mixer.close();
        if (captureAudioMixerRef.current === mixer) captureAudioMixerRef.current = null;
        streamRef.current = null;
      setPreviewStream(null);
        void saveRecording(output, duration);
      };
      // The game or window closed: finish the clip normally instead of recording a frozen picture.
      stream.getVideoTracks()[0].onended = () => latestRef.current.stopRecording();

      recorder.start(1000);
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

  async function saveRecording(file: Awaited<ReturnType<typeof openCaptureFile>>, duration: number) {
    try {
      setStatusMessage("SAVING RAW CAPTURE...");
      const raw = await file.finish();
      playConfiguredChime('clip');
      setStatusMessage("COMPRESSING...");
      const compressed = await window.electronAPI!.compressVideo({
        inputPath: raw.filePath,
        outputPath: raw.filePath.replace(/\.webm$/, ".mp4"),
        duration,
        quality: qualitySettings
      });
      const libraryEntry = await window.electronAPI!.saveClip({
        filePath: compressed.path,
        title: `Capture ${new Date().toLocaleTimeString()}`,
        durationSec: Math.round(duration),
        source: 'capture',
        temporary: true
      });
      trackQuestProgress('clip_saved');
      progression.track('clips');
      openInPublisher({ path: libraryEntry.filePath, size: compressed.size, libraryId: libraryEntry.id }, libraryEntry.title);
      setStatusMessage("READY TO PREVIEW & PUBLISH");
      if (raw.incomplete) setErrorBanner('The disk stopped accepting data, so the end of this recording is missing. Check your free space.');
      refreshLibrary();
      setActiveView('capture');
    } catch (err: any) {
      setErrorBanner("Error: " + truncateError(err));
      setStatusMessage("");
    }
  }

  function openInPublisher(video: { path: string; size?: number; libraryId?: string; publishedUrl?: string | null; durationSec?: number; source?: string }, title: string) {
    setCompressedVideo(video);
    setFormData(current => ({ ...current, title }));
  }

  function chooseSource(id: string) {
    const source = sources.find(item => item.id === id);
    if (!source) return;
    setSelectedSource(source);
    selectedSourceRef.current = source;
    window.electronAPI.setCaptureSource(source.id);
  }

  function clipActions(clip: any) {
    return {
      onOpen: () => {
        openInPublisher({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id, publishedUrl: clip.publishedUrl, durationSec: clip.durationSec, source: clip.source }, clip.title);
        setActiveView('capture');
        scrollRef.current?.scrollTo(0, 0);
      },
      onFavorite: () => void toggleFavorite(clip.id),
      onTrim: () => setTrimmingClip(clip),
      onHypeTrim: () => {
        const maxSec = 60;
        const duration = Number(clip.durationSec) || 0;
        const endSec = duration > maxSec ? maxSec : duration;
        setTrimmingClip({ ...clip, durationSec: endSec, maxSec, startSec: 0, hypeTrim: true });
      },
      onDelete: () => void deleteClip(clip.id),
      onCopyLink: () => {
        void navigator.clipboard.writeText(clip.publishedUrl);
        setSuccessBanner('Link copied!');
        setTimeout(() => setSuccessBanner(null), 2500);
      }
    };
  }

  function selectCaptureQuality(quality: '1080p' | '1440p' | '4k') {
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
    setQualitySettings(next);
    persistQualitySettings(next);
  }

  function toggleRecording() {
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

  /** Account-only actions show a clean sign-in prompt; local clips are never touched. */
  function requireAccount(action: string) {
    if (session?.user) return true;
    setErrorBanner(`${action} needs an account. Sign in or create one — your local clips stay right where they are.`);
    openSignIn();
    return false;
  }

  async function handlePublish(postToHypeReel = false) {
    if (!compressedVideo || isPublishing) return;
    if (!requireAccount('Publishing clips')) return;
    if (!formData.title.trim()) {
      setErrorBanner('Give the clip a title before publishing.');
      return;
    }
    localStorage.setItem("discordHandle", formData.discordHandle);
    localStorage.setItem("webhookUrl", formData.webhookUrl);
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsPublishing(true);
    try {
      const libraryClip = libraryData.clips.find(clip => clip.id === compressedVideo.libraryId);
      const result = await window.electronAPI!.publishClip({
        filePath: compressedVideo.path,
        clipId: compressedVideo.libraryId,
        userId: session?.user?.id,
        accessToken: session?.access_token,
        ...formData,
        title: formData.title.trim(),
        durationSec: compressedVideo.durationSec ?? libraryClip?.durationSec,
        isHypereel: postToHypeReel,
        aspectRatio: compressedVideo.source === 'hypereel' ? '9:16' : '16:9'
      });
      setCompressedVideo((current: any) => current?.path === compressedVideo.path ? { ...current, publishedUrl: result.publicUrl } : current);
      setSuccessBanner(result.discord === 'sent' ? "Published to HypeDrop & Discord!" : "Published to HypeDrop!");
      if (result.discord === 'failed') setErrorBanner('The clip is online, but the Discord post failed. Check the webhook URL.');
      progression.track('publishes');
      refreshLibrary();
      // The clip is already online, so a problem with XP must not look like a failed upload.
      awardXp(100).catch(err => console.warn('[XP] Publish reward failed:', err));
    } catch (err: any) {
      setErrorBanner("Publishing failed: " + truncateError(err));
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleImport() {
    const entry = await window.electronAPI.importClip();
    if (entry) {
      refreshLibrary();
      openInPublisher({ path: entry.filePath, libraryId: entry.id }, entry.title);
      setActiveView('capture');
    }
  }

  async function resolveAutoClip(id: string, keep: boolean) {
    try {
      await window.electronAPI.resolveAutoClip?.(id, keep);
      await refreshLibrary();
      if (keep) {
        trackQuestProgress('clip_saved');
        progression.track('clips');
        setSuccessBanner('Auto-Clip kept in your library.');
      } else {
        setSuccessBanner('Auto-Clip discarded.');
      }
      setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err: any) {
      setErrorBanner(truncateError(err));
    }
  }

  async function toggleFavorite(id: string) {
    const starred = libraryData.clips.find(clip => clip.id === id)?.favorite;
    await window.electronAPI.toggleFavorite(id);
    if (!starred) progression.trackStar(id);
    refreshLibrary();
  }

  async function deleteClip(id: string) {
    if (confirm("Are you sure you want to delete this clip?")) {
      if (compressedVideo?.libraryId === id) setCompressedVideo(null);
      try {
        await window.electronAPI.deleteClip(id);
      } catch (err) {
        setErrorBanner(truncateError(err));
      }
      refreshLibrary();
    }
  }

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

  async function quickRepair() {
    try {
      const latestSources = await window.electronAPI.getSources();
      setSources(latestSources);
      await refreshLibrary();
      setSuccessBanner('Quick repair complete: sources and library refreshed.');
      setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err: any) {
      setErrorBanner(`Quick repair failed: ${err?.message || String(err)}`);
    }
  }

  function diagnosticReport() {
    return {
      version: appVersion,
      activeView,
      detectedGame,
      sourceCount: sources.length,
      clipCount: libraryData.clips.length,
      storageUsedMb: libraryData.storageUsedMb,
      isPro,
      isRecording,
      replayEnabled,
      captureQuality
    };
  }

  /** Everything a moderator needs to reproduce a report, attached automatically. */
  function bugDiagnostics() {
    return {
      ...diagnosticReport(),
      os: `${navigator.platform} · ${navigator.userAgent}`,
      gpu: detectedGpus,
      encoder: qualitySettings.encoder || 'auto',
      gpuEncoder: qualitySettings.gpu || 'auto',
      fps: clipFps,
      bitrateKbps: qualitySettings.bitrateKbps,
      autoClips: autoClipsEnabled,
      isGuest,
      reportedAt: new Date().toISOString()
    };
  }

  function openBugReport() {
    if (!requireAccount('Bug reports')) return;
    setShowBugReport(true);
  }

  const updateProps = {
    state: updateState,
    version: updateVersion,
    percent: downloadPercent,
    error: updateError,
    // Installing restarts the app, so it waits until nothing is being recorded or streamed.
    blocked: isRecording || isBroadcasting || isSavingLiveRecording,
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

  function handleSettingsSearch(value: string) {
    setSettingsSearch(value);
    const query = value.trim().toLowerCase();
    if (!query) return;
    const match = accountSettingsItems.find(item =>
      `${item.category} ${item.label}`.toLowerCase().includes(query)
    );
    if (match) setSettingsTab(match.id);
  }

  function openSignIn() {
    localStorage.removeItem('hd_guest');
    localStorage.removeItem('hypedrop_seen_welcome');
    setShowWelcome(true);
  }

  function handleProUpgrade() {
    if (!session) {
      setShowProModal(false);
      openSignIn();
      return;
    }

    const checkoutUrl = import.meta.env.VITE_PRO_CHECKOUT_URL as string | undefined;
    if (!checkoutUrl) {
      setCheckoutBanner('HypeDrop Pro checkout is not configured yet.');
      return;
    }

    const separator = checkoutUrl.includes('?') ? '&' : '?';
    const userId = encodeURIComponent(session.user.id);
    const email = encodeURIComponent(session.user.email || '');
    window.open(
      `${checkoutUrl}${separator}checkout[custom][user_id]=${userId}&checkout[email]=${email}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  function settingsCard(title: string, description: string, content: React.ReactNode) {
  return (
      <div className="p-5 bg-surface rounded-xl border border-line ">
        <h2 className="display text-2xl">{title}</h2>
        <p className="mb-7 mt-1.5 text-sm text-soft">{description}</p>
        {content}
      </div>
    );
  }

  function renderSettingsCard(tab: SettingsTab) {
    switch (tab) {
      case 'profile':
        return settingsCard(
          'Profile & Plan',
          'Your HypeDrop account and subscription status.',
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[180px]">
              <p className="text-sm font-semibold text-white">
                <UserAnimatedBadge icon={profileProgress.activeIcon} size={15} className="mr-1.5" />
                {liveUsername || session?.user?.email || (isGuest ? 'Guest' : 'Not signed in')}
              </p>
              <p className="text-xs text-dim">{session?.user?.email || 'Sign in to sync your account'}</p>
            </div>
            {isPro ? (
              <span className="px-2 py-1 rounded bg-amber-300 text-black text-2xs font-extrabold">
                {proPassTimeLeft ? `PRO PASS · ${proPassTimeLeft}` : 'PRO'}
              </span>
            ) : (
              <button onClick={() => setShowProModal(true)} className="px-3 py-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-bold hover:bg-amber-500/20">
                Upgrade PRO
              </button>
            )}
            {profileProgress.isHeadMod && <span className="px-2 py-1 rounded border border-rose-400/50 bg-rose-500/15 text-rose-300 text-2xs font-extrabold">HEAD MOD</span>}
            {profileProgress.isDeveloper && <span className="px-2 py-1 rounded border border-cyan-400/50 bg-cyan-500/15 text-cyan-300 text-2xs font-extrabold">DEV</span>}
            {!profileProgress.isHeadMod && (isModerator || profileProgress.isModerator) && <span className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/20 text-amber-400 text-2xs font-bold">MOD</span>}
            {profileProgress.isBetaTester && <BetaBadge />}
            <button
              onClick={openBugReport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold"
            >
              <Bug size={13} /> Report a Bug
            </button>
            <button
              onClick={session ? handleSignOut : openSignIn}
              className="px-3 py-1.5 rounded-lg bg-raised hover:bg-lift text-xs font-semibold text-white"
            >
              {session ? 'Sign Out' : 'Sign In'}
            </button>
            {session?.user && <UsernameEditor userId={session.user.id} username={liveUsername} />}
            <div className="w-full">
              <BetaKeyRedeem
                signedIn={!!session?.user}
                onSignIn={openSignIn}
                onRedeemed={() => { setSuccessBanner('Beta key redeemed — BETA TESTER unlocked!'); setTimeout(() => setSuccessBanner(null), 3000); void refreshAccountProgress(); }}
              />
            </div>
            <div className="w-full pt-3 border-t border-line">
              <p className="text-xs font-semibold text-white">Animated Name Icon</p>
              <p className="mt-0.5 text-2xs text-dim">Equip an animated flair next to your name in chat, leaderboards and profiles.</p>
              {canUseAnimatedIcons ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => void updateActiveIcon(null)}
                    title="No icon"
                    className={`grid h-9 w-9 place-items-center rounded-lg border text-2xs font-bold ${!profileProgress.activeIcon ? 'border-ice bg-iris/30 text-white' : 'border-line bg-well text-dim hover:text-white'}`}
                  >
                    Off
                  </button>
                  {ANIMATED_ICON_KEYS.map(key => (
                    <button
                      key={key}
                      onClick={() => void updateActiveIcon(key)}
                      title={iconLabel(key)}
                      aria-label={`Equip ${iconLabel(key)}`}
                      className={`grid h-9 w-9 place-items-center rounded-lg border transition-colors ${profileProgress.activeIcon === key ? 'border-ice bg-iris/30' : 'border-line bg-well hover:border-soft'}`}
                    >
                      <AnimatedIcon icon={key} size={17} />
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  onClick={() => setShowProModal(true)}
                  className="mt-2 flex w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                >
                  <span>Animated icons are a HypeDrop PRO perk</span>
                  <span className="text-2xs">Upgrade PRO</span>
                </button>
              )}
            </div>
            <div className="w-full pt-3 border-t border-line grid grid-cols-2 gap-3">
              <div className="text-xs text-soft">
                <span className="font-bold text-cyan-300">LVL {profileProgress.level}</span>
                <p className="mt-1">{profileProgress.xp % 250} / 250 XP · {profileProgress.hypePoints} HypePoints</p>
                <div className="mt-2 h-1.5 rounded-full bg-well overflow-hidden">
                  <div className="h-full bg-beam" style={{ width: `${((profileProgress.xp % 250) / 250) * 100}%` }} />
                </div>
              </div>
              {profileProgress.level >= 3 && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Name aura color"
                    value={profileProgress.nameAuraColor}
                    onChange={e => void updateNameAura({ nameAuraColor: e.target.value })}
                    className="h-8 w-10 rounded-lg bg-well"
                  />
                  <span className="px-2 py-1 rounded-lg bg-well text-xs font-bold inline-flex items-center gap-1" style={nameAuraStyle(profileProgress)}>
                    <UserAnimatedBadge icon={profileProgress.activeIcon} size={14} />
                    @{liveUsername || 'creator'}
                  </span>
                </div>
              )}
              {profileProgress.level >= 5 && (
                <button
                  onClick={() => {
                    void updateNameAura({ nameAuraEnabled: !profileProgress.nameAuraEnabled });
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-bold ${profileProgress.nameAuraEnabled ? 'bg-iris text-white' : 'bg-raised'}`}
                >
                  Name Aura {profileProgress.nameAuraEnabled ? 'On' : 'Off'}
                </button>
              )}
              {profileProgress.level >= 7 && (
                <select
                  value={profileProgress.nameFont}
                  onChange={e => {
                    const next = { ...profileProgress, nameFont: e.target.value };
                    setProfileProgress(next);
                    saveProfileProgress(next);
                    void (supabase as any).from('profiles').upsert({ id: session?.user?.id, name_font: next.nameFont }, { onConflict: 'id' });
                  }}
                  className="h-8 bg-well border border-line rounded-lg px-2 text-xs"
                >
                  <option>Inter</option>
                  <option>Orbitron</option>
                  <option>Mono</option>
                  <option>Serif</option>
                </select>
              )}
            </div>
          </div>
        );
      case 'bugtriage':
        return (
          <div className="p-5 bg-surface rounded-xl border border-line">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="display text-2xl">Bug Triage</h2>
                <p className="mb-7 mt-1.5 text-sm text-soft">
                  {canModerate ? 'Review reported bugs and award Hype Points for verified reports.' : 'Moderator only.'}
                </p>
              </div>
              <button
                onClick={openBugReport}
                className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
              >
                <Bug size={13} /> Report a Bug
              </button>
            </div>
            {canModerate
              ? <BugTriage />
              : <p className="text-sm text-dim">This area is only visible to moderators.</p>}
          </div>
        );
      case 'usermgmt':
        return profileProgress.isHeadMod
          ? settingsCard('User Management', 'Head moderator console: beta keys and team roles.', <UserManagement />)
          : settingsCard('User Management', 'Head moderators only.', <p className="text-sm text-dim">This area is only visible to head moderators.</p>);
      case 'integrations':
        return settingsCard(
          'Discord & Web Hub',
          'Configure Discord defaults and open the HypeDrop web hub.',
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-soft mb-1">Discord Handle</label>
              <input
                type="text"
                value={formData.discordHandle}
                onChange={e => {
                  setFormData({ ...formData, discordHandle: e.target.value });
                  localStorage.setItem('discordHandle', e.target.value);
                }}
                className="w-full bg-well border border-line rounded-lg p-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-soft mb-1">Webhook URL</label>
              <input
                type="text"
                value={formData.webhookUrl}
                onChange={e => {
                  setFormData({ ...formData, webhookUrl: e.target.value });
                  localStorage.setItem('webhookUrl', e.target.value);
                }}
                className="w-full bg-well border border-line rounded-lg p-2 text-sm text-white"
              />
            </div>
            <a
              href="https://hyped-rob-run-tracker.pages.dev/clips/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-xs text-cyan-400 hover:text-cyan-300"
            >
              Open Web Hub <ExternalLink size={13} />
            </a>
          </div>
        );
      case 'video':
  return (
          <RecordingQualityPanel
            settings={qualitySettings}
            onChange={setQualitySettings}
            gpus={detectedGpus}
          />
        );
      case 'replay':
        return settingsCard(
          'Replay & Game Detect',
          'Configure instant replay and automatic game-window capture.',
          <div className="space-y-4">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-deep border border-line text-2xs">
              <span className="text-cyan-300">{formatLiveElapsed(replayDurationSec)}</span>
              <span className="text-soft">{captureQuality === '4k' ? '4K' : captureQuality} • {clipFps}fps • {Math.round(qualitySettings.bitrateKbps / 1000)} Mbps</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Clipping</p>
                <p className="text-2xs text-dim">{clippingActive ? 'Active' : 'Paused'} — clip hotkeys</p>
              </div>
              <button
                onClick={() => {
                  const active = !clippingActive;
                  setClippingActive(active);
                  localStorage.setItem('hd_clipping_active', String(active));
                  window.electronAPI?.setClippingActive?.(active);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${clippingActive ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300' : 'bg-raised border border-line text-soft'}`}
              >
                Clipping: {clippingActive ? 'Active' : 'Paused'}
              </button>
            </div>
            <div>
              <p className="text-xs font-semibold text-white mb-2">Clip FPS</p>
              <div className="flex flex-wrap gap-2">
                {[30, 60, 120, 144].map(fps => (
                  <button
                    key={fps}
                    onClick={() => {
                      if ((fps === 120 || fps === 144) && !isPro) {
                        setShowProModal(true);
                        return;
                      }
                      updateQualitySettings({ ...qualitySettings, preset: 'custom', fps });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${clipFps === fps ? 'bg-iris text-white ' : 'bg-well border border-line text-soft'}`}
                  >
                    {fps} FPS{fps >= 120 ? ' PRO' : ''}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-soft">Replay Buffer</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" checked={replayEnabled} onChange={e => setReplayEnabled(e.target.checked)} className="sr-only peer" />
                <div className="w-11 h-6 bg-raised rounded-full peer peer-checked:bg-iris after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
            {(() => {
              const estimatedBytes = Math.max(1_000_000, Math.round((qualitySettings.bitrateKbps + 160) * 125 * replayDurationSec));
              const remaining = diskSpace?.freeBytes
                ? Math.max(0, Math.floor(diskSpace.freeBytes / estimatedBytes))
                : 0;
              const clipsFraction = diskSpace?.totalBytes
                ? Math.min(100, ((diskSpace.clipsBytes || 0) / diskSpace.totalBytes) * 100)
                : 0;
              const freeFraction = diskSpace?.totalBytes
                ? Math.min(100 - clipsFraction, ((diskSpace.freeBytes || 0) / diskSpace.totalBytes) * 100)
                : 0;
              const restFraction = Math.max(0, 100 - clipsFraction - freeFraction);
  return (
                <div className="space-y-3 pt-3 border-t border-line">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-well border border-line">
                      <p className="text-2xs text-dim">Estimated clip size</p>
                      <p className="text-sm font-bold text-white">{formatBytes(estimatedBytes)}</p>
                      <p className="mt-1 text-2xs text-cyan-300">{remaining} possible clips remaining</p>
                    </div>
                    <div className="p-3 rounded-lg bg-well border border-line">
                      <p className="text-2xs text-dim">Storage location</p>
                      <button
                        onClick={() => { if (clipsLocation) void window.electronAPI.openClipsLocation(clipsLocation); }}
                        className="mt-1 max-w-full truncate text-left text-2xs text-cyan-300 hover:text-cyan-200"
                        title={clipsLocation}
                      >
                        {clipsLocation || 'Loading...'}
                      </button>
                      <button
                        onClick={async () => {
                          const result = await window.electronAPI.chooseClipsLocation();
                          if (result.changed) {
                            setClipsLocation(result.clipsLocation);
                            await Promise.all([refreshDiskSpace(), refreshLibrary()]);
                          }
                        }}
                        className="mt-2 px-2 py-1 rounded border border-line text-2xs font-bold"
                      >
                        Change folder
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-raised">
                      <div className="bg-beam" style={{ width: `${clipsFraction}%` }} />
                      <div className="bg-emerald-500/70" style={{ width: `${freeFraction}%` }} />
                      <div className="bg-lift" style={{ width: `${restFraction}%` }} />
                    </div>
                    <p className="mt-2 text-2xs text-soft">
                      {diskSpace ? `${formatBytes(diskSpace.freeBytes)} free of ${formatBytes(diskSpace.totalBytes)}` : 'Reading disk space...'}
                    </p>
                  </div>
                </div>
              );
            })()}
            <div className="flex flex-wrap gap-2">
              {([15, 30, 60, 120, 300] as const).map(sec => (
                <button
                  key={sec}
                  onClick={() => {
                    if ((sec === 120 || sec === 300) && !isPro) {
                      setShowProModal(true);
                      return;
                    }
                    setReplayDurationSec(sec);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${replayDurationSec === sec ? 'bg-iris text-white ' : 'bg-well text-soft border border-line'}`}
                >
                  {sec === 120 ? '2m PRO' : sec === 300 ? '5m PRO' : `${sec}s`}
                </button>
              ))}
            </div>
            {autoClipsEnabled && replayEnabled && (
              <div className="space-y-3 pt-3 border-t border-line">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white">Auto-Clips (Audio Spike Detection)</p>
                    <p className="text-2xs text-dim">Saves a replay when the audio spikes. 35s cooldown, review in the Library.</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoClipsEnabled}
                      onChange={e => setAutoClipsEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-raised rounded-full peer peer-checked:bg-iris after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>
                {autoClipsEnabled && (
                  <div>
                    <div className="flex items-center justify-between text-2xs">
                      <span className="text-soft">Sensitivity</span>
                      <span className="text-cyan-300 font-bold">{autoClipsSensitivity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={autoClipsSensitivity}
                      onChange={e => setAutoClipsSensitivity(Number(e.target.value))}
                      className="mt-1 w-full accent-[#5C78F0] cursor-pointer"
                      aria-label="Auto-Clip sensitivity"
                    />
                    <p className="mt-1 text-2xs text-dim">Higher catches quieter reactions; lower needs a bigger spike.</p>
                  </div>
                )}
                {autoClips.length > 0 && (
                  <p className="text-2xs text-amber-300">{autoClips.length} auto-{autoClips.length === 1 ? 'clip' : 'clips'} waiting for review in the Library.</p>
                )}
              </div>
            )}
            <div className="flex items-center justify-between pt-3 border-t border-line">
              <div>
                <p className="text-xs font-semibold text-white">Automatic Game Capture</p>
                <p className="text-2xs text-dim">Use the detected game window before screen fallback.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGameCapture}
                  onChange={e => {
                    setAutoGameCapture(e.target.checked);
                    localStorage.setItem('hd_auto_game_capture', String(e.target.checked));
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-raised rounded-full peer peer-checked:bg-iris after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
          </div>
        );
      case 'keybinds':
        return settingsCard(
          'Keybinds',
          'These keys work everywhere, also while a game is open.',
          <div className="grid grid-cols-2 gap-3">
            {([['record', 'Start / Stop Recording'], ['replay', 'Save Instant Replay']] as const).map(([action, label]) => (
              <HotkeyField
                key={action}
                label={label}
                value={hotkeys[action]}
                onChange={async accelerator => {
                  const result = await window.electronAPI.setHotkey(action, accelerator);
                  setHotkeys(result);
                  return result.ok;
                }}
              />
            ))}
          </div>
        );
      case 'audio':
        return <AudioSettingsPanel settings={audioSettings} onChange={setAudioSettings} />;
      case 'storage':
        return settingsCard(
          'Local Storage',
          'Saved clips stored on this PC.',
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-well border border-line rounded-lg">
              <p className="text-2xs text-dim">Saved Clips</p>
              <p className="text-lg font-bold text-white">{libraryData.clips.length}</p>
            </div>
            <div className="p-3 bg-well border border-line rounded-lg">
              <p className="text-2xs text-dim">Disk Size</p>
              <p className="text-lg font-bold text-white">{libraryData.storageUsedMb} MB</p>
            </div>
          </div>
        );
      case 'publishing':
        return settingsCard(
          'Cloud Defaults',
          'Default region and mode used for publishing.',
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-soft mb-1">Region</label>
              <select
                value={formData.region}
                onChange={e => {
                  setFormData({ ...formData, region: e.target.value });
                  localStorage.setItem('hd_default_region', e.target.value);
                }}
                className="w-full bg-well border border-line rounded-lg p-2 text-sm text-white"
              >
                <option value="EU">EU</option>
                <option value="NA">NA</option>
                <option value="APAC">APAC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-soft mb-1">Mode</label>
              <select
                value={formData.mode}
                onChange={e => {
                  setFormData({ ...formData, mode: e.target.value });
                  localStorage.setItem('hd_default_mode', e.target.value);
                }}
                className="w-full bg-well border border-line rounded-lg p-2 text-sm text-white"
              >
                <option value="Veterans">Veterans</option>
                <option value="Standard">Standard</option>
                <option value="Hardcore">Hardcore</option>
              </select>
            </div>
          </div>
        );
      case 'overlay':
        return settingsCard(
          'Overlay & Chimes',
          'Control capture chimes and recording overlay behavior.',
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Web Audio Capture Chimes</p>
                <p className="text-2xs text-dim">Play start, stop, and clip sounds.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={captureChimesEnabled}
                  onChange={e => {
                    setCaptureChimesEnabled(e.target.checked);
                    localStorage.setItem('hd_capture_chimes', String(e.target.checked));
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-raised rounded-full peer peer-checked:bg-iris after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Ready to clip card</p>
                <p className="text-2xs text-dim">Show your hotkeys for a few seconds when a game is detected.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={readyCardEnabled}
                  onChange={e => {
                    setReadyCardEnabled(e.target.checked);
                    localStorage.setItem('hd_ready_to_clip', String(e.target.checked));
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-raised rounded-full peer peer-checked:bg-iris after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
            <EffectSettings />
            <p className="text-xs text-soft bg-well border border-line rounded-lg p-3">
              Recording overlay indicators appear during capture and instant replay actions.
            </p>
          </div>
        );
      case 'updates':
        return settingsCard(
          'Updates & About',
          'Check for the latest HypeDrop release.',
          <div className="space-y-3">
            <p className="text-xs text-soft">Current Version: v{appVersion}</p>
            <div className="flex items-center gap-3">
              <button
                onClick={async () => {
                  try {
                    const result = await window.electronAPI?.checkForUpdates?.();
                    // Unpackaged dev builds have no update feed and resolve to null: keep a clean idle
                    // state instead of surfacing a false "Update failed".
                    if (result == null) {
                      setUpdateState('idle');
                      setUpdateError(null);
                      setUpdateStatusKnown(true);
                      setUpdateChecking(false);
                    }
                  } catch (e) {
                    console.error('Check for updates error:', e);
                  }
                }}
                className="px-4 py-2 bg-ice text-ink hover:bg-white rounded-lg text-xs font-semibold "
              >
                Check for Updates
              </button>
              <UpdatePill {...updateProps} />
              {updateState === 'idle' && updateStatusKnown && !updateChecking && !updateError && <span className="text-xs text-emerald-400">Up to date</span>}
              {updateState === 'available' && <span className="text-xs text-amber-400">Update available</span>}
              {updateState === 'downloading' && <span className="text-xs text-cyan-400">Downloading {downloadPercent}%</span>}
              {updateState === 'downloaded' && <span className="text-xs text-emerald-400">Ready to install</span>}
            </div>
            <button onClick={() => window.electronAPI?.quitApp?.()} className="px-4 py-2 bg-signal hover:bg-signal/80 text-ink rounded-lg text-xs font-semibold">
              Quit HypeDrop
            </button>
            <button onClick={() => setShowReleaseNotes(true)} className="ml-2 rounded-lg bg-raised px-4 py-2 text-xs font-semibold">
              Release notes
            </button>
            <div className="pt-3 mt-3 border-t border-red-500/20">
              <p className="mb-2 text-2xs font-bold text-red-400">Remove the app</p>
              <button
                onClick={async () => {
                  if (!confirm('Are you sure you want to uninstall HypeDrop? Your saved clips folder will not be deleted unless you choose to remove it in the uninstaller.')) return;
                  const result = await window.electronAPI?.uninstallApp?.();
                  if (!result?.success) setErrorBanner(result?.message || 'Uninstaller not found.');
                }}
                className="px-4 py-2 border border-red-500/40 bg-red-900/20 hover:bg-red-900/40 text-red-300 rounded-lg text-xs font-semibold"
              >
                Uninstall HypeDrop
              </button>
            </div>
          </div>
        );
    }
  }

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
        <div ref={scrollRef} className="scroll-fade flex-1 overflow-y-auto">
          <div ref={pageRef} className="w-full max-w-[1520px] mx-auto px-6 lg:px-8 py-6 min-h-[calc(100vh-56px)] flex flex-col">
            {activeView === 'capture' && compressedVideo && (
              <ClipPublisher
                key={compressedVideo.path}
                video={compressedVideo}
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
              audioLevels: audioSettings.levels, setLiveLevel,
              activeView, watchingStream, activeLiveStreams, liveTab, setLiveTab,
              isBroadcasting, streamMode, setStreamMode, startBroadcast, endBroadcast,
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
          <ClipTrimmer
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
