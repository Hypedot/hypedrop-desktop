import { WEBSITE } from '../../shared/serverNames';
import { Bug, ExternalLink } from "lucide-react";
import React from "react";
import AnimatedIcon, { ANIMATED_ICON_KEYS, UserAnimatedBadge, iconLabel } from "./components/AnimatedIcon";
import AudioSettingsPanel from "./components/AudioSettingsPanel";
import BetaBadge from "./components/BetaBadge";
import BetaKeyRedeem from "./components/BetaKeyRedeem";
import BugTriage from "./components/BugTriage";
import EffectSettings from "./components/EffectSettings";
import HotkeyField from "./components/HotkeyField";
import RecordingQualityPanel from "./components/RecordingQualityPanel";
import UpdatePill from "./components/UpdatePill";
import UserManagement from "./components/UserManagement";
import UsernameEditor from "./components/UsernameEditor";
import { markActivity } from "./lib/activity";
import { nameAuraStyle } from './lib/chatPresentation';
import {
  isEffectivePro,
  loadProfileProgress,
  saveProfileColumns,
  clearProfileProgress,
  saveProfileProgress,
  type ProfileProgress,
} from "./lib/profileProgress";
import {
  claimQuestReward,
  incrementQuestProgress,
  loadQuestsShop,
  redeemReward,
  type QuestProgress,
  type RewardItem,
} from "./lib/quests";
import { type SettingsTab } from './lib/settingsNavigation';
import { supabase } from "./lib/supabase";
import type { AppBindings } from './useAppState';

type AccountBindings = Pick<AppBindings,
  | 'accountSettingsItems' | 'activeView' | 'appVersion' | 'audioSettings'
  | 'autoClips' | 'autoClipsEnabled' | 'autoClipsSensitivity' | 'autoGameCapture'
  | 'canModerate' | 'canUseAnimatedIcons' | 'captureChimesEnabled' | 'captureQuality'
  | 'clipFps' | 'clippingActive' | 'clipsLocation' | 'detectedGame'
  | 'detectedGpus' | 'diskSpace' | 'downloadPercent' | 'endBroadcast'
  | 'formData' | 'formatBytes' | 'formatLiveElapsed' | 'hotkeys'
  | 'isBroadcasting' | 'isGuest' | 'isModerator' | 'isPro'
  | 'isRecording' | 'latestRef' | 'libraryData' | 'liveUsername' | 'proPassTimeLeft'
  | 'profileProgress' | 'progression' | 'qualitySettings' | 'readyCardEnabled'
  | 'refreshDiskSpace' | 'refreshLibrary' | 'replayDurationSec' | 'replayEnabled'
  | 'requireAccount' | 'session' | 'setActivitySnapshot' | 'setAudioSettings'
  | 'setAutoClipsEnabled' | 'setAutoClipsSensitivity' | 'setAutoGameCapture' | 'setCaptureChimesEnabled'
  | 'setCheckoutBanner' | 'setClippingActive' | 'setClipsLocation' | 'setErrorBanner'
  | 'setFormData' | 'setHotkeys' | 'setIsModerator' | 'setIsPro'
  | 'setProfileProgress' | 'setQualitySettings' | 'setQuestAction' | 'setQuestsLoading'
  | 'setQuestsShopData' | 'setReadyCardEnabled' | 'setReplayDurationSec' | 'setReplayEnabled'
  | 'setSession' | 'setSettingsSearch' | 'setSettingsTab' | 'setShowBugReport'
  | 'setShowProModal' | 'setShowReleaseNotes' | 'setShowWelcome' | 'setSources'
  | 'setSuccessBanner' | 'setUpdateChecking' | 'setUpdateError' | 'setUpdateState'
  | 'setUpdateStatusKnown' | 'sources' | 'truncateError' | 'updateChecking'
  | 'updateError' | 'updateProps' | 'updateQualitySettings' | 'updateState'
  | 'updateStatusKnown'
>;

// Keep writes ordered even when the action factory is recreated on render.
let cosmeticSaveQueue: Promise<void> = Promise.resolve();

/** Account actions. Dependencies are listed in the binding type below. */
export function createAccountActions(getContext: () => AccountBindings) {
  async function checkModerator(userId: string) {
    const { setIsModerator } = getContext();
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
    const { isBroadcasting, endBroadcast, setSession, setIsModerator, setIsPro, setProfileProgress, setShowWelcome } = getContext();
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
    setProfileProgress(clearProfileProgress());
    localStorage.removeItem('hd_guest');
    setShowWelcome(true);
  }

  function markCurrentActivity() {
    const { session, setActivitySnapshot } = getContext();
    const owner = session?.user?.id || 'guest';
    setActivitySnapshot(markActivity(owner));
  }

  async function refreshAccountProgress() {
    const { session, setProfileProgress, setIsPro } = getContext();
    const userId = session?.user?.id;
    if (!userId) return;
    const progress = await loadProfileProgress(userId);
    // Signed out, or switched account, while this was loading.
    if (getContext().latestRef.current?.session?.user?.id !== userId) {
      if (!getContext().latestRef.current?.session) clearProfileProgress();
      return;
    }
    setProfileProgress(progress);
    setIsPro(isEffectivePro(progress));
  }

  function persistCosmeticChange(patch: Partial<ProfileProgress>, columns: Record<string, unknown>): Promise<void> {
    const userId = getContext().session?.user?.id;
    const save = async () => {
      try {
        if (getContext().latestRef.current?.session?.user?.id !== userId) return;
        if (userId) {
          const { error } = await saveProfileColumns(userId, columns);
          if (error) throw error;
        }
        const current = getContext();
        if (current.latestRef.current?.session?.user?.id !== userId) return;
        current.setProfileProgress(previous => {
          const next = { ...previous, ...patch };
          saveProfileProgress(next);
          return next;
        });
      } catch (error) {
        const current = getContext();
        if (current.latestRef.current?.session?.user?.id === userId) {
          current.setErrorBanner(`Could not save cosmetics: ${current.truncateError(error)}`);
        }
      }
    };
    cosmeticSaveQueue = cosmeticSaveQueue.then(save, save);
    return cosmeticSaveQueue;
  }

  function updateNameAura(patch: Pick<Partial<ProfileProgress>, 'nameAuraEnabled' | 'nameAuraColor'>) {
    const columns: Record<string, unknown> = {};
    const changes: Partial<ProfileProgress> = { ...patch };
    if (patch.nameAuraEnabled !== undefined) {
      columns.name_aura_enabled = patch.nameAuraEnabled;
      columns.name_glow = patch.nameAuraEnabled;
      changes.nameGlow = patch.nameAuraEnabled;
    }
    if (patch.nameAuraColor !== undefined) columns.name_aura_color = patch.nameAuraColor;
    return persistCosmeticChange(changes, columns);
  }

  function updateActiveIcon(icon: string | null) {
    return persistCosmeticChange({ activeIcon: icon }, { active_icon: icon });
  }

  async function refreshQuests(showErrors = false) {
    const { session, setQuestsShopData, setQuestsLoading, setErrorBanner, truncateError } = getContext();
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
    const { session } = getContext();
    if (!session?.user?.id) return;
    void incrementQuestProgress(actionType, amount)
      .then(() => refreshQuests())
      .catch(err => console.warn(`[QuestProgress] ${actionType} was not recorded:`, err));
  }

  async function handleClaimQuest(quest: QuestProgress) {
    const { session, requireAccount, setQuestAction, setErrorBanner, setSuccessBanner, truncateError } = getContext();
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
    const { session, requireAccount, setQuestAction, setErrorBanner, setSuccessBanner, truncateError } = getContext();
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
    const { session, setErrorBanner } = getContext();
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
    const { progression } = getContext();
    await progression.award(xpDelta);
  }

  async function quickRepair() {
    const { setSources, refreshLibrary, setSuccessBanner, setErrorBanner } = getContext();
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
    const { appVersion, activeView, detectedGame, sources, libraryData, isPro, isRecording, replayEnabled, captureQuality } = getContext();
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

  function bugDiagnostics() {
    const { detectedGpus, qualitySettings, clipFps, autoClipsEnabled, isGuest } = getContext();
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
    const { requireAccount, setShowBugReport } = getContext();
    if (!requireAccount('Bug reports')) return;
    setShowBugReport(true);
  }

  function handleSettingsSearch(value: string) {
    const { setSettingsSearch, accountSettingsItems, setSettingsTab } = getContext();
    setSettingsSearch(value);
    const query = value.trim().toLowerCase();
    if (!query) return;
    const match = accountSettingsItems.find(item =>
      `${item.category} ${item.label}`.toLowerCase().includes(query)
    );
    if (match) setSettingsTab(match.id);
  }

  function openSignIn() {
    const { setShowWelcome } = getContext();
    localStorage.removeItem('hd_guest');
    localStorage.removeItem('bragbolt_seen_welcome');
    setShowWelcome(true);
  }

  function handleProUpgrade() {
    const { session, setShowProModal, setCheckoutBanner } = getContext();
    if (!session) {
      setShowProModal(false);
      openSignIn();
      return;
    }

    const checkoutUrl = import.meta.env.VITE_PRO_CHECKOUT_URL as string | undefined;
    if (!checkoutUrl) {
      setCheckoutBanner('Bragbolt Pro checkout is not configured yet.');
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
    const {
    profileProgress, liveUsername, session, isGuest,
    isPro, proPassTimeLeft, setShowProModal, isModerator,
    setSuccessBanner, canUseAnimatedIcons, setProfileProgress, canModerate,
    formData, setFormData, qualitySettings, setQualitySettings,
    detectedGpus, formatLiveElapsed, replayDurationSec, captureQuality,
    clipFps, clippingActive, setClippingActive, updateQualitySettings,
    replayEnabled, setReplayEnabled, diskSpace, formatBytes,
    clipsLocation, setClipsLocation, refreshDiskSpace, refreshLibrary,
    setReplayDurationSec, autoClipsEnabled, setAutoClipsEnabled, autoClipsSensitivity,
    setAutoClipsSensitivity, autoClips, autoGameCapture, setAutoGameCapture,
    hotkeys, setHotkeys, audioSettings, setAudioSettings,
    libraryData, captureChimesEnabled, setCaptureChimesEnabled, readyCardEnabled,
    setReadyCardEnabled, appVersion, setUpdateState, setUpdateError,
    setUpdateStatusKnown, setUpdateChecking, updateProps, updateState,
    updateStatusKnown, updateChecking, updateError, downloadPercent,
    setShowReleaseNotes, setErrorBanner,
  } = getContext();
    switch (tab) {
      case 'profile':
        return settingsCard(
          'Profile & Plan',
          'Your Bragbolt account and subscription status.',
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
              <button onClick={() => setShowProModal(true)} className="px-3 py-1.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-bold hover:bg-amber-500/20">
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
                  <span>Animated icons are a Bragbolt PRO perk</span>
                  <span className="text-2xs">Upgrade PRO</span>
                </button>
              )}
            </div>
            <div className="w-full pt-3 border-t border-line grid grid-cols-2 gap-3">
              <div className="text-xs text-soft">
                <span className="font-bold text-cyan-300">LVL {profileProgress.level}</span>
                <p className="mt-1">{profileProgress.xp % 250} / 250 XP · {profileProgress.volts} Volts</p>
                <div className="mt-2 h-1.5 rounded-full bg-well overflow-hidden">
                  <div className="h-full bg-beam" style={{ width: `${((profileProgress.xp % 250) / 250) * 100}%` }} />
                </div>
              </div>
              {(profileProgress.level >= 3 || profileProgress.nameGlowEntitled) && (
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
              {(profileProgress.level >= 5 || profileProgress.nameGlowEntitled) && (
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
                    const nameFont = e.target.value;
                    void persistCosmeticChange({ nameFont }, { name_font: nameFont });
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
                  {canModerate ? 'Review reported bugs and award Volts for verified reports.' : 'Moderator only.'}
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
          'Configure Discord defaults and open the Bragbolt web hub.',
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
              href={`${WEBSITE}/clips/`}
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
            {([['record', 'Start / Stop Recording'], ['replay', 'Save Instant Replay'], ['marker', 'Mark a Moment (while live)']] as const).map(([action, label]) => (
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
          'Check for the latest Bragbolt release.',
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
              Quit Bragbolt
            </button>
            <button onClick={() => setShowReleaseNotes(true)} className="ml-2 rounded-lg bg-raised px-4 py-2 text-xs font-semibold">
              Latest news &amp; technical updates
            </button>
            <div className="pt-3 mt-3 border-t border-red-500/20">
              <p className="mb-2 text-2xs font-bold text-red-400">Remove the app</p>
              <button
                onClick={async () => {
                  if (!confirm('Are you sure you want to uninstall Bragbolt? Your saved clips folder will not be deleted unless you choose to remove it in the uninstaller.')) return;
                  const result = await window.electronAPI?.uninstallApp?.();
                  if (!result?.success) setErrorBanner(result?.message || 'Uninstaller not found.');
                }}
                className="px-4 py-2 border border-red-500/40 bg-red-900/20 hover:bg-red-900/40 text-red-300 rounded-lg text-xs font-semibold"
              >
                Uninstall Bragbolt
              </button>
            </div>
          </div>
        );
    }
  }

  return {
    checkModerator, handleSignOut, markCurrentActivity, refreshAccountProgress,
    updateNameAura, updateActiveIcon, refreshQuests, trackQuestProgress,
    handleClaimQuest, handleRedeemReward, openSponsoredOffer, awardXp,
    quickRepair, diagnosticReport, bugDiagnostics, openBugReport,
    handleSettingsSearch, openSignIn, handleProUpgrade, settingsCard,
    renderSettingsCard,
  };
}
