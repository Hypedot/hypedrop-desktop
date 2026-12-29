import React, { useEffect, useState, useRef } from "react";
import { 
  Video, 
  Library, 
  Settings, 
  Download, 
  Star, 
  Trash2, 
  Share2, 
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
  X
} from "lucide-react";
import { GuestStreamWelcome, PreLiveLawsModal, PreFlightChecklist } from "./components/StudioModals";
import BroadcastDock from "./components/BroadcastDock";


import CommunityFeed from "./components/CommunityFeed";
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
import { playCaptureChime, playChatChime } from "./utils/sound";
import {
  awardProgress,
  formatProTimeLeft,
  isEffectivePro,
  loadProfileProgress,
  saveProfileProgress,
  type ProfileProgress
} from "./lib/profileProgress";
import { releaseNotes } from "./data/releaseNotes";
import { getActivity, markActivity, type ActivitySnapshot } from "./lib/activity";
import QuestsShop from "./components/QuestsShop";
import AudioSettingsPanel from "./components/AudioSettingsPanel";
import RecordingQualityPanel from "./components/RecordingQualityPanel";
import WatchPartyTheater from "./components/WatchPartyTheater";
import {
  loadAudioSettings,
  loadQualitySettings,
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

declare global {
  interface Window {
    __testUpdater?: (state: 'idle' | 'available' | 'downloading' | 'downloaded', percent?: number) => void;
    electronAPI?: {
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
      writeLiveRecordingChunk: (bytes: number[]) => void;
      stopLiveRecording: () => Promise<{ tempPath: string | null; size: number }>;
      saveLiveRecording: (data: any) => Promise<any>;
      discardLiveRecording: (tempPath: string) => Promise<any>;
      cancelLiveSave: (tempPath: string) => Promise<any>;
      compressVideo: (data: any) => Promise<any>;
      saveVideo: (data: any) => Promise<any>;
      onRecordingStatus: (callback: (isRecording: boolean) => void) => void;
      checkForUpdates: () => Promise<any>;
      downloadUpdate: () => Promise<any>;
      installUpdate: () => void;
      onUpdaterStatus: (callback: (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded'; version?: string; percent?: number; message?: string }) => void) => () => void;
      onUpdateStatus: (callback: (status: any) => void) => () => void;
      sendRecordingStarted: () => void;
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
      trimClip?: (data: { inputPath: string; startSec: number; endSec: number }) => Promise<any>;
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
  | 'updates';

const settingsGroups: { category: string; items: { id: SettingsTab; label: string }[] }[] = [
  {
    category: 'ACCOUNT & PRO',
    items: [
      { id: 'profile', label: 'Profile & Plan' },
      { id: 'integrations', label: 'Discord & Web Hub' }
    ]
  },
  {
    category: 'CAPTURE ENGINE',
    items: [
      { id: 'video', label: 'Clip Studio / Quality' },
      { id: 'replay', label: 'Replay & Game Detect' },
      { id: 'keybinds', label: 'Keybinds' },
      { id: 'audio', label: 'Audio Sources' }
    ]
  },
  {
    category: 'CLIPS & STORAGE',
    items: [
      { id: 'storage', label: 'Local Storage' },
      { id: 'publishing', label: 'Cloud Defaults' }
    ]
  },
  {
    category: 'PREFERENCES',
    items: [
      { id: 'overlay', label: 'Overlay & Chimes' },
      { id: 'updates', label: 'Updates & About' }
    ]
  }
];

const settingsItems = settingsGroups.flatMap(group =>
  group.items.map(item => ({ ...item, category: group.category }))
);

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

function ClipThumbnail({ filePath }: { filePath: string }) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setThumbnail(null);
    window.electronAPI?.getClipThumbnail(filePath)
      .then(data => {
        if (!cancelled) setThumbnail(data);
      })
      .catch(() => {
        if (!cancelled) setThumbnail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
  return () => {
      cancelled = true;
    };
  }, [filePath]);

  return (
    <div
      className="w-full h-full bg-gradient-to-br from-[#181B22] to-[#0D0E12] flex items-center justify-center relative"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {thumbnail ? (
        <img src={thumbnail} alt="Clip thumbnail" className="w-full h-full object-cover" />
      ) : (
        <Film size={28} className="text-[#5E626F]" />
      )}
      {loading && <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent animate-pulse" />}
      {isHovered && (
        <video
          src={`file://${filePath}`}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}


      {!isHovered && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/10">
          <Play size={20} className="text-white/80 drop-shadow" />
        </div>
      )}
    </div>
  

  );
}


function LeftRail({ activeView, setActiveView, onPro, isBroadcasting, activeLiveStreams, unclaimedQuests }: any) {
  const topItems = [
    { id: 'capture', icon: Video, label: 'Recorder' },
    { id: 'live', icon: Radio, label: 'Live' },
    { id: 'discover', icon: Globe, label: 'Discover' },
    { id: 'library', icon: Library, label: 'Library' },
    { id: 'quests', icon: Gift, label: 'Quests & Shop' },
    { id: 'games', icon: Gamepad2, label: 'Games' },
    { id: 'challenges', icon: Trophy, label: 'Challenges' }
  ];
  const bottomItems = [
    { id: 'profile', icon: UserRound, label: 'Creator Profile' },
    { id: 'help', icon: HelpCircle, label: 'Help & Diagnostics' },
    { id: 'settings', icon: Settings, label: 'Settings' }
  ];

  return (
    <div className="w-[60px] flex-shrink-0 bg-[#060709] border-r border-[#1A1C23] flex flex-col items-center py-3 justify-between">
      <div className="flex flex-col items-center gap-2">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shadow-[0_0_18px_rgba(6,182,212,0.25)] overflow-hidden" title="HypeDrop">
          <img
            src="./icon.png"
            alt="HypeDrop"
            className="w-full h-full object-cover"
            onError={event => {
              event.currentTarget.style.display = 'none';
              event.currentTarget.nextElementSibling?.classList.remove('hidden');
            }}
          />
          <svg className="hidden w-6 h-6" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs><linearGradient id="hypedrop-fallback" x1="2" y1="4" x2="22" y2="20"><stop stopColor="#06B6D4" /><stop offset="1" stopColor="#FBBF24" /></linearGradient></defs>
            <path d="M4 4h4v6h8V4h4v16h-4v-6H8v6H4V4z" fill="url(#hypedrop-fallback)" />
            <path d="M14 2l-5 8h4l-2 7 7-10h-4l2-5z" fill="#FBBF24" />
          </svg>
        </div>
        {topItems.map(item => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${activeView === item.id ? 'bg-cyan-500 text-[#060709] shadow-[0_0_14px_rgba(6,182,212,0.35)]' : 'text-[#5E626F] hover:bg-[#1A1C23] hover:text-cyan-300'}`}
            title={item.label}
          >
            <item.icon size={19} />
            {item.id === 'live' && (isBroadcasting || activeLiveStreams > 0) && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#FF4655] animate-pulse border border-[#060709]" />
            )}
            {item.id === 'quests' && unclaimedQuests > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-400 text-[#111318] border border-[#060709] text-[9px] font-black leading-4 text-center">
                {unclaimedQuests > 99 ? '99+' : unclaimedQuests}
              </span>
            )}
          </button>
        ))}
        <button onClick={onPro} className="w-10 h-10 rounded-xl flex items-center justify-center text-amber-300 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 transition-all" title="HypeDrop Pro">
          <Zap size={19} />
        </button>
      </div>
      <div className="flex flex-col items-center gap-2">
        {bottomItems.map(item => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${activeView === item.id ? 'bg-[#1A1C23] text-cyan-300' : 'text-[#5E626F] hover:bg-[#1A1C23] hover:text-white'}`}
            title={item.label}
          >
            <item.icon size={19} />
          </button>
        ))}
      </div>
    </div>
  

  );
}

function TopBar({ isRecording, recordingElapsed = 0, replayEnabled, replayDurationSec, session, isModerator, isPro, onUpgrade, onSignIn, onSignOut, updateState, downloadPercent, onDownloadUpdate, onInstallUpdate, detectedGame, clipKey = 'F8', replayKey = 'F9', profileProgress }: any) {
  return (
    <div className="h-[44px] flex-shrink-0 bg-[#060709] border-b border-[#1A1C23] flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        {detectedGame?.detected && (
          <div className="flex items-center gap-2 px-2.5 py-1 bg-gradient-to-r from-emerald-900/40 to-cyan-900/40 border border-emerald-500/40 rounded-full shadow-[0_0_12px_rgba(16,185,129,0.3)] animate-pulse">
            <span className="text-[12px]">🎮</span>
            <span className="text-[11px] font-bold text-emerald-300 tracking-wider">Playing {detectedGame.game}</span>
          </div>
        )}
        {!detectedGame?.detected && (
          <div className="flex items-center gap-2 px-2.5 py-1 bg-[#12141C] border border-[#2D3039] rounded-full">
            <span className="text-[12px]">🎮</span>
            <span className="text-[11px] font-bold text-[#A1A4B0]">Waiting For Game</span>
          </div>
        )}

        {isRecording ? (
          <div className="h-7 flex items-center gap-2 px-3 rounded-full bg-red-950/35 border border-red-500/25 tabular-nums overflow-hidden">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-[11px] font-bold text-red-300 tabular-nums">
              {String(Math.floor(recordingElapsed / 60)).padStart(2, '0')}:{String(recordingElapsed % 60).padStart(2, '0')}
            </span>
            <kbd className="px-1.5 py-px rounded bg-black/30 border border-red-500/20 text-[9px] text-white">{clipKey}</kbd>
          </div>
        ) : replayEnabled ? (
          <div className="flex items-center gap-2 px-2 py-1 bg-cyan-900/20 rounded-md">
            <Zap size={12} className="text-cyan-400 fill-cyan-400" />
            <span className="text-[11px] font-bold text-cyan-400 tracking-wider">REPLAY ACTIVE</span>
          </div>
        ) : !detectedGame?.detected && (
          <div className="flex items-center gap-2 px-2 py-1 bg-emerald-900/20 rounded-md">
            <div className="w-2 h-2 bg-emerald-500 rounded-full" />
            <span className="text-[11px] font-bold text-emerald-400 tracking-wider">READY</span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-4">
        {/* Top-Bar Update Pill */}
        {updateState === 'available' && (
          <button
            onClick={onDownloadUpdate}
            className="flex items-center gap-2 px-3 py-1 bg-amber-500/20 border border-amber-500/50 hover:bg-amber-500/30 rounded-full text-amber-300 text-[11px] font-bold tracking-wide shadow-[0_0_12px_rgba(245,158,11,0.3)] animate-pulse transition-all cursor-pointer"
            title="Click to download update"
          >
            <ArrowDownToLine size={13} className="text-amber-400" />
            <span>UPDATE REQUIRED - INSTALL</span>
          </button>
        )}

        {showLiveModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
            <div className="w-full max-w-lg rounded-2xl border border-[#2D3039] bg-[#080a0f] p-6 text-center">
              <h2 className="text-xl font-bold text-white mb-4">Local Law Compliance</h2>
              <p className="text-sm text-[#A1A4B0] mb-6">
                Please ensure your LIVE stream complies with applicable local laws, copyright rules, and online privacy regulations. Streaming illegal content, private personal data, or restricted/sensitive locations is strictly prohibited and may result in account suspension or legal liability.
              </p>
              <button
                onClick={() => {
                  setShowLiveModal(false);
                  setHasDismissedModal(true);
                  setIsBroadcasting(true);
                }}
                className="w-full py-3 bg-cyan-600 rounded-lg text-sm font-bold hover:bg-cyan-500"
              >
                Got it
              </button>
            </div>
          </div>
        )}

        {updateState === 'downloading' && (
          <div className="relative flex items-center gap-2 px-3 py-1 bg-blue-900/30 border border-blue-500/40 rounded-full text-blue-300 text-[11px] font-bold tracking-wide overflow-hidden select-none">
            <div
              className="absolute inset-0 bg-blue-500/20 transition-all duration-300 pointer-events-none"
              style={{ width: `${downloadPercent}%` }}
            />
            <RefreshCw size={13} className="text-blue-400 animate-spin relative z-10" />
            <span className="relative z-10">INSTALLING {downloadPercent}%</span>
          </div>
        )}

        {updateState === 'downloaded' && (
          <button
            onClick={onInstallUpdate}
            className="flex items-center gap-2 px-3 py-1 bg-emerald-500/20 border border-emerald-500/50 hover:bg-emerald-500/30 rounded-full text-emerald-300 text-[11px] font-bold tracking-wide shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all cursor-pointer"
            title="Click to restart and install update"
          >
            <RefreshCw size={13} className="text-emerald-400" />
            <span>RESTART APP</span>
          </button>
        )}
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-[#5E626F] text-[12px] font-medium">
          <span className="px-1.5 py-0.5 bg-[#1A1C23] rounded border border-[#2D3039] text-[#E1E1E1]">{clipKey}</span>
          <span>Clip {replayDurationSec}s</span>
        </div>
        <div className="flex items-center gap-2 text-[#5E626F] text-[12px] font-medium">
          <span className="px-1.5 py-0.5 bg-[#1A1C23] rounded border border-[#2D3039] text-[#E1E1E1]">{replayKey}</span>
          <span>Long Recording</span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <a href="https://hyped-rob-run-tracker.pages.dev/clips/" target="_blank" rel="noreferrer" className="text-[#5E626F] hover:text-[#E1E1E1] transition-colors flex items-center gap-1 text-[12px]">
          <span>/clips/</span><ExternalLink size={14} />
        </a>
        {!session ? (
          <button onClick={onSignIn} className="flex items-center gap-1.5 px-3 py-1 bg-[#FF4655] hover:bg-[#FF4655]/80 text-white rounded-lg text-xs font-semibold transition-colors">
            <LogIn size={13} /><span>Sign In</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-[#1A1C23] border border-[#2D3039] px-2.5 py-1 rounded-lg">
            <div className="w-2 h-2 bg-emerald-500 rounded-full" />
            <span className="text-xs font-medium truncate max-w-[120px]" style={nameAuraStyle(profileProgress)}>{session.user.user_metadata?.username || session.user.email || 'User'}</span>
            <div className="flex items-center gap-1.5" title={`${profileProgress?.xp || 0} XP · ${profileProgress?.hypePoints || 0} HypePoints`}>
              <span className="px-1.5 py-0.5 rounded bg-cyan-600/20 border border-cyan-500/30 text-[9px] font-black text-cyan-300">LVL {profileProgress?.level || 1}</span>
              <div className="w-12 h-1.5 rounded-full bg-[#060709] overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400" style={{ width: `${(((profileProgress?.xp || 0) % 250) / 250) * 100}%` }} />
              </div>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30">⚡ {profileProgress?.hypePoints || 0} HP</span>
            </div>
            {isPro ? (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-wider text-black bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 shadow-[0_0_10px_rgba(251,191,36,0.35)]">PRO</span>
            ) : (
              <button onClick={onUpgrade} className="px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/40 hover:bg-amber-500/20 transition-colors">
                Upgrade PRO
              </button>
            )}
            {isModerator && (
              <span className="px-1.5 py-0.2 bg-amber-500/20 border border-amber-500/40 text-amber-400 text-[10px] font-bold rounded">MOD</span>
            )}
            <button onClick={onSignOut} className="text-[#5E626F] hover:text-[#FF4655] transition-colors ml-1" title="Sign Out">
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  

  );
}


function LibrarySidebar({ libraryFilter, setLibraryFilter, handleImport, libraryData }: any) {
  return (
    <div className="w-[220px] flex-shrink-0 bg-[#060709] border-r border-[#1A1C23] flex flex-col py-4">
      <div className="px-4 mb-6">
        <h2 className="text-[11px] font-bold text-[#5E626F] tracking-widest uppercase mb-4">Library</h2>
        <div className="flex flex-col gap-1">
          {[
            { id: 'all', icon: LayoutGrid, label: 'All Clips' },
            { id: 'published', icon: Share2, label: 'Published' },
            { id: 'favorites', icon: Star, label: 'Favorites' }
          ].map(f => (
            <button key={f.id} onClick={() => setLibraryFilter(f.id)} className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${libraryFilter === f.id ? 'bg-[#1A1C23] text-white' : 'text-[#A1A4B0] hover:bg-[#1A1C23]/50'}`}>
              <f.icon size={18} /><span className="text-[13px] font-medium">{f.label}</span>
              <span className="ml-auto text-[10px] text-[#5E626F]">
                {f.id === 'all' ? libraryData.clips.length : f.id === 'published' ? libraryData.clips.filter((c: any) => c.publishedUrl).length : libraryData.clips.filter((c: any) => c.favorite).length}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="px-4 mt-4">
        <button onClick={handleImport} className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#1A1C23] hover:bg-[#252832] border border-[#2D3039] rounded-lg transition-colors text-[13px] font-semibold">
          <Download size={16} /><span>Import from PC</span>
        </button>
      </div>
      <div className="mt-auto px-4 pb-4">
        <div className="p-3 bg-[#0D0E12] rounded-xl border border-[#1A1C23]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[#5E626F]"><HardDrive size={14} /><span className="text-[11px] font-bold uppercase tracking-wider">PC Storage</span></div>
            <span className="text-[11px] text-[#A1A4B0] font-medium">{libraryData.storageUsedMb >= 1024 ? `${(libraryData.storageUsedMb / 1024).toFixed(1)} GB` : `${libraryData.storageUsedMb} MB`}</span>
          </div>
          <div className="h-1.5 bg-[#1A1C23] rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500" style={{ width: `${Math.min(100, (libraryData.storageUsedMb / 5000) * 100)}%` }} />
          </div>
        </div>
      </div>
    </div>
  );

}

export default function App() {
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [hasDismissedModal, setHasDismissedModal] = useState(false);

  const [activeView, setActiveView] = useState<'capture' | 'live' | 'discover' | 'library' | 'quests' | 'games' | 'challenges' | 'profile' | 'help' | 'settings' | 'creator'>('discover');
  const [session, setSession] = useState<any>(null);
  const [isModerator, setIsModerator] = useState(false);
  const [sources, setSources] = useState<any[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  const [selectedSource, setSelectedSource] = useState<any>(null);
  const [compressedVideo, setCompressedVideo] = useState<any>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloading' | 'downloaded'>('idle');
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [updateVersion, setUpdateVersion] = useState<string | null>(null);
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
      nameAuraEnabled: false, nameAuraColor: '#06B6D4'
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
  const [captureQuality, setCaptureQuality] = useState<'1080p' | '1440p' | '4k'>('1080p');
  const [clipFps, setClipFps] = useState<number>(() => Number(localStorage.getItem('hd_clip_fps') || 60));
  const [clippingActive, setClippingActive] = useState(() => localStorage.getItem('hd_clipping_active') !== 'false');
  const [watermarkEnabled, setWatermarkEnabled] = useState(() => localStorage.getItem('hd_clip_watermark') !== 'false');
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
  const [librarySearch, setLibrarySearch] = useState('');
  const [librarySort, setLibrarySort] = useState<'newest' | 'oldest'>('newest');
  const [featuredGame, setFeaturedGame] = useState('ANY GAME');
  const [challengeFilter, setChallengeFilter] = useState<'All' | 'Active' | 'Completed'>('All');
  const [challengeSearch, setChallengeSearch] = useState('');
  const [profileTab, setProfileTab] = useState<'Overview' | 'Published Clips' | 'Stats & Badges'>('Overview');
  const [profileAccent, setProfileAccent] = useState(() => localStorage.getItem('hd_profile_accent') || '#06B6D4');
  const [clipHotkey, setClipHotkey] = useState(() => localStorage.getItem('hd_hotkey_clip') || 'F8');
  const [lawsModalOpen, setLawsModalOpen] = useState(false);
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
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'drafts' | 'published' | 'favorites'>('all');
  const [isLibraryCollapsed, setIsLibraryCollapsed] = useState(false);


  const startTimeRef = useRef<number>(0);
  const selectedSourceRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const captureAudioMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);

  const replayRecorderRef = useRef<MediaRecorder | null>(null);
  const replayStreamRef = useRef<MediaStream | null>(null);
  const replayAudioMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);
  const headerChunkRef = useRef<Blob | null>(null);
  const rollingChunksRef = useRef<Blob[]>([]);
  const replayEnabledRef = useRef(false);
  const replayDurationSecRef = useRef<number>(30);
  const isRecordingRef = useRef(false);
  const isStartingRecordingRef = useRef(false);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveMixerRef = useRef<ReturnType<typeof createLiveMixer> | null>(null);
  const streamMutedRef = useRef(false);
  const liveRecorderRef = useRef<MediaRecorder | null>(null);
  const liveRecordingStartedAtRef = useRef<number | null>(null);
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
        const lastSeen = localStorage.getItem('hypedrop_last_seen_version');
        if (lastSeen !== version) {
          setShowWhatsNew(true);
          localStorage.setItem('hypedrop_last_seen_version', version);
        }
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
      setSession(prev => {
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
      console.log('[AuthCallback]', callbackUrl);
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
    const cleanupApi = (window as any).api?.onAuthCallback ? (window as any).api.onAuthCallback(handleAuthCallback) : undefined;
    const cleanupElectronAPI2 = (window as any).electronAPI?.onAuthCallback ? (window as any).electronAPI.onAuthCallback(handleAuthCallback) : undefined;
    const cleanupApi2 = (window as any).api?.onAuthCallback ? (window as any).api.onAuthCallback(handleAuthCallback) : undefined;

    window.electronAPI.getSources().then(sources => {
      setSources(sources);
      if (sources.length > 0) {
        setSelectedSource(sources[0]);
        selectedSourceRef.current = sources[0];
        window.electronAPI.setCaptureSource(sources[0].id);
      }
    });

    window.electronAPI.onRecordingStatus((status: boolean) => {
      if (localStorage.getItem('hd_clipping_active') === 'false') return;
      if (isBroadcastingRef.current) {
        void saveLiveClipSnapshot();
      } else if (status) {
        startRecording();
      } else {
        stopRecording();
      }
    });

    const handleUpdaterStatus = (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded'; version?: string; percent?: number }) => {
      if (status.state) setUpdateState(status.state);
      if (typeof status.percent === 'number') setDownloadPercent(status.percent);
      if (status.version) setUpdateVersion(status.version);
    };

    const cleanupUpdate = window.electronAPI?.onUpdaterStatus 
      ? window.electronAPI.onUpdaterStatus(handleUpdaterStatus)
      : (window.electronAPI?.onUpdateStatus ? window.electronAPI.onUpdateStatus((s: any) => {
          if (s.state === 'ready') setUpdateState('downloaded');
          else if (s.state) setUpdateState(s.state);
          if (s.percent) setDownloadPercent(s.percent);
          if (s.version) setUpdateVersion(s.version);
        }) : () => {});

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
      saveReplayBuffer();
    });

  return () => {
      cleanupUpdate();
      cleanupReplayHotkey();
      cleanupElectronAPI?.();
      cleanupApi?.();
      cleanupElectronAPI2?.();
      cleanupApi2?.();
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
      if (isBroadcasting) void endBroadcast();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
  return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    // Poll game detection every 15000ms
    const gameInterval = setInterval(async () => {
      try {
        const res = await window.electronAPI?.detectGame?.();
        if (res) setDetectedGame(res);
      } catch (e) {}
    }, 15000);
    Promise.resolve(window.electronAPI?.detectGame?.())
      .then(res => { if (res) setDetectedGame(res); })
      .catch(() => {});
  return () => clearInterval(gameInterval);
  }, []);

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
  }, [replayEnabled, replayDurationSec, isRecording, captureQuality]);

  useEffect(() => {
    selectedSourceRef.current = selectedSource;
  }, [selectedSource]);

  async function checkModerator(userId: string) {
    try {
      const { data, error } = await supabase
        .from('moderators')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (!error && data) {
        setIsModerator(true);
      } else {
        setIsModerator(false);
      }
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
      let rows = data || [];
      if (rows.length) {
        const profileResult = await (supabase as any).from('profiles')
          .select('id,name_aura_enabled,name_aura_color,name_color,active_badge')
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
      const capture = await navigator.mediaDevices.getUserMedia({
        audio: captureAudioConstraint(source) as any,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: source.id,
            minWidth: spec.width,
            maxWidth: spec.width,
            minHeight: spec.height,
            maxHeight: spec.height,
            minFrameRate: 60,
            maxFrameRate: 60
          }
        } as any
      });
      const newVideoTrack = capture.getVideoTracks()[0];
      if (!newVideoTrack) {
        capture.getTracks().forEach(track => track.stop());
        throw new Error('The selected window did not provide a video track.');
      }
      for (const peer of livePeersRef.current.values()) {
        for (const sender of peer.getSenders()) {
          if (sender.track?.kind === 'video') await sender.replaceTrack(newVideoTrack);
        }
      }
      const oldVideoTracks = liveStreamRef.current?.getVideoTracks() ?? [];
      if (liveStreamRef.current) {
        liveStreamRef.current.removeTrack(oldVideoTracks[0]);
        liveStreamRef.current.addTrack(newVideoTrack);
      }
      oldVideoTracks.forEach(track => track.stop());
      capture.getAudioTracks().forEach(track => track.stop());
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

  async function saveLiveClipSnapshot() {
    if (!clippingActive) {
      setErrorBanner('Clipping is paused. Enable it in Clip Settings.');
      return;
    }
    const stream = liveStreamRef.current;
    if (!stream || !stream.getVideoTracks().length) return;
    try {
      const candidates = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: qualitySettings.bitrateKbps * 1000 })
        : new MediaRecorder(stream, { videoBitsPerSecond: qualitySettings.bitrateKbps * 1000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      await new Promise<void>(resolve => {
        recorder.onstop = () => resolve();
        recorder.start(1000);
        window.setTimeout(() => recorder.stop(), 3000);
      });
      if (!chunks.length) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      const result = await window.electronAPI.saveVideo({
        buffer: bytes,
        fileName: `live_clip_${Date.now()}.webm`,
        duration: 3
      });
      const compressed = await window.electronAPI.compressVideo({
        inputPath: result.filePath,
        outputPath: result.filePath.replace('.webm', '.mp4'),
        duration: 3,
        quality: qualitySettings
      });
      await window.electronAPI.saveClip({
        filePath: compressed.path,
        title: `Live Clip ${new Date().toLocaleTimeString()}`,
        durationSec: 3,
        source: 'live'
      });
      trackQuestProgress('clip_saved');
      await refreshLibrary();
      setSuccessBanner('Clip saved! Edit & publish after stream');
      setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err) {
      console.error('[Live Clip] Background save failed:', err);
      setErrorBanner('Live clip save failed. Your stream is still running.');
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
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: qualitySettings.bitrateKbps * 1000 })
        : new MediaRecorder(stream, { videoBitsPerSecond: qualitySettings.bitrateKbps * 1000 });
      recorder.ondataavailable = event => {
        if (!event.data?.size) return;
        void event.data.arrayBuffer().then(buffer => {
          window.electronAPI?.writeLiveRecordingChunk(Array.from(new Uint8Array(buffer)));
        });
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
    if (!recorder || recorder.state === 'inactive') return null;
    await new Promise<void>(resolve => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    await new Promise(resolve => window.setTimeout(resolve, 100));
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
    if (!session?.user?.id) return;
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
    if (!session?.user?.id) return;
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
    const progress = await awardProgress(session?.user?.id, xpDelta);
    setProfileProgress(progress);
  }

  async function startBroadcast() {
    if (!session || isGuest) {
      setErrorBanner('Please sign in to go live.');
      setShowProModal(false);
      openSignIn();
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
        stream = await navigator.mediaDevices.getUserMedia({
          audio: captureAudioConstraint(source) as any,
          video: {
            mandatory: {
              chromeMediaSource: 'desktop',
              chromeMediaSourceId: source.id,
              minWidth: dimensions.width,
              maxWidth: dimensions.width,
              minHeight: dimensions.height,
              maxHeight: dimensions.height,
              minFrameRate: qualitySettings.fps,
              maxFrameRate: qualitySettings.fps
            }
          } as any
        });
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
        if (!payload || payload.videoUrl !== stream.watch_url) return;
        window.dispatchEvent(new CustomEvent('hypedrop-watch-playback', { detail: payload }));
      })
      .on('broadcast', { event: 'watch-queue' }, ({ payload }: any) => {
        if (!Array.isArray(payload?.queue)) return;
        setWatchingStream(current => current ? { ...current, watch_queue: payload.queue, watch_url: payload.queue[0] || current.watch_url } : current);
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
      <div className={`${sizeClass} bg-[#1A1C23] border border-[#2D3039] rounded-2xl flex flex-col`}>
        <div className="p-4 border-b border-[#2D3039] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Live Chat</h3>
            <p className="text-[10px] text-[#5E626F]">Realtime room broadcast</p>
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
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap ${chatSoundMuted ? 'border-amber-500/50 bg-amber-500/10 text-amber-300' : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'}`}
            >
              {chatSoundMuted ? 'Unmute Chat Sound' : 'Mute Chat Sound'}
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
                {message.username}
              </span>
              {message.active_badge && (
                <span className="ml-1 text-[10px]" title={String(message.active_badge)}>{message.active_badge}</span>
              )}
              {Number(message.level || 1) > 1 && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-amber-500/15 text-[9px] font-bold text-amber-300">LVL {message.level}</span>
              )}
              {Number(message.level || 1) >= 10 && (
                <span className="ml-1 text-[10px]" title="Crown flair">👑</span>
              )}
              {fromStreamer(message) && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-[#FF4655]/15 text-[9px] font-bold text-[#FF4655]">(Streamer)</span>
              )}
              <p className="text-[#A1A4B0] mt-0.5">{message.text}</p>
            </div>
          )).reverse()}
        </div>
        <div className="p-3 border-t border-[#2D3039] flex gap-2">
          {session?.user ? (
            <>
              <input
                value={liveChatInput}
                onChange={e => setLiveChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') send(); }}
                maxLength={240}
                placeholder="Say something..."
                className="flex-1 min-w-0 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs"
              />
              <button onClick={send} className="px-3 rounded-lg bg-cyan-600"><Share2 size={14} /></button>
            </>
          ) : (
            <button onClick={openSignIn} className="w-full py-2 rounded-lg bg-[#FF4655] hover:bg-[#FF4655]/80 text-xs font-bold">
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

  function captureAudioConstraint(source: any) {
    if (!systemAudioEnabled) return false;
    const mandatory: any = { chromeMediaSource: 'desktop' };
    mandatory.chromeMediaSourceId = source.id;
    return { mandatory };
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
    const source = await resolveCaptureSource();
    if (!source) return;

    try {
      const dimensions = { width: qualitySettings.width, height: qualitySettings.height };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: captureAudioConstraint(source) as any,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: source.id,
            minWidth: dimensions.width,
            maxWidth: dimensions.width,
            minHeight: dimensions.height,
            maxHeight: dimensions.height,
            minFrameRate: qualitySettings.fps,
            maxFrameRate: qualitySettings.fps
          }
        } as any
      }).catch(async () => {
        return await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            mandatory: {
              chromeMediaSource: "desktop",
              chromeMediaSourceId: source.id,
              minWidth: dimensions.width,
              maxWidth: dimensions.width,
              minHeight: dimensions.height,
              maxHeight: dimensions.height,
              minFrameRate: qualitySettings.fps,
              maxFrameRate: qualitySettings.fps
            }
          } as any
        });
      });

      if (stream.getVideoTracks().length === 0) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      replayStreamRef.current = stream;
      const mic = await requestMicrophone(audioSettings);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      replayAudioMixerRef.current = mixer;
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
      const recorder = mimeType ? new MediaRecorder(recordingStream, { mimeType, videoBitsPerSecond }) : new MediaRecorder(recordingStream, { videoBitsPerSecond });
      replayRecorderRef.current = recorder;

      recorder.ondataavailable = async (e) => {
        if (!e.data || e.data.size === 0) return;
        const bytes = new Uint8Array(await e.data.slice(0, 4).arrayBuffer());
        const hasHeader = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
        if (!headerChunkRef.current) {
          if (!hasHeader) {
            setErrorBanner('Replay buffer header not ready yet — keep recording for a moment.');
            return;
          }
          headerChunkRef.current = e.data;
        } else {
          rollingChunksRef.current.push(e.data);
          const maxChunks = replayDurationSecRef.current;
          while (rollingChunksRef.current.length > maxChunks) rollingChunksRef.current.shift();
        }
        const buffered = Math.min(rollingChunksRef.current.length, replayDurationSecRef.current);
        setReplayBufferedSec(buffered);
      };

      recorder.start(1000);
    } catch (err: any) {
      console.error("Failed to start replay buffer:", err);
    }
  }

  function stopReplayBuffer() {
    if (replayRecorderRef.current && replayRecorderRef.current.state !== "inactive") {
      try {
        replayRecorderRef.current.stop();
      } catch {}
    }
    replayRecorderRef.current = null;
    if (replayStreamRef.current) {
      replayStreamRef.current.getTracks().forEach(t => t.stop());
      replayStreamRef.current = null;
    }
    replayAudioMixerRef.current?.close();
    replayAudioMixerRef.current = null;
    setReplayBufferedSec(0);
  }

  async function saveReplayBuffer() {
    if (!clippingActive) return;
    if (!replayEnabledRef.current) return;
    if (isRecordingRef.current) return;
    if (!headerChunkRef.current || rollingChunksRef.current.length === 0) {
      setErrorBanner("Replay buffer not ready yet (buffering...)");
      return;
    }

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

      const duration = rollingChunksRef.current.length;
      setStatusMessage("SAVING REPLAY...");
      const array = Array.from(new Uint8Array(await blob.arrayBuffer()));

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
        quality: qualitySettings
      });

      const libraryEntry = await window.electronAPI.saveClip({
        filePath: compressed.path,
        title: `Replay ${new Date().toLocaleTimeString()}`,
        durationSec: Math.round(duration),
        source: 'replay'
      });
      trackQuestProgress('clip_saved');
      
      setCompressedVideo({ ...compressed, libraryId: libraryEntry.id });
      setStatusMessage("READY TO PREVIEW & PUBLISH");
      refreshLibrary();
      setActiveView('capture');
      void awardXp(25);
    } catch (err: any) {
      setErrorBanner("Error saving replay: " + truncateError(err));
      setStatusMessage("");
    }
  }

  useEffect(() => {
    selectedSourceRef.current = selectedSource;
  }, [selectedSource]);


  async function startRecording() {
    if (isStartingRecordingRef.current) return;
    isStartingRecordingRef.current = true;
    try {
      playConfiguredChime('start');
      setErrorBanner(null);
      setStatusMessage("RECORDING...");
      startTimeRef.current = Date.now();
      const source = await resolveCaptureSource();
      if (!source) {
        setErrorBanner("No source selected");
        window.electronAPI.sendRecordingStopped();
        return;
      }
      window.electronAPI.sendRecordingStarted();
      markCurrentActivity();
      const dimensions = { width: qualitySettings.width, height: qualitySettings.height };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: captureAudioConstraint(source) as any,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: source.id,
            minWidth: dimensions.width,
            maxWidth: dimensions.width,
            minHeight: dimensions.height,
            maxHeight: dimensions.height,
            minFrameRate: qualitySettings.fps,
            maxFrameRate: qualitySettings.fps
          }
        } as any
      }).catch(async () => {
        return await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            mandatory: {
              chromeMediaSource: "desktop",
              chromeMediaSourceId: source.id,
              minWidth: dimensions.width,
              maxWidth: dimensions.width,
              minHeight: dimensions.height,
              maxHeight: dimensions.height,
              minFrameRate: qualitySettings.fps,
              maxFrameRate: qualitySettings.fps
            }
          } as any
        });
      });
      
      if (stream.getVideoTracks().length === 0) {
        setErrorBanner("No video track found");
        stream.getTracks().forEach(t => t.stop());
        window.electronAPI.sendRecordingStopped();
        return;
      }
      
      streamRef.current = stream;
      const mic = await requestMicrophone(audioSettings);
      const mixer = createLiveMixer(stream, mic, audioSettings);
      captureAudioMixerRef.current = mixer;
      chunksRef.current = [];
      const recordingStream = mixer.recordingStream;
      const hasAudio = recordingStream.getAudioTracks().length > 0;
      const candidates = hasAudio
        ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm']
        : ['video/webm;codecs=vp8', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'];
      const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const videoBitsPerSecond = qualitySettings.bitrateKbps * 1000;
      const recorder = mimeType ? new MediaRecorder(recordingStream, { mimeType, videoBitsPerSecond }) : new MediaRecorder(recordingStream, { videoBitsPerSecond });
      mediaRecorderRef.current = recorder;
      
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        captureAudioMixerRef.current?.close();
        captureAudioMixerRef.current = null;
        streamRef.current = null;
        
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: "video/webm" });
          if (blob.size > 1000) {
            try {
              setStatusMessage("SAVING RAW CAPTURE...");
              const array = Array.from(new Uint8Array(await blob.arrayBuffer()));
              const duration = (Date.now() - startTimeRef.current) / 1000;
              
              const result = await window.electronAPI.saveVideo({ 
                buffer: array, 
                fileName: "raw_" + Date.now() + ".webm",
                duration 
              });
              
              playConfiguredChime('clip');
              
              setStatusMessage("COMPRESSING...");
              const compressed = await window.electronAPI.compressVideo({ 
                inputPath: result.filePath, 
                outputPath: result.filePath.replace(".webm", ".mp4"),
                duration: result.duration,
                quality: qualitySettings
              });

              const libraryEntry = await window.electronAPI.saveClip({
                filePath: compressed.path,
                title: `Capture ${new Date().toLocaleTimeString()}`,
                durationSec: Math.round(duration),
                source: 'capture'
              });
              trackQuestProgress('clip_saved');

              setCompressedVideo({ ...compressed, libraryId: libraryEntry.id });
              setStatusMessage("READY TO PREVIEW & PUBLISH");
              refreshLibrary();
              setActiveView('capture');
            } catch (err: any) {
              setErrorBanner("Error: " + truncateError(err));
              setStatusMessage("");
            }
          } else {
            setErrorBanner("Recording failed: Validation checks failed.");
            setStatusMessage("");
          }
        }
      };
      
      recorder.start(500);
      isRecordingRef.current = true;
      setIsRecording(true);
    } catch (err: any) {
      window.electronAPI.sendRecordingStopped();
      setErrorBanner("Failed to start recording: " + truncateError(err));
      isRecordingRef.current = false;
      setIsRecording(false);
    } finally {
      isStartingRecordingRef.current = false;
    }
  }

  function selectCaptureQuality(quality: '1080p' | '1440p' | '4k') {
    if (quality !== '1080p' && !isPro) {
      setShowProModal(true);
      return;
    }
    setCaptureQuality(quality);
  }

  function toggleRecording() {
    if (!clippingActive) {
      setErrorBanner('Clipping is paused. Enable it in Clip Settings.');
      return;
    }
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }

  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      playConfiguredChime('stop');
      window.electronAPI.sendRecordingStopped();
      try {
        mediaRecorderRef.current.requestData();
      } catch {}
      mediaRecorderRef.current.stop();
      isRecordingRef.current = false;
      setIsRecording(false);
    }
  }

  async function handlePublish() {
    localStorage.setItem("discordHandle", formData.discordHandle);
    localStorage.setItem("webhookUrl", formData.webhookUrl);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      await window.electronAPI.publishClip({ 
        filePath: compressedVideo.path, 
        fileName: "clip.mp4", 
        clipId: compressedVideo.libraryId,
        userId: session?.user?.id,
        ...formData 
      });
      await awardXp(100);
      setSuccessBanner("Published to HypeDrop & Discord!");
      refreshLibrary();
    } catch (err: any) {
      setErrorBanner("Publishing failed: " + err.message);
    }
  }

  async function handleImport() {
    const entry = await window.electronAPI.importClip();
    if (entry) {
      refreshLibrary();
      setCompressedVideo({ path: entry.filePath, size: 0, libraryId: entry.id });
      setFormData({ ...formData, title: entry.title });
      setActiveView('capture');
    }
  }

  async function toggleFavorite(id: string) {
    await window.electronAPI.toggleFavorite(id);
    refreshLibrary();
  }

  async function deleteClip(id: string) {
    if (confirm("Are you sure you want to delete this clip?")) {
      await window.electronAPI.deleteClip(id);
      if (compressedVideo?.libraryId === id) setCompressedVideo(null);
      refreshLibrary();
    }
  }

  const filteredClips = libraryData.clips.filter(clip => {
    if (libraryFilter === 'favorites') return clip.favorite;
    if (libraryFilter === 'published') return !!clip.publishedUrl;
    if (libraryFilter === 'drafts') return !clip.publishedUrl;
    return true;
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const liveUsername = session?.user?.user_metadata?.username || '';
  const proPassTimeLeft = profileProgress.isPro ? null : formatProTimeLeft(profileProgress.proExpiresAt);

  const libraryVisibleClips = libraryData.clips
    .filter(clip => {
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

  const normalizedSettingsSearch = settingsSearch.trim().toLowerCase();
  const filteredSettingsGroups = settingsGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        !normalizedSettingsSearch ||
        `${group.category} ${item.label}`.toLowerCase().includes(normalizedSettingsSearch)
      )
    }))
    .filter(group => group.items.length > 0);
  const visibleSettingsTabs: SettingsTab[] = normalizedSettingsSearch
    ? settingsItems
        .filter(item => `${item.category} ${item.label}`.toLowerCase().includes(normalizedSettingsSearch))
        .map(item => item.id)
    : [settingsTab];

  function handleSettingsSearch(value: string) {
    setSettingsSearch(value);
    const query = value.trim().toLowerCase();
    if (!query) return;
    const match = settingsItems.find(item =>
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
      <div className="p-5 bg-[#1A1C23] rounded-xl border border-[#2D3039] shadow-[0_10px_30px_rgba(0,0,0,0.12)]">
        <h3 className="font-semibold text-sm text-white">{title}</h3>
        <p className="text-xs text-[#5E626F] mt-1 mb-4">{description}</p>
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
                {liveUsername || session?.user?.email || (isGuest ? 'Guest' : 'Not signed in')}
              </p>
              <p className="text-xs text-[#5E626F]">{session?.user?.email || 'Sign in to sync your account'}</p>
            </div>
            {isPro ? (
              <span className="px-2 py-1 rounded bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-black text-[10px] font-extrabold">
                {proPassTimeLeft ? `PRO PASS · ${proPassTimeLeft}` : 'PRO'}
              </span>
            ) : (
              <button onClick={() => setShowProModal(true)} className="px-3 py-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-bold hover:bg-amber-500/20">
                Upgrade PRO
              </button>
            )}
            {isModerator && <span className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/20 text-amber-400 text-[10px] font-bold">MOD</span>}
            <button
              onClick={session ? handleSignOut : openSignIn}
              className="px-3 py-1.5 rounded-lg bg-[#252832] hover:bg-[#2D3039] text-xs font-semibold text-white"
            >
              {session ? 'Sign Out' : 'Sign In'}
            </button>
            {session?.user && <UsernameEditor userId={session.user.id} username={liveUsername} />}
            <div className="w-full pt-3 border-t border-[#2D3039] grid grid-cols-2 gap-3">
              <div className="text-xs text-[#A1A4B0]">
                <span className="font-black text-cyan-300">LVL {profileProgress.level}</span>
                <p className="mt-1">{profileProgress.xp % 250} / 250 XP · {profileProgress.hypePoints} HypePoints</p>
                <div className="mt-2 h-1.5 rounded-full bg-[#0D0E12] overflow-hidden">
                  <div className="h-full bg-cyan-500" style={{ width: `${((profileProgress.xp % 250) / 250) * 100}%` }} />
                </div>
              </div>
              {profileProgress.level >= 3 && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Name aura color"
                    value={profileProgress.nameAuraColor}
                    onChange={e => void updateNameAura({ nameAuraColor: e.target.value })}
                    className="h-8 w-10 rounded-lg bg-[#0D0E12]"
                  />
                  <span className="px-2 py-1 rounded-lg bg-[#0D0E12] text-xs font-bold" style={nameAuraStyle(profileProgress)}>
                    @{liveUsername || 'creator'}
                  </span>
                </div>
              )}
              {profileProgress.level >= 5 && (
                <button
                  onClick={() => {
                    void updateNameAura({ nameAuraEnabled: !profileProgress.nameAuraEnabled });
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-bold ${profileProgress.nameAuraEnabled ? 'bg-cyan-600' : 'bg-[#252832]'}`}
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
                    void (supabase as any).from('profiles').upsert({ id: session?.user?.id, xp: next.xp, level: next.level, hype_points: next.hypePoints, name_color: next.nameColor, name_glow: next.nameGlow, name_font: next.nameFont }, { onConflict: 'id' });
                  }}
                  className="h-8 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-2 text-xs"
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
      case 'integrations':
        return settingsCard(
          'Discord & Web Hub',
          'Configure Discord defaults and open the HypeDrop web hub.',
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-[#A1A4B0] mb-1">Discord Handle</label>
              <input
                type="text"
                value={formData.discordHandle}
                onChange={e => {
                  setFormData({ ...formData, discordHandle: e.target.value });
                  localStorage.setItem('discordHandle', e.target.value);
                }}
                className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A4B0] mb-1">Webhook URL</label>
              <input
                type="text"
                value={formData.webhookUrl}
                onChange={e => {
                  setFormData({ ...formData, webhookUrl: e.target.value });
                  localStorage.setItem('webhookUrl', e.target.value);
                }}
                className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2 text-sm text-white"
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
            onChange={settings => {
              setQualitySettings(settings);
              setClipFps(settings.fps);
            }}
            gpus={detectedGpus}
          />
        );
      case 'replay':
        return settingsCard(
          'Replay & Game Detect',
          'Configure instant replay and automatic game-window capture.',
          <div className="space-y-4">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#060709] border border-[#2D3039] text-[11px] tabular-nums">
              <span className="text-cyan-300">{formatLiveElapsed(replayDurationSec)}</span>
              <span className="text-[#A1A4B0]">{captureQuality === '1080p' ? 'High' : captureQuality === '1440p' ? 'Ultra' : '4K'} • {captureQuality === '4k' ? '4K' : captureQuality} • {clipFps}fps</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Clipping</p>
                <p className="text-[11px] text-[#5E626F]">{clippingActive ? 'Active' : 'Paused'} — clip hotkeys</p>
              </div>
              <button
                onClick={() => {
                  const active = !clippingActive;
                  setClippingActive(active);
                  localStorage.setItem('hd_clipping_active', String(active));
                  window.electronAPI?.setClippingActive?.(active);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${clippingActive ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300' : 'bg-[#252832] border border-[#2D3039] text-[#A1A4B0]'}`}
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
                      setClipFps(fps);
                      localStorage.setItem('hd_clip_fps', String(fps));
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${clipFps === fps ? 'bg-cyan-600 text-white' : 'bg-[#0D0E12] border border-[#2D3039] text-[#A1A4B0]'}`}
                  >
                    {fps} FPS{fps >= 120 ? ' PRO' : ''}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#A1A4B0]">Replay Buffer</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" checked={replayEnabled} onChange={e => setReplayEnabled(e.target.checked)} className="sr-only peer" />
                <div className="w-11 h-6 bg-gray-700 rounded-full peer peer-checked:bg-cyan-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
            {(() => {
              const pixels = captureQuality === '4k'
                ? 3840 * 2160
                : captureQuality === '1440p'
                  ? 2560 * 1440
                  : 1920 * 1080;
              const estimatedBytes = Math.max(1_000_000, Math.round(pixels * clipFps * replayDurationSec * 0.055));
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
                <div className="space-y-3 pt-3 border-t border-[#2D3039]">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-[#0D0E12] border border-[#2D3039]">
                      <p className="text-[10px] text-[#5E626F]">Estimated clip size</p>
                      <p className="text-sm font-bold text-white">{formatBytes(estimatedBytes)}</p>
                      <p className="mt-1 text-[10px] text-cyan-300">{remaining} possible clips remaining</p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0D0E12] border border-[#2D3039]">
                      <p className="text-[10px] text-[#5E626F]">Storage location</p>
                      <button
                        onClick={() => { if (clipsLocation) void window.electronAPI.openClipsLocation(clipsLocation); }}
                        className="mt-1 max-w-full truncate text-left text-[11px] text-cyan-300 hover:text-cyan-200"
                        title={clipsLocation}
                      >
                        {clipsLocation || 'Loading...'}
                      </button>
                      <button
                        onClick={async () => {
                          const result = await window.electronAPI.chooseClipsLocation();
                          if (result.changed) {
                            setClipsLocation(result.clipsLocation);
                            await refreshDiskSpace();
                          }
                        }}
                        className="mt-2 px-2 py-1 rounded border border-[#2D3039] text-[9px] font-bold"
                      >
                        CHANGE LOCATION
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-[#252832]">
                      <div className="bg-cyan-500" style={{ width: `${clipsFraction}%` }} />
                      <div className="bg-emerald-500/70" style={{ width: `${freeFraction}%` }} />
                      <div className="bg-[#343843]" style={{ width: `${restFraction}%` }} />
                    </div>
                    <p className="mt-2 text-[10px] text-[#A1A4B0]">
                      {diskSpace ? `${formatBytes(diskSpace.freeBytes)} free of ${formatBytes(diskSpace.totalBytes)}` : 'Reading disk space...'}
                    </p>
                  </div>
                </div>
              );
            })()}
            <div className="flex items-center justify-between pt-3 border-t border-[#2D3039]">
              <div>
                <p className="text-xs font-semibold text-white">HypeDrop Corner Watermark</p>
                <p className="text-[11px] text-[#5E626F]">{isPro ? 'Free is enabled; toggle off for Pro exports.' : 'Enabled by default for free exports.'}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={watermarkEnabled}
                  disabled={!isPro && false}
                  onChange={e => {
                    setWatermarkEnabled(e.target.checked);
                    localStorage.setItem('hd_clip_watermark', String(e.target.checked));
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-700 rounded-full peer peer-checked:bg-cyan-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${replayDurationSec === sec ? 'bg-cyan-600 text-white' : 'bg-[#0D0E12] text-[#A1A4B0] border border-[#2D3039]'}`}
                >
                  {sec === 120 ? '2m PRO' : sec === 300 ? '5m PRO' : `${sec}s`}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#2D3039]">
              <div>
                <p className="text-xs font-semibold text-white">Automatic Game Capture</p>
                <p className="text-[11px] text-[#5E626F]">Use the detected game window before screen fallback.</p>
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
                <div className="w-11 h-6 bg-gray-700 rounded-full peer peer-checked:bg-cyan-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
          </div>
        );
      case 'keybinds':
        return settingsCard(
          'Keybinds',
          'Configure the key labels shown beside HypeDrop. Recording shortcuts are registered globally.',
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
              <label className="block text-[10px] text-[#5E626F] mb-2">Clip / Toggle Recording</label>
              <input
                value={clipHotkey}
                onChange={e => {
                  const value = e.target.value.trim().slice(0, 16).toUpperCase();
                  setClipHotkey(value);
                  localStorage.setItem('hd_hotkey_clip', value);
                }}
                className="w-full bg-[#252832] border border-[#2D3039] rounded px-2 py-1.5 text-xs text-white"
              />
            </div>
            <div className="p-3 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
              <label className="block text-[10px] text-[#5E626F] mb-2">Long Recording</label>
              <input
                value={longHotkey}
                onChange={e => {
                  const value = e.target.value.trim().slice(0, 16).toUpperCase();
                  setLongHotkey(value);
                  localStorage.setItem('hd_hotkey_long', value);
                }}
                className="w-full bg-[#252832] border border-[#2D3039] rounded px-2 py-1.5 text-xs text-white"
              />
            </div>
          </div>
        );
      case 'audio':
        return <AudioSettingsPanel settings={audioSettings} onChange={setAudioSettings} detectedApps={sources.filter(source => source.id?.startsWith('window:')).map(source => source.name)} />;
      case 'storage':
        return settingsCard(
          'Local Storage',
          'Saved clips stored on this PC.',
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
              <p className="text-[11px] text-[#5E626F]">Saved Clips</p>
              <p className="text-lg font-bold text-white">{libraryData.clips.length}</p>
            </div>
            <div className="p-3 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
              <p className="text-[11px] text-[#5E626F]">Disk Size</p>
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
              <label className="block text-xs text-[#A1A4B0] mb-1">Region</label>
              <select
                value={formData.region}
                onChange={e => {
                  setFormData({ ...formData, region: e.target.value });
                  localStorage.setItem('hd_default_region', e.target.value);
                }}
                className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2 text-sm text-white"
              >
                <option value="EU">EU</option>
                <option value="NA">NA</option>
                <option value="APAC">APAC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A1A4B0] mb-1">Mode</label>
              <select
                value={formData.mode}
                onChange={e => {
                  setFormData({ ...formData, mode: e.target.value });
                  localStorage.setItem('hd_default_mode', e.target.value);
                }}
                className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2 text-sm text-white"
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
                <p className="text-[11px] text-[#5E626F]">Play start, stop, and clip sounds.</p>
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
                <div className="w-11 h-6 bg-gray-700 rounded-full peer peer-checked:bg-cyan-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
              </label>
            </div>
            <p className="text-xs text-[#A1A4B0] bg-[#0D0E12] border border-[#2D3039] rounded-lg p-3">
              Recording overlay indicators appear during capture and instant replay actions.
            </p>
          </div>
        );
      case 'updates':
        return settingsCard(
          'Updates & About',
          'Check for the latest HypeDrop release.',
          <div className="space-y-3">
            <p className="text-xs text-[#A1A4B0]">Current Version: v{appVersion}</p>
            <div className="flex items-center gap-3">
              <button
                onClick={async () => {
                  try {
                    await window.electronAPI?.checkForUpdates?.();
                  } catch (e) {
                    console.error('Check for updates error:', e);
                  }
                }}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-xs font-semibold text-white"
              >
                Check for Updates
              </button>
              <span className={`text-xs ${updateState === 'available' ? 'text-amber-400' : updateState === 'downloading' ? 'text-cyan-400' : 'text-emerald-400'}`}>
                {updateState === 'available' ? 'Update available' : updateState === 'downloading' ? `Downloading ${downloadPercent}%` : updateState === 'downloaded' ? 'Ready to install' : 'Up to date'}
              </span>
            </div>
            <button onClick={() => window.electronAPI?.quitApp?.()} className="px-4 py-2 bg-[#FF4655] hover:bg-[#FF4655]/80 text-white rounded-lg text-xs font-semibold">
              Quit HypeDrop
            </button>
            <button onClick={() => setShowReleaseNotes(true)} className="px-4 py-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-xs font-semibold">
              Release Notes / Changelog
            </button>
            <div className="pt-3 mt-3 border-t border-red-500/20">
              <p className="mb-2 text-[10px] font-bold tracking-widest text-red-400">DANGER ZONE</p>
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
    <div className="flex h-screen w-screen bg-[#0D0E12] text-white overflow-hidden select-none pt-8">
      <div className="absolute top-0 left-0 right-0 h-8 z-50 flex items-center justify-between px-3" style={{ WebkitAppRegion: 'drag' } as any}>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#5E626F]">HypeDrop Studio</div>
        <div className="flex items-center gap-2" style={{ WebkitAppRegion: 'no-drag' } as any}>
          <button onClick={() => window.electronAPI?.minimizeWindow?.()} className="w-7 h-7 flex items-center justify-center text-[#8B909D] hover:text-white hover:bg-[#1A1C23] rounded-md" title="Minimize">
            <Minus size={14} />
          </button>
          <button onClick={() => window.electronAPI?.toggleMaximizeWindow?.()} className="w-7 h-7 flex items-center justify-center text-[#8B909D] hover:text-white hover:bg-[#1A1C23] rounded-md" title="Maximize / Restore">
            <Square size={13} />
          </button>
          <button onClick={() => window.electronAPI?.closeWindow?.()} className="w-7 h-7 flex items-center justify-center text-[#8B909D] hover:text-white hover:bg-[#FF4655] rounded-md" title="Close">
            <X size={14} />
          </button>
        </div>
      </div>
      <LeftRail
        activeView={activeView}
        setActiveView={setActiveView}
        onPro={() => setShowProModal(true)}
        isBroadcasting={isBroadcasting}
        activeLiveStreams={activeLiveStreams.length}
        unclaimedQuests={questsShopData.unclaimedCount}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex-1 overflow-y-auto">
          <div className="w-full max-w-[1360px] mx-auto px-6 py-6 min-h-[calc(100vh-56px)] flex flex-col justify-between">
          {activeView === 'capture' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="p-4 rounded-lg bg-gray-900">
                {errorBanner && <div className="bg-red-900 text-white p-2 rounded mb-2">{errorBanner}</div>}
                {successBanner && <div className="bg-emerald-900 text-white p-2 rounded mb-2">{successBanner}</div>}
                <p className="mb-4">Status: {isRecording ? "RECORDING (F8 to Stop)" : (statusMessage || "READY (F8 to Start)")}</p>
                <button onClick={toggleRecording} className={isRecording ? "bg-red-600 px-4 py-2 rounded" : "bg-blue-600 px-4 py-2 rounded"}>
                  {isRecording ? "Stop Recording (F8)" : "Start Recording"}
                </button>
                <div className="mt-4 flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-400 mr-1">Capture quality</span>
                  {([
                    { value: '1080p', label: '1080p 60fps' },
                    { value: '1440p', label: '1440p 60fps PRO' },
                    { value: '4k', label: '4K 60fps PRO' }
                  ] as const).map(option => (
                    <button
                      key={option.value}
                      onClick={() => selectCaptureQuality(option.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${captureQuality === option.value ? 'bg-cyan-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-lg bg-gray-900 mt-4 border border-gray-800">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                  {filteredClips.map(clip => (
                    <div key={clip.id} className="h-full min-w-0 bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden p-3 flex flex-col gap-2">
                      <div className="aspect-video bg-black rounded-lg overflow-hidden relative group">
                        <ClipThumbnail filePath={clip.filePath} />
                        <button onClick={() => toggleFavorite(clip.id)} className={`absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 backdrop-blur-sm transition-colors ${clip.favorite ? 'text-yellow-400' : 'text-white/60 hover:text-white'}`}>
                          <Star size={16} fill={clip.favorite ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm truncate text-white">{clip.title || 'Untitled Clip'}</h3>
                        <p className="text-[11px] text-[#5E626F]">{new Date(clip.createdAt).toLocaleDateString()}</p>
                      </div>
                      <div className="flex items-center gap-1.5 mt-auto pt-2 border-t border-[#2D3039]">
                        <button onClick={() => setTrimmingClip(clip)} className="px-2.5 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors flex items-center gap-1 text-cyan-400" title="Trim Clip">
                          <Scissors size={14} /><span>Trim</span>
                        </button>
                        <button onClick={() => { setCompressedVideo({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id }); setActiveView('capture'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors">Studio</button>
                        {clip.publishedUrl && (
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(clip.publishedUrl);
                              setSuccessBanner('Published link copied to clipboard!');
                              setTimeout(() => setSuccessBanner(null), 2500);
                            }}
                            className="p-1.5 bg-[#252832] hover:bg-cyan-900/40 text-cyan-400 rounded-lg transition-colors"
                            title="Copy Link"
                          >
                            <Share2 size={16} />
                          </button>
                        )}
                        <button onClick={() => deleteClip(clip.id)} className="p-1.5 bg-[#252832] hover:bg-red-900/40 text-red-400 rounded-lg transition-colors"><Trash2 size={16} /></button>
                      </div>
                    </div>
                  ))}
                    <span className="text-lg font-semibold text-white">⚡ Replay Buffer</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-gray-800 text-gray-300">
                      {replayEnabled ? (replayBufferedSec >= replayDurationSec ? `${replayDurationSec}s ready` : `Buffering: ${replayBufferedSec}s / ${replayDurationSec}s`) : "OFF"}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={replayEnabled} 
                      onChange={e => setReplayEnabled(e.target.checked)} 
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="flex gap-2">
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
                        className={`px-3 py-1 text-sm rounded ${replayDurationSec === sec ? 'bg-cyan-600 text-white font-bold' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                      >
                        {sec === 120 ? '2m' : sec === 300 ? '5m' : `${sec}s`}
                        {(sec === 120 || sec === 300) && <span className="ml-1 text-[9px] text-amber-300">PRO</span>}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={saveReplayBuffer}
                    disabled={!replayEnabled || replayBufferedSec === 0}
                    className={`px-4 py-2 rounded text-sm font-semibold flex items-center gap-2 ${replayEnabled && replayBufferedSec > 0 ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-[0_0_12px_rgba(0,255,200,0.3)]' : 'bg-gray-800 text-gray-500 cursor-not-allowed'}`}
                  >
                    <span>⚡ Save Last {replayDurationSec}s [F9]</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeView === 'library' && (
            <div className="max-w-6xl mx-auto flex gap-6">
              <LibrarySidebar libraryFilter={libraryFilter} setLibraryFilter={setLibraryFilter} handleImport={handleImport} libraryData={libraryData} />
              <div className="flex-1">
                {successBanner && <div className="bg-emerald-900 text-white p-2 rounded mb-3">{successBanner}</div>}
                {errorBanner && <div className="bg-red-900 text-white p-2 rounded mb-3">{errorBanner}</div>}
                <div className="flex items-center gap-3 mb-4">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E626F]" />
                    <input value={librarySearch} onChange={e => setLibrarySearch(e.target.value)} placeholder="Search local clips..." className="w-full bg-[#060709] border border-[#2D3039] rounded-lg py-2 pl-9 pr-3 text-xs text-white" />
                  </div>
                  <button onClick={() => setLibraryFilter('all')} className={`px-3 py-2 rounded-lg text-xs ${libraryFilter === 'all' ? 'bg-cyan-600 text-white' : 'bg-[#1A1C23] text-[#A1A4B0]'}`}>All</button>
                  <button onClick={() => setLibraryFilter('favorites')} className={`px-3 py-2 rounded-lg text-xs ${libraryFilter === 'favorites' ? 'bg-cyan-600 text-white' : 'bg-[#1A1C23] text-[#A1A4B0]'}`}>Favorites</button>
                  <button onClick={() => setLibraryFilter('published')} className={`px-3 py-2 rounded-lg text-xs ${libraryFilter === 'published' ? 'bg-cyan-600 text-white' : 'bg-[#1A1C23] text-[#A1A4B0]'}`}>Published</button>
                  <select value={librarySort} onChange={e => setLibrarySort(e.target.value as 'newest' | 'oldest')} className="bg-[#060709] border border-[#2D3039] rounded-lg px-3 py-2 text-xs text-white">
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  {libraryVisibleClips.map(clip => (
                    <div key={clip.id} className="h-full min-w-0 bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden p-3 flex flex-col gap-2">
                      <div className="aspect-video bg-black rounded-lg overflow-hidden relative group">
                        <ClipThumbnail filePath={clip.filePath} />
                        <button onClick={() => toggleFavorite(clip.id)} className={`absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 backdrop-blur-sm transition-colors ${clip.favorite ? 'text-yellow-400' : 'text-white/60 hover:text-white'}`}>
                          <Star size={16} fill={clip.favorite ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm truncate text-white whitespace-nowrap">{clip.title || 'Untitled Clip'}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] text-[#5E626F]">{formatDuration(clip.durationSec || 0)}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded ${clip.publishedUrl ? 'bg-cyan-500/15 text-cyan-300' : 'bg-[#252832] text-[#A1A4B0]'}`}>{clip.publishedUrl ? 'Published' : 'Local'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-auto pt-2 border-t border-[#2D3039]">
                        <button onClick={() => setTrimmingClip(clip)} className="p-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-cyan-400 transition-colors" title="Trim Clip">
                          <Scissors size={16} />
                        </button>
                        <button onClick={() => { setCompressedVideo({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id }); setActiveView('capture'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5">
                          <Sparkles size={14} /><span>Open in Studio</span>
                        </button>
                        <button
                          onClick={() => {
                            if (!session || isGuest) {
                              setErrorBanner('Sign in to share');
                              return;
                            }
                            if (clip.publishedUrl) {
                              navigator.clipboard.writeText(clip.publishedUrl);
                              setSuccessBanner('Published link copied to clipboard!');
                              setTimeout(() => setSuccessBanner(null), 2500);
                            } else {
                              setErrorBanner('This clip has not been published yet');
                            }
                          }}
                          className="p-1.5 bg-[#252832] hover:bg-cyan-900/40 text-cyan-400 rounded-lg transition-colors"
                          title={!session || isGuest ? 'Sign in to share' : clip.publishedUrl ? 'Copy Link' : 'Clip not published'}
                        >
                          <Share2 size={16} />
                        </button>
                        <button onClick={() => deleteClip(clip.id)} className="p-1.5 bg-[#252832] hover:bg-red-900/40 text-red-400 rounded-lg transition-colors"><Trash2 size={16} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeView === 'discover' && (
            <div className="max-w-6xl mx-auto flex gap-6">
              <div className="flex-1 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2D3039] bg-[#12141C] p-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-widest text-cyan-400">HYPEDROP STUDIO</p>
                    <p className="text-xs text-[#A1A4B0]">Start a room or capture a highlight without leaving the directory.</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setActiveView('live'); setLiveTab('broadcast'); setStreamMode('stream'); }} className="rounded-lg bg-[#FF4655] px-3 py-2 text-xs font-bold">Go Live</button>
                    <button onClick={() => { setActiveView('live'); setLiveTab('broadcast'); setStreamMode('watch_together'); }} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold">Watch Together</button>
                    <button onClick={() => { setActiveView('capture'); toggleRecording(); }} className="rounded-lg border border-[#2D3039] bg-[#252832] px-3 py-2 text-xs font-bold">{isRecording ? 'Stop Clip' : 'Record Clip'} <kbd className="ml-1 text-[9px] text-cyan-300">F8</kbd></button>
                  </div>
                </div>
                {!isPro && (
                  <AdSlot variant="top" onRemoveAds={() => setShowProModal(true)} />
                )}
                <div className="relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/15 via-[#1A1C23] to-amber-500/10 p-7">
                  <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-cyan-500/10 blur-3xl" />
                  <p className="text-[10px] font-bold tracking-widest text-cyan-400">HYPEDROP CLIP HUB</p>
                  <h2 className="text-2xl font-black mt-2">Capture in 60fps & Share to /clips/</h2>
                  <p className="text-sm text-[#A1A4B0] mt-2 max-w-xl">A community spotlight for local highlights, instant replays, and the games everyone is playing.</p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-3">Trending Games</h3>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {['ROB RUN', 'Roblox', 'VALORANT', 'Minecraft', 'Counter-Strike 2', 'Fortnite'].map(game => (
                      <button key={game} onClick={() => { setFeaturedGame(game); setActiveView('games'); }} className="px-4 py-2 rounded-full bg-[#1A1C23] border border-[#2D3039] text-xs text-[#A1A4B0] hover:border-cyan-500/50 hover:text-cyan-300 whitespace-nowrap">{game}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-3">Latest Local Clips</h3>
                  <div className="grid grid-cols-3 gap-4">
                    {filteredClips.slice(0, 6).map(clip => (
                      <div key={clip.id} className="h-full min-w-0 bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden p-3">
                        <div className="aspect-video bg-black rounded-lg overflow-hidden relative">
                          <ClipThumbnail filePath={clip.filePath} />
                        </div>
                        <h4 className="mt-2 text-xs font-semibold truncate">{clip.title || 'Untitled Clip'}</h4>
                        <p className="text-[10px] text-[#5E626F]">{formatDuration(clip.durationSec || 0)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <aside className="w-[270px] flex-shrink-0 space-y-4">
                {!isPro && (
                  <AdSlot variant="sidebar" onRemoveAds={() => setShowProModal(true)} />
                )}
                <StreakWidget activity={activitySnapshot} />
                <div className="p-5 bg-[#1A1C23] border border-cyan-500/30 rounded-2xl">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-1 rounded bg-cyan-600 text-[10px] font-black">LVL {profileProgress.level}</span>
                    <span className="text-[10px] font-bold text-amber-300">{profileProgress.hypePoints} HypePoints</span>
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-[#0D0E12] overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-cyan-500 to-amber-400" style={{ width: `${((profileProgress.xp % 250) / 250) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-[10px] text-[#A1A4B0]">{profileProgress.xp % 250} / 250 XP</p>
                </div>
                <div className="p-5 bg-gradient-to-b from-amber-500/10 to-[#1A1C23] border border-amber-500/30 rounded-2xl">
                  <h3 className="text-sm font-semibold">Clip Recap</h3>
                  <p className="text-3xl font-black mt-3">{libraryData.clips.length}</p>
                  <p className="text-xs text-[#A1A4B0]">total clips · {formatDuration(totalCaptureSeconds)}</p>
                  <button onClick={() => setActiveView('capture')} className="mt-4 w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold">Start Recording [F8]</button>
                </div>
              </aside>
            </div>
          )}

          {activeView === 'games' && (
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="relative overflow-hidden rounded-3xl border border-cyan-500/30 bg-gradient-to-r from-[#1A1C23] via-[#0D0E12] to-amber-500/10 p-8">
                <div className="absolute right-0 top-0 w-72 h-full bg-gradient-to-l from-cyan-500/10 to-transparent" />
                <p className="text-[10px] tracking-widest font-bold text-cyan-400">FEATURED GAME SPOTLIGHT</p>
                <h2 className="text-3xl font-black mt-2">{featuredGame === 'ANY GAME' ? 'ANY GAME — Auto-detecting any active fullscreen or borderless game' : featuredGame}</h2>
                <p className="text-sm text-[#A1A4B0] mt-2">{detectedGame?.detected ? `${detectedGame.game} detected live` : 'Ready for live game detection'}</p>
                <div className="flex gap-3 mt-5">
                  <button onClick={() => setActiveView('capture')} className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold">Open Recorder</button>
                  <button onClick={() => { setLibrarySearch(featuredGame); setActiveView('library'); }} className="px-4 py-2 rounded-lg bg-[#252832] text-xs font-semibold">Filter Library</button>
                </div>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-3">Supported Games Grid</h3>
                <div className="grid grid-cols-4 gap-3">
                  {featuredGames.map(game => (
                    <button key={game} onClick={() => setFeaturedGame(game)} className={`p-4 rounded-xl border text-left transition-all ${featuredGame === game ? 'border-cyan-500 bg-cyan-500/10' : 'border-[#2D3039] bg-[#1A1C23] hover:border-cyan-500/40'}`}>
                      <Gamepad2 size={20} className={featuredGame === game ? 'text-cyan-400' : 'text-[#5E626F]'} />
                      <p className="mt-3 text-xs font-semibold">{game}</p>
                      <p className="text-[10px] text-[#5E626F]">{libraryData.clips.filter(c => String(c.title).toLowerCase().includes(game.toLowerCase())).length} local clips</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeView === 'challenges' && (
            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold">Challenges & Milestones</h2>
                  <p className="text-xs text-[#5E626F]">Progress is computed from your local clip vault.</p>
                </div>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E626F]" />
                  <input value={challengeSearch} onChange={e => setChallengeSearch(e.target.value)} placeholder="Search milestones..." className="bg-[#060709] border border-[#2D3039] rounded-lg py-2 pl-9 pr-3 text-xs" />
                </div>
              </div>
              <div className="flex gap-2">
                {(['All', 'Active', 'Completed'] as const).map(filter => (
                  <button key={filter} onClick={() => setChallengeFilter(filter)} className={`px-3 py-1.5 rounded-lg text-xs ${challengeFilter === filter ? 'bg-cyan-600 text-white' : 'bg-[#1A1C23] text-[#A1A4B0]'}`}>{filter}</button>
                ))}
              </div>
              <div className={`grid gap-4 ${streamMode === 'watch_together' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {challengeMilestones
                  .filter(item => !challengeSearch || item.title.toLowerCase().includes(challengeSearch.toLowerCase()))
                  .filter(item => challengeFilter === 'All' || (challengeFilter === 'Completed' ? item.completed : !item.completed))
                  .map(item => (
                    <div key={item.title} className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">{item.title}</h3>
                        {item.completed && <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[9px] font-bold">UNLOCKED</span>}
                      </div>
                      <p className="text-xs text-[#5E626F] mt-1">{item.target}</p>
                      <div className="h-2 bg-[#0D0E12] rounded-full mt-4 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-cyan-500 to-amber-400" style={{ width: `${item.progress}%` }} />
                      </div>
                      <p className="text-[10px] text-[#A1A4B0] mt-2">{item.progress}% complete</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          
          {activeView === 'quests' && (
            <div className="mx-auto w-full max-w-[1400px]">
              {errorBanner && <div className="mb-3 rounded-lg bg-red-900/80 p-3 text-sm">{errorBanner}</div>}
              {successBanner && <div className="mb-3 rounded-lg bg-emerald-900/80 p-3 text-sm">{successBanner}</div>}
              <QuestsShop
                data={questsShopData}
                loading={questsLoading}
                signedIn={!!session?.user}
                hypePoints={profileProgress.hypePoints}
                activeAction={questAction}
                onRefresh={() => void refreshQuests(true)}
                onClaim={quest => void handleClaimQuest(quest)}
                onRedeem={reward => void handleRedeemReward(reward)}
                onOpenOffer={openSponsoredOffer}
                onSignIn={openSignIn}
              />
            </div>
          )}

          {activeView === 'profile' && (
            <div className="max-w-6xl mx-auto space-y-5">
              <div className="rounded-3xl overflow-hidden border border-[#2D3039] bg-[#1A1C23]">
                <div className="h-36 relative" style={{ background: `linear-gradient(120deg, ${profileAccent}, #0D0E12 70%)` }}>
                  <label className="absolute right-4 top-4 p-2 rounded-lg bg-black/40 text-white cursor-pointer" title="Profile accent">
                    <Palette size={16} />
                    <input type="color" value={profileAccent} onChange={e => { setProfileAccent(e.target.value); localStorage.setItem('hd_profile_accent', e.target.value); }} className="sr-only" />
                  </label>
                </div>
                <div className="p-6 flex items-end gap-4">
                  <div className="w-20 h-20 -mt-14 rounded-full border-4 border-[#1A1C23] bg-cyan-600 flex items-center justify-center text-2xl font-black">
                    {session?.user?.user_metadata?.avatar_url ? <img src={session.user.user_metadata.avatar_url} alt="Avatar" className="w-full h-full rounded-full object-cover" /> : (session?.user?.email?.[0]?.toUpperCase() || 'G')}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold" style={nameAuraStyle(profileProgress)}>{liveUsername || session?.user?.email || 'Guest Creator'}</h2>
                      {isPro && (
                        <span className="px-2 py-0.5 rounded bg-gradient-to-r from-amber-400 to-amber-500 text-black text-[9px] font-black">
                          {proPassTimeLeft ? `PRO PASS · ${proPassTimeLeft}` : 'PRO'}
                        </span>
                      )}
                      {isModerator && <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">MOD</span>}
                    </div>
                    <p className="text-xs text-[#5E626F]">{formData.discordHandle || 'Discord handle not set'}</p>
                  </div>
                  <button onClick={() => { setSettingsTab('profile'); setActiveView('settings'); }} className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold">Edit Profile</button>
                </div>
              </div>
              <div className="flex gap-2">
                {(['Overview', 'Published Clips', 'Stats & Badges'] as const).map(tab => (
                  <button key={tab} onClick={() => setProfileTab(tab)} className={`px-3 py-1.5 rounded-lg text-xs ${profileTab === tab ? 'bg-cyan-600 text-white' : 'bg-[#1A1C23] text-[#A1A4B0]'}`}>{tab}</button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Published Clips</h3>
                  <p className="text-3xl font-black mt-3">{libraryData.clips.filter(c => c.publishedUrl).length}</p>
                  <p className="text-xs text-[#5E626F]">Shared to the HypeDrop Hub</p>
                </div>
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Unlocked Badges</h3>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {challengeMilestones.filter(c => c.completed).map(c => <span key={c.title} className="px-2 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[9px]">{c.title}</span>)}
                  </div>
                  <p className="text-xs text-[#5E626F] mt-3">{libraryData.clips.length} clips · {formatDuration(totalCaptureSeconds)} captured</p>
                </div>
                <div className="p-5 bg-gradient-to-b from-cyan-500/10 to-[#1A1C23] border border-cyan-500/30 rounded-xl">
                  <h3 className="text-sm font-semibold">Live Game Activity</h3>
                  <p className="text-lg font-bold mt-3 text-cyan-300">{detectedGame?.detected ? detectedGame.game : 'No game detected'}</p>
                  <p className="text-xs text-[#5E626F]">{detectedGame?.detected ? 'Auto-capture is ready' : 'Open a supported game'}</p>
                </div>
              </div>
            </div>
          )}

          {activeView === 'help' && (
            <div className="max-w-6xl mx-auto grid grid-cols-2 gap-5">
              <div className="space-y-5">
                <div className="p-5 bg-gradient-to-r from-cyan-500/10 to-[#1A1C23] border border-cyan-500/30 rounded-xl">
                  <p className="text-[10px] font-bold tracking-widest text-cyan-400">WHAT'S NEW</p>
                  <h2 className="text-xl font-bold mt-2">HypeDrop v1.4.2</h2>
                  <p className="text-xs text-[#A1A4B0] mt-2">A unified clip platform with Discover, Games, Challenges, Creator Profiles, and faster diagnostics.</p>
                  <p className="text-xs text-[#5E626F] mt-3">Current Version: v{appVersion}</p>
                  <button onClick={async () => { try { await window.electronAPI?.checkForUpdates?.(); } catch (e) { console.error(e); } }} className="mt-4 px-4 py-2 rounded-lg bg-cyan-600 text-xs font-bold">Check for Updates</button>
                </div>
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Help & Support</h3>
                  <div className="mt-4 space-y-2">
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">F8 / F9 hotkeys</summary><p className="text-[11px] text-[#5E626F] mt-2">F8 toggles recording. F9 saves the instant replay buffer.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Auto-game capture</summary><p className="text-[11px] text-[#5E626F] mt-2">Enable it in Settings to match the detected game window before screen fallback.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Local clip storage</summary><p className="text-[11px] text-[#5E626F] mt-2">Captured clips stay in your local library until you publish them.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Troubleshooting & FAQ</summary><div className="mt-2 space-y-2 text-[11px] text-[#5E626F]"><p><strong className="text-[#A1A4B0]">Black screen or flickering capture:</strong> select the exact window or display again, then restart the capture source.</p><p><strong className="text-[#A1A4B0]">No audio or quiet mic in clips:</strong> enable System/Game Audio, allow microphone access, and lower any duplicate mic mute.</p><p><strong className="text-[#A1A4B0]">Game window not detected:</strong> open the game before HypeDrop refreshes sources and use Capture Source to pick it explicitly.</p><p><strong className="text-[#A1A4B0]">Where clips are stored:</strong> open Clip Settings → Storage Location. Uninstall keeps Clips and app data by default.</p></div></details>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <a href="https://discord.com" target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-[#252832] text-xs">Community Discord</a>
                    <a href="https://hyped-rob-run-tracker.pages.dev/clips/" target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-[#252832] text-xs">Web Clip Hub</a>
                  </div>
                </div>
                <div className="p-5 bg-gradient-to-r from-amber-500/12 to-[#1A1C23] border border-amber-500/30 rounded-xl">
                  <div className="flex items-center gap-2 text-amber-300"><Zap size={16} /><h3 className="text-sm font-semibold">Pro Priority Support</h3></div>
                  <p className="text-xs text-[#A1A4B0] mt-2">HypeDrop Pro members receive priority help for capture, upload, and update issues.</p>
                  <button onClick={() => setShowProModal(true)} className="mt-3 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                    {isPro ? 'Pro Support Active' : 'Explore HypeDrop Pro'}
                  </button>
                </div>
              </div>
              <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl h-fit">
                <h3 className="text-sm font-semibold">Self-Diagnostics</h3>
                <p className="text-xs text-[#5E626F] mt-1">Refresh capture sources and library state.</p>
                <div className="flex gap-3 mt-5">
                  <button onClick={quickRepair} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 text-xs font-bold"><Wrench size={14} />Quick Repair</button>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(diagnosticReport(), null, 2));
                      setSuccessBanner('Diagnostic report copied.');
                      setTimeout(() => setSuccessBanner(null), 2500);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#252832] text-xs font-semibold"
                  >
                    <Copy size={14} />Copy Diagnostic Report
                  </button>
                </div>
              </div>
            </div>
          )}

      {trimmingClip && (
        <ClipTrimmer
          clip={trimmingClip}
          onClose={() => setTrimmingClip(null)}
          onTrimmed={() => {
            trackQuestProgress('clip_saved');
            refreshLibrary();
            setSuccessBanner('Clip trimmed successfully!');
            setTimeout(() => setSuccessBanner(null), 3000);
          }}
        />
      )}

          {(activeView === 'live' || (activeView === 'creator' && watchingStream)) && (
            // Kept mounted behind the Creator Profile so the stream keeps playing.
            <div className={activeView === 'live' ? 'max-w-6xl mx-auto space-y-5' : 'hidden'}>
              {errorBanner && <div className="bg-red-900/80 text-white p-3 rounded-lg">{errorBanner}</div>}
              {successBanner && <div className="bg-emerald-900/80 text-white p-3 rounded-lg">{successBanner}</div>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <Radio size={22} className="text-[#FF4655]" />
                    <h2 className="text-xl font-bold">HypeDrop Live</h2>
                    <span className="px-2 py-1 rounded-full bg-[#FF4655]/15 border border-[#FF4655]/40 text-[#FF4655] text-[10px] font-bold">
                      {activeLiveStreams.length} LIVE
                    </span>
                  </div>
                </div>
                {isBroadcasting && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FF4655] text-white text-[10px] font-black">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> ON AIR
                    </span>
                    <span className="px-3 py-1.5 rounded-full bg-[#1A1C23] border border-[#2D3039] text-[10px] font-bold text-cyan-300">
                      {broadcastHealth?.viewers ?? 0} {broadcastHealth?.viewers === 1 ? 'viewer' : 'viewers'}
                    </span>
                    {broadcastHealth && (
                      <span
                        role="status"
                        title={broadcastHealth.detail}
                        className={`px-3 py-1.5 rounded-full border text-[10px] font-bold ${
                          broadcastHealth.level === 'smooth' ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                            : broadcastHealth.level === 'waiting' ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300'
                            : broadcastHealth.level === 'lagging' ? 'bg-amber-950/85 border-amber-500 text-amber-300'
                            : 'bg-red-950/90 border-red-500 text-red-300 animate-pulse'
                        }`}
                      >
                        {broadcastHealth.label}
                        <span className="font-normal opacity-80"> · {broadcastHealth.detail}</span>
                      </span>
                    )}
                  </div>
                )}
                {!isBroadcasting && (
                  <div className="flex p-1 rounded-xl bg-[#060709] border border-[#2D3039]">
                    <button
                      onClick={() => setLiveTab('watch')}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold ${liveTab === 'watch' ? 'bg-cyan-600 text-white' : 'text-[#A1A4B0]'}`}
                    >
                      Live Streams
                    </button>
                    <button
                      onClick={() => setLiveTab('broadcast')}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold ${liveTab === 'broadcast' ? 'bg-[#FF4655] text-white' : 'text-[#A1A4B0]'}`}
                    >
                      Go Live
                    </button>
                  </div>
                )}
              </div>

              {liveTab === 'broadcast' ? (
                <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5">
                  <div className="relative">
                    {!session && <GuestStreamWelcome />}
                    <div className="absolute top-4 left-4 z-10 w-64 pointer-events-none">
                      <PreFlightChecklist onClose={() => {}} />
                    </div>
                    
                    <div className="w-full bg-[#090d16] border border-[#2D3039] rounded-2xl overflow-hidden">
                      <div className="h-12 border-b border-[#2D3039] flex items-center justify-between px-4">
                        <div className="flex gap-4 items-center text-xs">
                          <span className="text-white font-bold">{liveTitle || 'HypeDrop Live Studio'}</span>
                          <span className="text-[#5E626F]">|</span>
                          <span className="text-[#A1A4B0]">{streamMode === 'watch_together' ? 'Watch Party' : 'Gaming'}</span>
                          <span className="text-[#A1A4B0]">{livePrivacy === 'public' ? 'Public' : 'Private'}</span>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => {
                            const link = `https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(liveUsername)}`;
                            navigator.clipboard.writeText(link);
                          }} className="text-[10px] bg-[#1A1C23] px-2 py-1 rounded">Copy Link</button>
                          <button onClick={() => window.electronAPI.openExternal(`https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(liveUsername)}`)} className="text-[10px] bg-cyan-600 px-2 py-1 rounded">Open Link</button>
                        </div>
                      </div>
                      <div className="aspect-video w-full flex items-center justify-center bg-black">
                        {streamMode === 'watch_together' ? <WatchPartyTheater /> : <video ref={livePreviewRef} autoPlay muted playsInline />}
                      </div>
                    </div>
                  </div>

                  <div className="fixed bottom-0 left-0 right-0 h-16 z-50">
                    <BroadcastDock onGoLive={() => setShowLawsModal(true)} />
                  </div>

                  <PreLiveLawsModal 
                    isOpen={showLawsModal} 
                    onClose={() => setShowLawsModal(false)} 
                    onConfirm={() => {
                      setShowLawsModal(false);
                      startBroadcast();
                    }} 
                  />
                  <div className="space-y-4">
                    <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-2xl">
                      <h3 className="text-sm font-semibold mb-4">Stream Setup</h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs text-[#A1A4B0] mb-1">Stream Title</label>
                          <input
                            value={liveTitle}
                            onChange={e => setLiveTitle(e.target.value)}
                            className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2.5 text-sm text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#A1A4B0] mb-1">Capture Source</label>
                          <select
                            value={selectedSource?.id || ''}
                            onMouseDown={() => void refreshCaptureSources()}
                            onFocus={() => void refreshCaptureSources()}
                            onChange={e => {
                              const source = sources.find(s => s.id === e.target.value);
                              if (source) {
                                setSelectedSource(source);
                                selectedSourceRef.current = source;
                                window.electronAPI.setCaptureSource(source.id);
                                if (isBroadcasting) void hotSwapCaptureSource(source);
                              }
                            }}
                            className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2.5 text-sm text-white"
                          >
                            {sources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 mt-4">
                        <div className="flex items-center gap-1 p-1 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
                          {([
                            ['stream', 'Gameplay / Screen'],
                            ['watch_together', 'Watch Together']
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              onClick={() => setStreamMode(mode)}
                              disabled={isBroadcasting}
                              className={`px-3 py-1.5 rounded-md text-[10px] font-bold disabled:opacity-50 ${streamMode === mode ? 'bg-cyan-600 text-white' : 'text-[#A1A4B0]'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <select
                          value={livePrivacy}
                          onChange={e => setLivePrivacy(e.target.value as 'public' | 'private')}
                          disabled={isBroadcasting}
                          title={isBroadcasting ? 'Locked while live — set before going live' : undefined}
                          className="bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs"
                        >
                          <option value="public">Public</option>
                          <option value="private">Private (Password)</option>
                        </select>
                        {livePrivacy === 'private' && (
                          <input
                            type="password"
                            value={livePassword}
                            onChange={e => setLivePassword(e.target.value)}
                            disabled={isBroadcasting}
                            title={isBroadcasting ? 'Locked while live — set before going live' : undefined}
                            placeholder="Stream password"
                            className="w-44 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs"
                          />
                        )}
                        <div className="flex items-center gap-2">
                          <input
                            value={liveGame}
                            onChange={e => setLiveGame(e.target.value)}
                            placeholder="Game name (e.g. VALORANT, Minecraft, Roblox...)"
                            className="w-40 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs text-white"
                          />
                          {detectedGame?.detected && detectedGame.game !== 'Desktop' && (
                            <button
                              onClick={() => setLiveGame(detectedGame.game)}
                              className="px-2 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-[10px] font-bold"
                            >
                              Use Detected
                            </button>
                          )}
                        </div>
                        {streamMode !== 'watch_together' && (['720p', '1080p', '1440p'] as const).map(quality => (
                          <button
                            key={quality}
                            onClick={() => void applyLiveQuality(quality)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${streamQuality === quality ? 'bg-cyan-600 text-white' : 'bg-[#0D0E12] border border-[#2D3039] text-[#A1A4B0]'}`}
                          >
                            {quality} 60fps{quality !== '720p' ? ' PRO' : ' Free'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {streamMode === 'watch_together' ? (
                      <WatchPartyTheater
                        queue={watchQueue}
                        currentUrl={watchQueue[0] || ''}
                        sourceMode={watchSourceMode}
                        isHost
                        allowViewerLinks={allowViewerLinks}
                        screenPreview={livePreviewRef}
                        inputUrl={watchUrlInput}
                        onInputUrl={setWatchUrlInput}
                        onPlayNow={playWatchUrlNow}
                        onAdd={addWatchQueueItem}
                        onAdvance={advanceWatchQueue}
                        onSourceMode={mode => void changeWatchSourceMode(mode)}
                        onPlayback={(action, time, rate) => broadcastPlayback(action, watchQueue[0] || '', time, rate)}
                        onReaction={emitWatchReaction}
                        onAllowViewerLinks={setAllowViewerLinks}
                        sourceControls={(
                          <div className="flex flex-wrap gap-2">
                            <select value={selectedSource?.id || ''} onFocus={() => void refreshCaptureSources()} onChange={e => { const source = sources.find(item => item.id === e.target.value); if (source) { setSelectedSource(source); selectedSourceRef.current = source; window.electronAPI.setCaptureSource(source.id); } }} className="rounded-lg border border-[#2D3039] bg-[#060709] px-2 py-1.5 text-[10px]">
                              {sources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
                            </select>
                            {(['720p', '1080p', '1440p'] as const).map(quality => <button key={quality} onClick={() => void applyLiveQuality(quality)} className={`rounded-lg px-2 py-1.5 text-[9px] font-bold ${streamQuality === quality ? 'bg-cyan-600' : 'bg-[#252832]'}`}>{quality}{quality !== '720p' ? ' PRO' : ''}</button>)}
                          </div>
                        )}
                        chat={isBroadcasting ? renderLiveChat(hostChatMessages, () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages), 'h-[360px]', session?.user?.id, liveUsername, true) : <div />}
                      />
                    ) : <div data-player className="aspect-video bg-black rounded-2xl border border-[#2D3039] overflow-hidden relative [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
                      {isBroadcasting ? (
                        <video ref={livePreviewRef} autoPlay muted={true} playsInline className="w-full h-full object-cover [:fullscreen>&]:object-contain" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0D0E12] to-[#1A1C23]">
                          <Radio size={42} className="text-[#5E626F]" />
                          <p className="mt-3 text-sm font-semibold text-[#A1A4B0]">Ready to Go Live</p>
                          <p className="text-[11px] text-[#5E626F]">Choose a source and quality, then start your stream.</p>
                        </div>
                      )}
                      {isBroadcasting && (
                        <div className="absolute bottom-4 right-4">
                          <FullscreenButton />
                        </div>
                      )}
                    </div>}
                  </div>

                  <div className="space-y-4">
                  <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-2xl h-fit">
                    <h3 className="text-sm font-semibold">Broadcast Controls</h3>
                    {isBroadcasting ? (
                      <div className="space-y-4 mt-5">
                        <div className="text-center p-4 bg-[#0D0E12] rounded-xl">
                          <p className="text-3xl font-mono font-black text-[#FF4655]">{formatLiveElapsed(liveElapsed)}</p>
                          <p className="text-[10px] text-[#5E626F] mt-1">LIVE TIMER</p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={toggleStreamMute}
                            className={`py-2.5 rounded-lg text-xs font-bold ${streamMuted ? 'bg-amber-500/20 border border-amber-500/50 text-amber-300' : 'bg-[#252832] hover:bg-[#2D3039]'}`}
                          >
                            {streamMuted ? 'Unmute Stream' : 'Mute Stream'}
                          </button>
                          <button
                            onClick={toggleMicMute}
                            disabled={!hasMic}
                            className={`py-2.5 rounded-lg text-xs font-bold disabled:opacity-50 ${micMuted ? 'bg-amber-500/20 border border-amber-500/50 text-amber-300' : 'bg-[#252832] hover:bg-[#2D3039]'}`}
                          >
                            {micMuted ? 'Unmute Mic' : 'Mute Mic'}
                          </button>
                        </div>
                        {!hasMic && (
                          <p className="text-[10px] text-amber-300">Microphone unavailable. Viewers hear game audio only.</p>
                        )}
                        {streamMode === 'watch_together' && watchQueue[0] && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => broadcastPlayback('play', watchQueue[0], 0)}
                              className="py-2 rounded-lg bg-[#252832] text-xs font-bold"
                            >
                              ▶ Play
                            </button>
                            <button
                              onClick={() => broadcastPlayback('pause', watchQueue[0], 0)}
                              className="py-2 rounded-lg bg-[#252832] text-xs font-bold"
                            >
                              Ⅱ Pause
                            </button>
                          </div>
                        )}
                        <button
                          onClick={() => {
                            const link = `https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(liveUsername)}`;
                            navigator.clipboard.writeText(link);
                            setSuccessBanner('Watch link copied!');
                            setTimeout(() => setSuccessBanner(null), 2500);
                          }}
                          className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold"
                        >
                          Copy Watch Link
                        </button>
                        <button onClick={endBroadcast} className="w-full py-2.5 rounded-lg bg-[#FF4655] hover:bg-[#FF4655]/80 text-xs font-bold">
                          End Stream
                        </button>
                      </div>
                    ) : (
                      <div className="mt-5">
                        <p className="text-xs text-[#A1A4B0] leading-relaxed">Start a live room for viewers to join. Your capture source, title, and quality will be shared with the HypeDrop Live directory.</p>
                        <button onClick={startBroadcast} disabled={isStartingStream} className="mt-5 w-full py-3 rounded-xl bg-gradient-to-r from-[#FF4655] to-amber-400 text-white font-black shadow-[0_0_22px_rgba(255,70,85,0.25)] disabled:opacity-60">
                          {isStartingStream ? 'Starting Stream...' : streamMode === 'watch_together' ? 'Start Watch Party' : 'Go Live'}
                        </button>
                      </div>
                    )}
                  </div>
                  {isBroadcasting && streamMode !== 'watch_together' && renderLiveChat(
                    hostChatMessages,
                    () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages),
                    'h-[420px]',
                    session?.user?.id,
                    liveUsername,
                    true
                  )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {watchingStream ? (
                    <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-5">
                      <div className="space-y-3">
                        <div data-player className="aspect-video bg-black rounded-2xl border border-[#2D3039] overflow-hidden relative [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
                          <video ref={liveWatchVideoRef} autoPlay playsInline className="w-full h-full object-contain" />
                          {watchingStream.stream_mode === 'watch_together' && watchingStream.watch_url && (
                            <div className="absolute inset-0 z-[1] bg-black">
                              {watchingStream.watch_url.includes('youtube.com') || watchingStream.watch_url.includes('youtu.be') ? (
                                (() => {
                                  const match = watchingStream.watch_url.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/);
                                  return match?.[1] ? (
                                    <iframe
                                      data-watch-iframe="true"
                                      title="Watch Together"
                                      src={`https://www.youtube.com/embed/${match[1]}?enablejsapi=1&rel=0`}
                                      className="w-full h-full border-0"
                                      allow="autoplay; fullscreen; picture-in-picture"
                                    />
                                  ) : null;
                                })()
                              ) : (
                                <video
                                  ref={liveWatchVideoRef}
                                  src={watchingStream.watch_url}
                                  controls
                                  autoPlay
                                  playsInline
                                  className="w-full h-full object-contain"
                                />
                              )}
                            </div>
                          )}
                          <div className="absolute top-4 left-4 flex items-center gap-2">
                            <button
                              onClick={() => openCreatorProfile(watchingStream)}
                              title="Open Creator Profile"
                              className="max-w-[220px] truncate px-3 py-1 rounded-full bg-black/70 hover:bg-cyan-600 border border-white/20 text-[11px] font-bold"
                            >
                              <span style={watchingStream.name_aura_enabled ? { color: watchingStream.name_aura_color, textShadow: `0 0 8px ${watchingStream.name_aura_color}` } : undefined}>@{watchingStream.username}</span>
                            </button>
                            <span className="px-3 py-1 rounded-full bg-[#FF4655] text-[10px] font-black">LIVE</span>
                          </div>
                          {watchedStreamMuted && (
                            <div className="absolute bottom-4 left-4 px-3 py-1 rounded-full bg-black/70 text-[10px] font-bold text-amber-300">
                              Stream audio muted by streamer
                            </div>
                          )}
                          <div className="absolute bottom-4 right-4 flex gap-2">
                            <VolumeControl videoRef={liveWatchVideoRef} />
                            <FullscreenButton />
                          </div>
                          <ViewerContextMenu
                            key={watchingStream.user_id}
                            username={watchingStream.username}
                            videoRef={liveWatchVideoRef}
                            peerRef={livePeerRef}
                            onViewProfile={() => openCreatorProfile(watchingStream)}
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-semibold">{watchingStream.title}</h3>
                            <p className="text-xs text-[#5E626F]">{watchingStream.username} · {watchingStream.game}</p>
                          </div>
                          <FollowControl
                            key={watchingStream.user_id}
                            follow={follow}
                            signedIn={!!session?.user}
                            isOwn={watchingStream.user_id === session?.user?.id}
                            onSignIn={openSignIn}
                          />
                          <button onClick={stopWatching} className="px-3 py-1.5 rounded-lg bg-[#252832] text-xs">Close Player</button>
                        </div>
                      </div>
                      <div className="w-[300px] flex flex-col gap-3">
                        {watchingStream.stream_mode === 'watch_together' && (
                          <div className="rounded-xl border border-[#2D3039] bg-[#12141C] p-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-bold">Playlist Queue</h3>
                              <span className={`text-[9px] ${watchingStream.allow_viewer_links === false ? 'text-[#8B909D]' : 'text-emerald-300'}`}>{watchingStream.allow_viewer_links === false ? 'Host only' : 'Viewers can add'}</span>
                            </div>
                            <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                              {(watchingStream.watch_queue || []).map((url: string, index: number) => <p key={`${url}-${index}`} className="truncate rounded bg-[#0D0E12] px-2 py-1 text-[9px] text-[#A1A4B0]">{index + 1}. {url}</p>)}
                            </div>
                            {watchingStream.allow_viewer_links !== false && (
                              <div className="mt-2 flex gap-1.5">
                                <input value={watchUrlInput} onChange={e => setWatchUrlInput(e.target.value)} placeholder="Add a link..." className="min-w-0 flex-1 rounded-lg border border-[#2D3039] bg-[#060709] px-2 py-1.5 text-[10px]" />
                                <button onClick={() => submitViewerWatchUrl(watchUrlInput)} className="rounded-lg bg-violet-600 px-2 text-[10px] font-bold">Add</button>
                              </div>
                            )}
                            <div className="mt-2 flex gap-1">{['😂', '🔥', '💀', '👏', '🍿'].map(emoji => <button key={emoji} onClick={() => { void liveViewerChannelRef.current?.send({ type: 'broadcast', event: 'watch-reaction', payload: { emoji } }); setWatchReaction(emoji); window.setTimeout(() => setWatchReaction(null), 1800); }} className="rounded-full bg-[#252832] p-1.5 text-sm">{emoji}</button>)}</div>
                          </div>
                        )}
                        {renderLiveChat(
                          liveChatMessages,
                          () => sendLiveChat(liveChatChannelRef.current, setLiveChatMessages),
                          'h-[520px]',
                          watchingStream.user_id,
                          watchingStream.username
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {activeLiveStreams.length > 0 ? (
                        <div className="grid grid-cols-3 gap-4">
                          {activeLiveStreams.map(stream => (
                            <button
                              key={stream.user_id}
                              onClick={() => watchStream(stream)}
                              className="text-left h-full min-w-0 bg-[#1A1C23] border border-[#2D3039] rounded-2xl overflow-hidden hover:border-cyan-500/50 transition-all"
                            >
                              <div className="aspect-video bg-gradient-to-br from-cyan-500/15 to-[#060709] relative flex items-center justify-center">
                                <Radio size={30} className="text-[#FF4655]" />
                                <span className={`absolute top-3 left-3 px-2 py-1 rounded-full text-[9px] font-black ${stream.stream_mode === 'watch_together' ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600' : 'bg-[#FF4655]'}`}>
                                  {stream.stream_mode === 'watch_together' ? 'WATCH PARTY' : 'LIVE'}
                                </span>
                                {stream.stream_mode === 'watch_together' && (
                                  <span className="absolute top-3 left-16 px-2 py-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-[9px] font-black">WATCH PARTY</span>
                                )}
                                <span className="absolute top-3 right-3 px-2 py-1 rounded-full bg-[#060709]/80 text-[9px] text-amber-300">{stream.quality}</span>
                              </div>
                              <div className="p-4">
                                <h3 className="text-sm font-semibold truncate">{stream.title}</h3>
                                <p className="text-[11px] mt-1" style={stream.name_aura_enabled ? { color: stream.name_aura_color || '#06B6D4', textShadow: `0 0 8px ${stream.name_aura_color || '#06B6D4'}` } : { color: '#5E626F' }}>{stream.username} <span className="text-[#5E626F]">· {stream.game}</span></p>
                                <p className="text-[10px] text-cyan-300 mt-2">{stream.viewer_count || 0} viewers</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-10 rounded-2xl border border-[#2D3039] bg-[#1A1C23] text-center">
                          <Radio size={44} className="mx-auto text-[#5E626F]" />
                          <h3 className="mt-4 text-lg font-bold">No live streams yet</h3>
                          <p className="text-xs text-[#5E626F] mt-2">Be the first creator to broadcast to HypeDrop Live.</p>
                          <button onClick={() => setLiveTab('broadcast')} className="mt-5 px-5 py-2.5 rounded-lg bg-[#FF4655] text-xs font-bold">Be the First to Go Live</button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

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

          {activeView === 'settings' && (
            <div className="max-w-6xl mx-auto flex min-h-[calc(100vh-120px)] bg-[#0D0E12] border border-[#1A1C23] rounded-2xl overflow-hidden">
              <aside className="w-[240px] flex-shrink-0 bg-[#060709] border-r border-[#1A1C23] p-4 flex flex-col gap-4">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E626F]" />
                  <input
                    value={settingsSearch}
                    onChange={e => handleSettingsSearch(e.target.value)}
                    placeholder="Search Settings..."
                    className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#5E626F]"
                  />
                </div>
                <div className="flex-1 overflow-y-auto space-y-4">
                  {filteredSettingsGroups.map(group => (
                    <div key={group.category}>
                      <p className="px-2 mb-1 text-[10px] font-bold tracking-widest text-[#5E626F]">{group.category}</p>
                      <div className="space-y-1">
                        {group.items.map(item => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setSettingsTab(item.id);
                              setSettingsSearch('');
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition-colors ${settingsTab === item.id && !normalizedSettingsSearch ? 'bg-cyan-600/15 text-cyan-300 border border-cyan-500/20' : 'text-[#A1A4B0] hover:bg-[#1A1C23] hover:text-white'}`}
                          >
                            <span>{item.label}</span>
                            <ChevronRight size={13} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {filteredSettingsGroups.length === 0 && (
                    <p className="px-2 text-xs text-[#5E626F]">No settings found.</p>
                  )}
                </div>
              </aside>
              <div className="flex-1 p-6 overflow-y-auto">
                <div className="mb-5">
                  <h2 className="text-xl font-bold">Settings</h2>
                  <p className="text-xs text-[#5E626F] mt-1">
                    {normalizedSettingsSearch ? `Search results for "${settingsSearch.trim()}"` : settingsItems.find(item => item.id === settingsTab)?.label}
                  </p>
                </div>
                {visibleSettingsTabs.length > 0 ? (
                  <div className="space-y-4">
                    {visibleSettingsTabs.map(tab => (
                      <div key={tab}>{renderSettingsCard(tab)}</div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl text-sm text-[#5E626F]">
                    No matching settings.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        </div>
        {watchReaction && (
          <div className="pointer-events-none fixed bottom-20 left-1/2 z-[95] -translate-x-1/2 animate-bounce text-5xl drop-shadow-2xl" role="status" aria-label={`Reaction ${watchReaction}`}>
            {watchReaction}
          </div>
        )}
        {showWhatsNew && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" aria-labelledby="whats-new-title" className="w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-[#12141C] shadow-[0_24px_80px_rgba(6,182,212,.18)] overflow-hidden">
              <div className="relative h-24 bg-gradient-to-r from-cyan-600/30 via-[#1A1C23] to-emerald-500/30 border-b border-[#2D3039]">
                <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(135deg, transparent 24%, rgba(6,182,212,.2) 25%, transparent 26%)', backgroundSize: '18px 18px' }} />
                <button onClick={() => setShowWhatsNew(false)} className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-black/40 text-lg" aria-label="Close">×</button>
                <div className="absolute left-6 bottom-5">
                  <p className="text-[10px] font-black tracking-widest text-cyan-300">HYPEDROP UPDATE</p>
                  <h2 id="whats-new-title" className="mt-1 text-xl font-black">WHAT'S NEW in v1.6.2</h2>
                </div>
              </div>
              <div className="p-6">
                <ul className="space-y-2 text-sm text-[#C8CDD6]">
                  <li>• Watch Together Party Mode with synced YouTube and MP4 playback</li>
                  <li>• XP, Levels, HypePoints and glowing milestone name styles</li>
                  <li>• Private password-protected live streams</li>
                  <li>• Instant stream-to-clips saving after every broadcast</li>
                  <li>• New installer wizard, clip FPS controls and custom storage</li>
                </ul>
                <a
                  href="#"
                  onClick={event => {
                    event.preventDefault();
                    setShowWhatsNew(false);
                    setShowReleaseNotes(true);
                  }}
                  className="mt-5 flex justify-center w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold"
                >
                  View Full Release Notes
                </a>
              </div>
            </div>
          </div>
        )}
        {showReleaseNotes && (
          <div className="fixed inset-0 z-[121] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" aria-labelledby="release-notes-title" className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-[#12141C] shadow-2xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-black tracking-widest text-cyan-300">HYPEDROP CHANGELOG</p>
                  <h2 id="release-notes-title" className="mt-1 text-xl font-black">Release Notes</h2>
                </div>
                <button onClick={() => setShowReleaseNotes(false)} className="w-8 h-8 rounded-lg bg-[#252832]" aria-label="Close">×</button>
              </div>
              <div className="mt-5 space-y-3">
                {releaseNotes.map(note => (
                  <details key={note.version} open={note.version === 'v1.6.1'} className="rounded-xl border border-[#2D3039] bg-[#0D0E12] p-4">
                    <summary className="cursor-pointer">
                      <span className="font-bold text-cyan-300">{note.version}</span>
                      <span className="ml-2 text-sm font-semibold">{note.title}</span>
                      <span className="ml-2 text-[10px] text-[#5E626F]">{note.date}</span>
                    </summary>
                    <ul className="mt-3 space-y-1 text-xs text-[#A1A4B0]">
                      {note.highlights.map(item => <li key={item}>• {item}</li>)}
                    </ul>
                  </details>
                ))}
              </div>
            </div>
          </div>
        )}
        {pendingPrivateStream && (
          <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-[#2D3039] bg-[#12141C] p-6">
              <h2 className="text-lg font-black">Private Stream — Enter Password</h2>
              <p className="mt-1 text-xs text-[#A1A4B0]">@{pendingPrivateStream.username}</p>
              <input
                type="password"
                value={privateWatchPassword}
                onChange={e => setPrivateWatchPassword(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') void unlockPrivateStream(); }}
                placeholder="Password"
                className="mt-4 w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2.5 text-sm"
              />
              {privateWatchError && <p className="mt-2 text-xs text-[#FF4655]">{privateWatchError}</p>}
              <div className="mt-5 flex gap-2">
                <button onClick={() => setPendingPrivateStream(null)} className="flex-1 py-2 rounded-lg bg-[#252832] text-xs font-bold">Cancel</button>
                <button onClick={() => void unlockPrivateStream()} className="flex-1 py-2 rounded-lg bg-cyan-600 text-xs font-bold">Unlock Stream</button>
              </div>
            </div>
          </div>
        )}
        {showExitSavingConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-6">
            <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-[#2D3039] bg-[#12141C] p-6">
              <h2 className="text-lg font-black">Are you sure you want to go out of saving?</h2>
              <p className="mt-2 text-xs text-[#A1A4B0]">The active conversion will be stopped and the temp recording deleted.</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button onClick={() => setShowExitSavingConfirm(false)} className="py-2 rounded-lg bg-[#252832] text-xs font-bold">Keep Saving</button>
                <button onClick={() => void confirmExitSaving()} className="py-2 rounded-lg bg-[#FF4655] text-xs font-bold">Exit Saving</button>
              </div>
            </div>
          </div>
        )}
        {postStreamRecording && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" aria-labelledby="post-stream-title" className="w-full max-w-md rounded-2xl border border-[#2D3039] bg-[#12141C] shadow-2xl p-6">
              <p className="text-[10px] font-bold tracking-widest text-[#5E626F]">STREAM FINISHED</p>
              <h2 id="post-stream-title" className="mt-1 text-xl font-black truncate">{postStreamRecording.title}</h2>
              <p className="mt-2 text-xs text-[#A1A4B0]">
                Recording ready · {formatLiveElapsed(postStreamRecording.durationSec)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-[#2D3039]">
                  <p className="text-[#5E626F]">Viewers Watched</p>
                  <p className="mt-1 font-bold text-cyan-300">{postStreamRecording.viewersWatched}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-[#2D3039]">
                  <p className="text-[#5E626F]">Started</p>
                  <p className="mt-1 text-[#A1A4B0]">{postStreamRecording.startedAt}</p>
                </div>
                <div className="col-span-2 p-3 rounded-lg bg-[#0D0E12] border border-[#2D3039]">
                  <p className="text-[#5E626F]">Ended</p>
                  <p className="mt-1 text-[#A1A4B0]">{postStreamRecording.endedAt}</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  onClick={() => void discardPostStreamRecording()}
                  disabled={isSavingLiveRecording}
                  className="py-3 rounded-xl border border-[#2D3039] bg-[#252832] hover:bg-[#30343f] text-xs font-bold disabled:opacity-50"
                >
                  Delete / Discard
                </button>
                <button
                  onClick={() => void savePostStreamRecording()}
                  disabled={isSavingLiveRecording}
                  className="py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold disabled:opacity-50"
                >
                  {isSavingLiveRecording ? 'Saving...' : 'Save to Clips'}
                </button>
              </div>
            </div>
          </div>
        )}
        {liveAlert && (
          <div role="status" className="fixed bottom-6 right-6 z-[90] w-80 p-4 rounded-2xl bg-[#1A1C23] border border-amber-500/50 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="text-lg">🔔</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate">@{liveAlert.username} is live</p>
                <p className="text-xs text-[#A1A4B0] truncate">{liveAlert.title} · {liveAlert.game}</p>
              </div>
              <button onClick={() => setLiveAlert(null)} className="text-[#8B909D] hover:text-white" aria-label="Dismiss">
                <X size={14} />
              </button>
            </div>
            <button
              onClick={() => {
                setLiveAlert(null);
                setActiveView('live');
                setLiveTab('watch');
                void watchStream(liveAlert);
              }}
              className="mt-3 w-full py-2 rounded-lg bg-[#FF4655] hover:bg-[#FF4655]/80 text-xs font-bold"
            >
              Watch Now
            </button>
          </div>
        )}
        {showProModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6" onClick={() => setShowProModal(false)}>
            <div
              className="relative w-full max-w-4xl rounded-3xl border border-cyan-500/30 bg-[#0D0E12] shadow-[0_0_60px_rgba(6,182,212,0.18)] p-7 sm:p-9"
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={() => setShowProModal(false)}
                className="absolute top-5 right-5 text-[#8B909D] hover:text-white text-2xl"
                aria-label="Close"
              >
                ×
              </button>

              <div className="text-center mb-7">
                <div className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-400 via-cyan-500 to-amber-400 flex items-center justify-center shadow-[0_0_30px_rgba(6,182,212,0.45)]">
                  <Zap size={32} className="text-[#0D0E12] fill-[#0D0E12]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">Level Up Every Clip with HypeDrop Pro</h2>
                <p className="max-w-2xl mx-auto mt-3 text-sm text-[#A1A4B0] leading-relaxed">
                  Capture in 4K 60fps, save up to 5-minute replays, and stand out with an exclusive Gold PRO badge.
                </p>
              </div>

              <div className="flex justify-center mb-6">
                <div className="inline-flex p-1 rounded-full bg-[#1A1C23] border border-[#2D3039]">
                  <button
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${billingCycle === 'yearly' ? 'bg-cyan-500 text-[#0D0E12]' : 'text-[#A1A4B0] hover:text-white'}`}
                  >
                    Yearly · Save 20%
                  </button>
                  <button
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${billingCycle === 'monthly' ? 'bg-cyan-500 text-[#0D0E12]' : 'text-[#A1A4B0] hover:text-white'}`}
                  >
                    Monthly
                  </button>
                </div>
              </div>

              {checkoutBanner && (
                <div className="mb-5 p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs text-center">
                  {checkoutBanner}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-[#2D3039] bg-[#1A1C23] p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <p className="text-[10px] font-bold tracking-widest text-[#5E626F]">STARTER</p>
                      <h3 className="text-xl font-bold text-white">FREE</h3>
                    </div>
                    {!isPro && (
                      <span className="px-2 py-1 rounded-full bg-[#2D3039] text-[#A1A4B0] text-[10px] font-bold">Current Plan</span>
                    )}
                  </div>
                  <ul className="space-y-3 text-sm text-[#A1A4B0]">
                    {[
                      '1080p 60fps Recording',
                      '15s – 60s Instant Replay Buffer',
                      'Built-in FFmpeg Clip Trimmer',
                      'Community /clips/ & Discord Publishing'
                    ].map(item => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="mt-0.5 text-[#5E626F] flex-shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-400/70 bg-gradient-to-b from-amber-500/12 via-[#1A1C23] to-[#1A1C23] p-6 flex flex-col shadow-[0_0_28px_rgba(251,191,36,0.16),0_0_22px_rgba(6,182,212,0.10)]">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-[10px] font-bold tracking-widest text-cyan-400">HYPEDROP PRO</p>
                      <h3 className="text-xl font-bold text-white">MOST POPULAR</h3>
                    </div>
                    <span className="px-2 py-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-[#0D0E12] text-[10px] font-black">PRO</span>
                  </div>
                  <div className="mb-5">
                    <p className="text-3xl font-black text-white">
                      {billingCycle === 'yearly' ? '$3.99' : '$4.99'}
                      <span className="text-sm font-medium text-[#A1A4B0]"> / mo</span>
                    </p>
                    <p className="text-xs text-[#8B909D] mt-1">
                      {billingCycle === 'yearly' ? 'Billed $47.88/year · Cancel anytime' : 'Billed monthly · Cancel anytime'}
                    </p>
                  </div>
                  <ul className="space-y-3 text-sm text-[#D4D7DE] mb-6">
                    {[
                      '1440p & 4K 60fps Ultra-HD Capture',
                      'Extended 2-Minute & 5-Minute Replay Buffers',
                      'Exclusive Gold PRO Badge Across App & Hub',
                      'Priority R2 Cloud Clip Storage',
                      'Custom Capture Sound Packs & Early Access'
                    ].map(item => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="mt-0.5 text-amber-400 flex-shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={handleProUpgrade}
                    className="mt-auto w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-[#0D0E12] font-black shadow-[0_0_22px_rgba(251,191,36,0.28)] hover:brightness-110 transition"
                  >
                    Upgrade to HypeDrop Pro
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  

  );
}
























