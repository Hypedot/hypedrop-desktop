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
    isStaff,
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
            <div role="dialog" aria-modal="true" aria-labelledby="whats-new-title" className="w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-sheet overflow-hidden">
              <div className="relative h-24 bg-surface border-b border-line">
                <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(135deg, transparent 24%, rgba(6,182,212,.2) 25%, transparent 26%)', backgroundSize: '18px 18px' }} />
                <button onClick={() => setShowWhatsNew(false)} className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-black/40 text-lg" aria-label="Close">×</button>
                <div className="absolute left-6 bottom-5">
                  <p className="text-2xs font-bold text-cyan-300">HYPEDROP UPDATE</p>
                  <h2 id="whats-new-title" className="mt-1 text-xl font-bold">WHAT'S NEW in HypeDrop Studio v{appVersion}</h2>
                </div>
              </div>
              <div className="p-6">
                <ul className="space-y-2 text-sm text-soft">
                  {releaseNotes.find((note: any) => note.version.replace(/^v/i, '') === appVersion.replace(/^v/i, ''))?.highlights.map((item: string) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
                {isStaff && releaseNotes.find((note: any) => note.version.replace(/^v/i, '') === appVersion.replace(/^v/i, ''))?.staffHighlights?.length > 0 && (
                  <div className="mt-4 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                    <p className="text-2xs font-extrabold uppercase tracking-wider text-cyan-300">Staff &amp; Technical Updates</p>
                    <ul className="mt-2 space-y-1 text-xs text-soft">
                      {releaseNotes.find((note: any) => note.version.replace(/^v/i, '') === appVersion.replace(/^v/i, ''))?.staffHighlights.map((item: string) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-5 flex gap-2">
                  <button onClick={() => setShowWhatsNew(false)} className="flex-1 py-2.5 rounded-lg bg-raised hover:bg-lift text-xs font-bold">
                    Got it
                  </button>
                  <a
                    href="#"
                    onClick={event => {
                      event.preventDefault();
                      setShowWhatsNew(false);
                      setShowReleaseNotes(true);
                    }}
                    className="flex-1 flex justify-center py-2.5 rounded-lg bg-ice text-ink hover:bg-white text-xs font-bold"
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
            <div role="dialog" aria-modal="true" aria-labelledby="release-notes-title" className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-sheet shadow-2xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-2xs font-bold text-cyan-300">HYPEDROP CHANGELOG</p>
                  <h2 id="release-notes-title" className="mt-1 text-xl font-bold">Latest News &amp; Release Notes</h2>
                </div>
                <button onClick={() => setShowReleaseNotes(false)} className="w-8 h-8 rounded-lg bg-raised" aria-label="Close">×</button>
              </div>
              <div className="mt-5 space-y-3">
                {releaseNotes.map((note: any) => (
                  <details key={note.version} open={note === releaseNotes[0]} className="rounded-xl border border-line bg-well p-4">
                    <summary className="cursor-pointer">
                      <span className="font-bold text-cyan-300">{note.version}</span>
                      <span className="ml-2 text-sm font-semibold">{note.title}</span>
                      <span className="ml-2 text-2xs text-dim">{note.date}</span>
                    </summary>
                    <ul className="mt-3 space-y-1 text-xs text-soft">
                      {note.highlights.map((item: string) => <li key={item}>• {item}</li>)}
                    </ul>
                    {isStaff && note.staffHighlights && note.staffHighlights.length > 0 && (
                      <div className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                        <p className="text-2xs font-extrabold uppercase tracking-wider text-cyan-300">Staff &amp; Technical Updates</p>
                        <ul className="mt-2 space-y-1 text-xs text-soft">
                          {note.staffHighlights.map((item: string) => <li key={item}>• {item}</li>)}
                        </ul>
                      </div>
                    )}
                  </details>
                ))}
              </div>
            </div>
          </div>
        )}
        {pendingPrivateStream && (
          <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-line bg-sheet p-6">
              <h2 className="text-lg font-bold">Private Stream — Enter Password</h2>
              <p className="mt-1 text-xs text-soft">@{pendingPrivateStream.username}</p>
              <input
                type="password"
                value={privateWatchPassword}
                onChange={e => setPrivateWatchPassword(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') void unlockPrivateStream(); }}
                placeholder="Password"
                className="mt-4 w-full bg-well border border-line rounded-lg px-3 py-2.5 text-sm"
              />
              {privateWatchError && <p className="mt-2 text-xs text-signal">{privateWatchError}</p>}
              <div className="mt-5 flex gap-2">
                <button onClick={() => setPendingPrivateStream(null)} className="flex-1 py-2 rounded-lg bg-raised text-xs font-bold">Cancel</button>
                <button onClick={() => void unlockPrivateStream()} className="flex-1 py-2 rounded-lg bg-ice text-ink text-xs font-bold">Unlock Stream</button>
              </div>
            </div>
          </div>
        )}
        {showExitSavingConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-6">
            <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-line bg-sheet p-6">
              <h2 className="text-lg font-bold">Are you sure you want to go out of saving?</h2>
              <p className="mt-2 text-xs text-soft">The active conversion will be stopped and the temp recording deleted.</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button onClick={() => setShowExitSavingConfirm(false)} className="py-2 rounded-lg bg-raised text-xs font-bold">Keep Saving</button>
                <button onClick={() => void confirmExitSaving()} className="py-2 rounded-lg bg-signal text-xs font-bold">Exit Saving</button>
              </div>
            </div>
          </div>
        )}
        {postStreamRecording && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div role="dialog" aria-modal="true" aria-labelledby="post-stream-title" className="w-full max-w-md rounded-2xl border border-line bg-sheet shadow-2xl p-6">
              <p className="text-2xs font-bold text-dim">STREAM FINISHED</p>
              <h2 id="post-stream-title" className="mt-1 text-xl font-bold truncate">{postStreamRecording.title}</h2>
              <p className="mt-2 text-xs text-soft">
                Recording ready · {formatLiveElapsed(postStreamRecording.durationSec)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-2xs">
                <div className="p-3 rounded-lg bg-well border border-line">
                  <p className="text-dim">Viewers Watched</p>
                  <p className="mt-1 font-bold text-cyan-300">{postStreamRecording.viewersWatched}</p>
                </div>
                <div className="p-3 rounded-lg bg-well border border-line">
                  <p className="text-dim">Started</p>
                  <p className="mt-1 text-soft">{postStreamRecording.startedAt}</p>
                </div>
                <div className="col-span-2 p-3 rounded-lg bg-well border border-line">
                  <p className="text-dim">Ended</p>
                  <p className="mt-1 text-soft">{postStreamRecording.endedAt}</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  onClick={() => void discardPostStreamRecording()}
                  disabled={isSavingLiveRecording}
                  className="py-3 rounded-xl border border-line bg-raised hover:bg-lift text-xs font-bold disabled:opacity-50"
                >
                  Delete / Discard
                </button>
                <button
                  onClick={() => void savePostStreamRecording()}
                  disabled={isSavingLiveRecording}
                  className="py-3 rounded-xl bg-ice text-ink hover:bg-white text-xs font-bold disabled:opacity-50"
                >
                  {isSavingLiveRecording ? 'Saving...' : 'Save to Clips'}
                </button>
              </div>
            </div>
          </div>
        )}
        {liveAlert && (
          <div role="status" className="fixed bottom-6 right-6 z-[90] w-80 p-4 rounded-2xl bg-surface border border-amber-500/50 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="text-lg">🔔</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate">@{liveAlert.username} is live</p>
                <p className="text-xs text-soft truncate">{liveAlert.title} · {liveAlert.game}</p>
              </div>
              <button onClick={() => setLiveAlert(null)} className="text-dim hover:text-white" aria-label="Dismiss">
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
              className="mt-3 w-full py-2 rounded-lg bg-signal hover:bg-signal/80 text-xs font-bold"
            >
              Watch Now
            </button>
          </div>
        )}
        {showProModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6" onClick={() => setShowProModal(false)}>
            <div
              className="relative w-full max-w-4xl rounded-3xl border border-cyan-500/30 bg-sheet p-7 sm:p-9"
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={() => setShowProModal(false)}
                className="absolute top-5 right-5 text-dim hover:text-white text-2xl"
                aria-label="Close"
              >
                ×
              </button>

              <div className="text-center mb-7">
                <div className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-ice flex items-center justify-center ">
                  <Zap size={32} className="text-ink fill-ink" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">Level Up Every Clip with HypeDrop Pro</h2>
                <p className="max-w-2xl mx-auto mt-3 text-sm text-soft leading-relaxed">
                  Capture in 4K 60fps, save up to 5-minute replays, and stand out with an exclusive Gold PRO badge.
                </p>
              </div>

              <div className="flex justify-center mb-6">
                <div className="inline-flex p-1 rounded-full bg-surface border border-line">
                  <button
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${billingCycle === 'yearly' ? 'bg-iris text-white' : 'text-soft hover:text-white'}`}
                  >
                    Yearly · Save 20%
                  </button>
                  <button
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${billingCycle === 'monthly' ? 'bg-iris text-white' : 'text-soft hover:text-white'}`}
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
                <div className="rounded-2xl border border-line bg-surface p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <p className="text-2xs font-bold text-dim">STARTER</p>
                      <h3 className="text-xl font-bold text-white">FREE</h3>
                    </div>
                    {!isPro && (
                      <span className="px-2 py-1 rounded-full bg-lift text-soft text-2xs font-bold">Current Plan</span>
                    )}
                  </div>
                  <ul className="space-y-3 text-sm text-soft">
                    {[
                      '1080p 60fps Recording',
                      '15s – 60s Instant Replay Buffer',
                      'Built-in FFmpeg Clip Trimmer',
                      'Community /clips/ & Discord Publishing'
                    ].map(item => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="mt-0.5 text-dim flex-shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-400/70 bg-surface p-6 flex flex-col ">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-2xs font-bold text-cyan-400">HYPEDROP PRO</p>
                      <h3 className="text-xl font-bold text-white">MOST POPULAR</h3>
                    </div>
                    <span className="px-2 py-1 rounded-full bg-amber-300 text-ink text-2xs font-bold">PRO</span>
                  </div>
                  <div className="mb-5">
                    <p className="text-3xl font-bold text-white">
                      {billingCycle === 'yearly' ? '$3.99' : '$4.99'}
                      <span className="text-sm font-medium text-soft"> / mo</span>
                    </p>
                    <p className="text-xs text-dim mt-1">
                      {billingCycle === 'yearly' ? 'Billed $47.88/year · Cancel anytime' : 'Billed monthly · Cancel anytime'}
                    </p>
                  </div>
                  <ul className="space-y-3 text-sm text-soft mb-6">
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
                    className="mt-auto w-full py-3 rounded-xl bg-amber-300 text-ink font-bold hover:brightness-110 transition"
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
