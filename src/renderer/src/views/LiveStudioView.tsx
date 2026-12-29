import React from 'react';
import { PreLiveLawsModal, PreFlightChecklist } from '../components/StudioModals';
import BroadcastDock from '../components/BroadcastDock';
import LiveDirectory from '../components/LiveDirectory';
import LiveSetup from '../components/LiveSetup';
import WatchPartyTheater from '../components/WatchPartyTheater';
import FullscreenButton from '../components/FullscreenButton';
import VolumeControl from '../components/VolumeControl';
import FollowControl from '../components/FollowControl';
import ViewerContextMenu from '../components/ViewerContextMenu';
import { UserAnimatedBadge } from '../components/AnimatedIcon';

export default function LiveStudioView({ ctx }: { ctx: any }) {
  const {
    chooseSource, micAvailable, hotkeys, streamMuted, micMuted, toggleStreamMute, toggleMicMute, saveLiveClipSnapshot, setActiveView, audioLevels, setLiveLevel,
    activeView, watchingStream, activeLiveStreams, liveTab, setLiveTab, isBroadcasting, streamMode, setStreamMode, startBroadcast, endBroadcast, isStartingStream, session, liveTitle, setLiveTitle, selectedSource, setSelectedSource, selectedSourceRef, refreshCaptureSources, sources, hotSwapCaptureSource, liveGame, setLiveGame, livePrivacy, setLivePrivacy, livePassword, setLivePassword, streamQuality, setStreamQuality, liveUsername, setSuccessBanner, showLawsModal, setShowLawsModal, showChecklist, setShowChecklist, livePreviewRef, watchUrlInput, setWatchUrlInput, watchQueue, playWatchUrlNow, addWatchQueueItem, advanceWatchQueue, watchSourceMode, changeWatchSourceMode, allowViewerLinks, setAllowViewerLinks, broadcastPlayback, emitWatchReaction, renderLiveChat, hostChatMessages, liveHostChatChannelRef, setHostChatMessages, sendLiveChat, liveWatchVideoRef, watchedStreamMuted, toggleWatchedStreamMute, watchedStreamVolume, changewatchedStreamVolume, leaveWatchingStream, liveChatMessages, liveViewerChannelRef, setLiveChatMessages, follow, openSignIn, openCreatorProfile, joinWatchingStream, unlockedPrivateStream, privateWatchPassword, setPrivateWatchPassword, privateWatchError, unlockPrivateStream, errorBanner, successBanner, broadcastHealth, supabase, isGuest, stopWatching, livePeerRef, liveChatChannelRef, setWatchReaction, watchReaction, submitViewerWatchUrl, watchStream, creatorProfile, setPendingPrivateStream, pendingPrivateStream, postStreamRecording, formatLiveElapsed, isPro, isModerator, formData, setSettingsTab, nameAuraStyle, profileProgress, proPassTimeLeft, profileTab, setProfileTab, profileAccent, setProfileAccent, detectedGame, featuredGame, setFeaturedGame, featuredGames, libraryData, totalCaptureSeconds, setLibrarySearch
  } = ctx;

  const watchLink = `https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(liveUsername || '')}`;

  return (
    <>
          {(activeView === 'live' || (activeView === 'creator' && watchingStream)) && (
            // Kept mounted behind the Creator Profile so the stream keeps playing.
            <div className={activeView === 'live' ? 'w-full space-y-5' : 'hidden'}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="display text-4xl">HypeDrop LIVE</h1>
                  <p className="mt-2 text-sm text-soft">
                    {activeLiveStreams.length === 1 ? '1 stream' : `${activeLiveStreams.length} streams`} right now
                  </p>
                </div>
                {isBroadcasting && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-signal text-ink text-2xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-ink" /> On air
                    </span>
                    <span className="px-3 py-1.5 rounded-full bg-surface border border-line text-2xs font-bold text-cyan-300">
                      {broadcastHealth?.viewers ?? 0} {broadcastHealth?.viewers === 1 ? 'viewer' : 'viewers'}
                    </span>
                    {broadcastHealth && (
                      <span
                        role="status"
                        title={broadcastHealth.detail}
                        className={`px-3 py-1.5 rounded-full border text-2xs font-bold ${
                          broadcastHealth.level === 'smooth' ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                            : broadcastHealth.level === 'waiting' ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300'
                            : broadcastHealth.level === 'lagging' ? 'bg-amber-950/85 border-amber-500 text-amber-300'
                            : 'bg-red-950/90 border-red-500 text-red-300'
                        }`}
                      >
                        {broadcastHealth.label.replace('LIVE • ', '')}
                        <span className="font-normal opacity-80">. {broadcastHealth.detail}</span>
                      </span>
                    )}
                  </div>
                )}
                {!isBroadcasting && (
                  <div className="flex p-1 rounded-xl bg-well">
                    <button
                      onClick={() => setLiveTab('watch')}
                      className={`px-5 py-1.5 rounded-lg text-sm font-medium ${liveTab === 'watch' ? 'bg-iris text-white ' : 'text-soft'}`}
                    >
                      Watch
                    </button>
                    <button
                      onClick={() => setLiveTab('broadcast')}
                      className={`px-5 py-1.5 rounded-lg text-sm font-medium ${liveTab === 'broadcast' ? 'bg-iris text-white' : 'text-soft'}`}
                    >
                      Go live
                    </button>
                  </div>
                )}
              </div>

              {liveTab === 'broadcast' ? (
                <div className="space-y-6 pb-24">
                  {!isBroadcasting && streamMode === 'watch_together' && <LiveSetup ctx={ctx} watchLink={watchLink} wide />}
                  {isBroadcasting && (
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        aria-label="Source"
                        value={selectedSource?.id || ''}
                        onMouseDown={() => void refreshCaptureSources()}
                        onChange={e => {
                          chooseSource(e.target.value);
                          const source = sources.find((s: any) => s.id === e.target.value);
                          if (source) void hotSwapCaptureSource(source);
                        }}
                        className="h-11 min-w-[220px] rounded-xl bg-well px-3 text-sm"
                      >
                        {sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
                      </select>
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(watchLink);
                          setSuccessBanner('Watch link copied!');
                          setTimeout(() => setSuccessBanner(null), 2500);
                        }}
                        className="btn-glass"
                      >
                        Copy watch link
                      </button>
                    </div>
                  )}
                  <div className={streamMode === 'watch_together' ? '' : 'grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] 2xl:gap-12'}>
                    {streamMode === 'watch_together' ? (
                      <WatchPartyTheater
                        queue={watchQueue}
                        currentUrl={watchQueue[0] || ''}
                        sourceMode={watchSourceMode}
                        isHost={true}
                        allowViewerLinks={allowViewerLinks}
                        screenPreview={livePreviewRef}
                        inputUrl={watchUrlInput}
                        onInputUrl={setWatchUrlInput}
                        onPlayNow={playWatchUrlNow}
                        onAdd={addWatchQueueItem}
                        onAdvance={advanceWatchQueue}
                        onSourceMode={changeWatchSourceMode}
                        onPlayback={(action, currentTime, playbackRate) => broadcastPlayback(action, watchQueue[0] || '', currentTime, playbackRate)}
                        onReaction={emitWatchReaction}
                        onAllowViewerLinks={value => {
                          setAllowViewerLinks(value);
                          if (isBroadcasting) void supabase.from('live_streams').update({ allow_viewer_links: value }).eq('user_id', session?.user?.id);
                        }}
                        chat={isBroadcasting ? renderLiveChat(hostChatMessages, () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages), 'h-[360px]', session?.user?.id, liveUsername, true) : <div />}
                      />
                    ) : (
                      <div className="relative aspect-video w-full overflow-hidden rounded-3xl bg-well">
                        {!isBroadcasting && selectedSource?.thumbnail && <img src={selectedSource.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />}
                        <video ref={livePreviewRef} autoPlay muted playsInline className="relative h-full w-full object-cover" />
                        {!isBroadcasting && (
                          <div className="absolute inset-0 grid place-content-center px-8 text-center">
                            <p className="display text-2xl">{selectedSource?.name || 'Choose what to stream'}</p>
                            <p className="mt-2 text-sm text-soft">Your picture appears here when you go live.</p>
                          </div>
                        )}
                      </div>
                    )}
                    {streamMode !== 'watch_together' && (
                      <div className="space-y-5">
                        {isBroadcasting
                          ? renderLiveChat(hostChatMessages, () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages), 'h-[460px]', session?.user?.id, liveUsername, true)
                          : <LiveSetup ctx={ctx} watchLink={watchLink} wide={false} />}
                        {showChecklist && (
                          <PreFlightChecklist hasSource={!!selectedSource} isLive={isBroadcasting} micLive={micAvailable} onClose={() => setShowChecklist(false)} />
                        )}
                      </div>
                    )}
                  </div>

                  {isBroadcasting && (
                    <div className="sticky bottom-4 z-40 mt-6 h-16">
                      <BroadcastDock
                        isBroadcasting={isBroadcasting}
                        streamMuted={streamMuted}
                        micMuted={micMuted}
                        streamLevel={audioLevels.game}
                        micLevel={audioLevels.microphone}
                        onStreamLevel={level => setLiveLevel('game', level)}
                        onMicLevel={level => setLiveLevel('microphone', level)}
                        clipKey={hotkeys.record}
                        onGoLive={() => setShowLawsModal(true)}
                        onEndStream={endBroadcast}
                        onToggleStreamMute={toggleStreamMute}
                        onToggleMicMute={toggleMicMute}
                        onToggleChecklist={() => setShowChecklist((shown: boolean) => !shown)}
                        onSaveClip={saveLiveClipSnapshot}
                        onOpenSettings={() => setActiveView('settings')}
                      />
                    </div>
                  )}

                  <PreLiveLawsModal
                    isOpen={showLawsModal}
                    onClose={() => setShowLawsModal(false)}
                    onConfirm={() => {
                      setShowLawsModal(false);
                      startBroadcast();
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-5">
                  {watchingStream ? (
                    <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-5">
                      <div className="space-y-3">
                        <div data-player className="aspect-video bg-black rounded-2xl border border-line overflow-hidden relative [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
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
                              className="max-w-[220px] truncate px-3 py-1 rounded-full bg-black/70 hover:bg-black border border-white/20 text-2xs font-bold"
                            >
                              <span className="inline-flex items-center gap-1" style={watchingStream.name_aura_enabled ? { color: watchingStream.name_aura_color, textShadow: `0 0 8px ${watchingStream.name_aura_color}` } : undefined}><UserAnimatedBadge icon={watchingStream.active_icon} size={13} />@{watchingStream.username}</span>
                            </button>
                            <span className="px-3 py-1 rounded-full bg-signal text-ink text-2xs font-bold">Live</span>
                          </div>
                          {watchedStreamMuted && (
                            <div className="absolute bottom-4 left-4 px-3 py-1 rounded-full bg-black/70 text-2xs font-bold text-amber-300">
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
                            <p className="flex items-center gap-1.5 text-xs text-dim"><UserAnimatedBadge icon={watchingStream.active_icon} size={13} />{watchingStream.username} · {watchingStream.game}</p>
                          </div>
                          <FollowControl
                            key={watchingStream.user_id}
                            follow={follow}
                            signedIn={!!session?.user}
                            isOwn={watchingStream.user_id === session?.user?.id}
                            onSignIn={openSignIn}
                          />
                          <button onClick={stopWatching} className="px-3 py-1.5 rounded-lg bg-raised text-xs">Close player</button>
                        </div>
                      </div>
                      <div className="w-[300px] flex flex-col gap-3">
                        {watchingStream.stream_mode === 'watch_together' && (
                          <div className="rounded-xl border border-line bg-panel p-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-bold">Playlist Queue</h3>
                              <span className={`text-2xs ${watchingStream.allow_viewer_links === false ? 'text-dim' : 'text-emerald-300'}`}>{watchingStream.allow_viewer_links === false ? 'Host only' : 'Viewers can add'}</span>
                            </div>
                            <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                              {(watchingStream.watch_queue || []).map((url: string, index: number) => <p key={`${url}-${index}`} className="truncate rounded bg-well px-2 py-1 text-2xs text-soft">{index + 1}. {url}</p>)}
                            </div>
                            {watchingStream.allow_viewer_links !== false && (
                              <div className="mt-2 flex gap-1.5">
                                <input value={watchUrlInput} onChange={e => setWatchUrlInput(e.target.value)} placeholder="Add a link..." className="min-w-0 flex-1 rounded-lg border border-line bg-deep px-2 py-1.5 text-2xs" />
                                <button onClick={() => submitViewerWatchUrl(watchUrlInput)} className="rounded-lg bg-party px-2 text-2xs font-bold">Add</button>
                              </div>
                            )}
                            <div className="mt-2 flex gap-1">{['😂', '🔥', '💀', '👏', '🍿'].map(emoji => <button key={emoji} onClick={() => { void liveViewerChannelRef.current?.send({ type: 'broadcast', event: 'watch-reaction', payload: { emoji } }); setWatchReaction(emoji); window.setTimeout(() => setWatchReaction(null), 1800); }} className="rounded-full bg-raised p-1.5 text-sm">{emoji}</button>)}</div>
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
                      <LiveDirectory streams={activeLiveStreams} onWatch={watchStream} onGoLive={() => setLiveTab('broadcast')} />
                    </>
                  )}
                </div>
              )}
            </div>
          )}
    </>
  );
}