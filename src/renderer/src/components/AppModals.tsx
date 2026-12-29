import React from 'react';
import { X, Zap, CheckCircle2 } from 'lucide-react';

export default function AppModals({ ctx }: { ctx: any }) {
  const {
    watchReaction,
    showWhatsNew,
    setShowWhatsNew,
    setShowReleaseNotes,
    showReleaseNotes,
    releaseNotes,
    appVersion,
    pendingPrivateStream,
    privateWatchPassword,
    setPrivateWatchPassword,
    unlockPrivateStream,
    privateWatchError,
    setPendingPrivateStream,
    showExitSavingConfirm,
    setShowExitSavingConfirm,
    confirmExitSaving,
    postStreamRecording,
    formatLiveElapsed,
    discardPostStreamRecording,
    isSavingLiveRecording,
    savePostStreamRecording,
    liveAlert,
    setLiveAlert,
    setActiveView,
    setLiveTab,
    watchStream,
    showProModal,
    setShowProModal,
    billingCycle,
    setBillingCycle,
    checkoutBanner,
    isPro,
    handleProUpgrade
  } = ctx;

  return (
    <>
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
                  <h2 id="whats-new-title" className="mt-1 text-xl font-black">WHAT'S NEW in HypeDrop Studio v{appVersion}</h2>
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
                <div className="mt-5 flex gap-2">
                  <button onClick={() => setShowWhatsNew(false)} className="flex-1 py-2.5 rounded-lg bg-[#252832] hover:bg-[#2D3039] text-xs font-bold">
                    Got it
                  </button>
                  <a
                    href="#"
                    onClick={event => {
                      event.preventDefault();
                      setShowWhatsNew(false);
                      setShowReleaseNotes(true);
                    }}
                    className="flex-1 flex justify-center py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold"
                  >
                    View Full Release Notes
                  </a>
                </div>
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
                {releaseNotes.map((note: any) => (
                  <details key={note.version} open={note === releaseNotes[0]} className="rounded-xl border border-[#2D3039] bg-[#0D0E12] p-4">
                    <summary className="cursor-pointer">
                      <span className="font-bold text-cyan-300">{note.version}</span>
                      <span className="ml-2 text-sm font-semibold">{note.title}</span>
                      <span className="ml-2 text-[10px] text-[#5E626F]">{note.date}</span>
                    </summary>
                    <ul className="mt-3 space-y-1 text-xs text-[#A1A4B0]">
                      {note.highlights.map((item: string) => <li key={item}>• {item}</li>)}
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
    </>
  );
}
