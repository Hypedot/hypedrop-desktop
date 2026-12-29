import React from 'react';
import { Radio } from 'lucide-react';
import { GuestStreamWelcome, PreLiveLawsModal, PreFlightChecklist } from '../components/StudioModals';
import BroadcastDock from '../components/BroadcastDock';
import WatchPartyTheater from '../components/WatchPartyTheater';
import FullscreenButton from '../components/FullscreenButton';
import VolumeControl from '../components/VolumeControl';
import FollowControl from '../components/FollowControl';
import ViewerContextMenu from '../components/ViewerContextMenu';

export default function LiveStudioView({ ctx }: { ctx: any }) {
  const {
    micAvailable, hotkeys, streamMuted, micMuted, toggleStreamMute, toggleMicMute, saveLiveClipSnapshot, setActiveView, audioLevels, setLiveLevel,
    activeView, watchingStream, activeLiveStreams, liveTab, setLiveTab, isBroadcasting, streamMode, setStreamMode, startBroadcast, endBroadcast, isStartingStream, session, liveTitle, setLiveTitle, selectedSource, setSelectedSource, selectedSourceRef, refreshCaptureSources, sources, hotSwapCaptureSource, liveGame, setLiveGame, livePrivacy, setLivePrivacy, livePassword, setLivePassword, streamQuality, setStreamQuality, liveUsername, setSuccessBanner, showLawsModal, setShowLawsModal, showChecklist, setShowChecklist, livePreviewRef, watchUrlInput, setWatchUrlInput, watchQueue, playWatchUrlNow, addWatchQueueItem, advanceWatchQueue, watchSourceMode, changeWatchSourceMode, allowViewerLinks, setAllowViewerLinks, broadcastPlayback, emitWatchReaction, renderLiveChat, hostChatMessages, liveHostChatChannelRef, setHostChatMessages, sendLiveChat, liveWatchVideoRef, watchedStreamMuted, toggleWatchedStreamMute, watchedStreamVolume, changewatchedStreamVolume, leaveWatchingStream, liveChatMessages, liveViewerChannelRef, setLiveChatMessages, follow, openSignIn, openCreatorProfile, joinWatchingStream, unlockedPrivateStream, privateWatchPassword, setPrivateWatchPassword, privateWatchError, unlockPrivateStream, errorBanner, successBanner, broadcastHealth, supabase, isGuest, stopWatching, livePeerRef, liveChatChannelRef, setWatchReaction, watchReaction, submitViewerWatchUrl, watchStream, creatorProfile, setPendingPrivateStream, pendingPrivateStream, postStreamRecording, formatLiveElapsed, isPro, isModerator, formData, setSettingsTab, nameAuraStyle, profileProgress, proPassTimeLeft, profileTab, setProfileTab, profileAccent, setProfileAccent, detectedGame, featuredGame, setFeaturedGame, featuredGames, libraryData, totalCaptureSeconds, setLibrarySearch
  } = ctx;

  const watchLink = `https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(liveUsername || '')}`;

  return (
    <>
          {(activeView === 'live' || (activeView === 'creator' && watchingStream)) && (
            // Kept mounted behind the Creator Profile so the stream keeps playing.
            <div className={activeView === 'live' ? 'w-full space-y-5' : 'hidden'}>
              {errorBanner && <div className="bg-red-900/80 text-white p-3 rounded-lg">{errorBanner}</div>}
              {successBanner && <div className="bg-emerald-900/80 text-white p-3 rounded-lg">{successBanner}</div>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <Radio size={22} className="text-[#FF4655]" />
                    <h2 className="text-xl font-bold">HypeDrop LIVE</h2>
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
                <div className="space-y-4 pb-20">
                  {!session && <GuestStreamWelcome />}

                  <div className="bg-[#080a0f] border border-[#2D3039] rounded-xl p-3 flex flex-wrap items-center gap-3">
                    <input
                      value={liveTitle}
                      onChange={e => setLiveTitle(e.target.value)}
                      placeholder="Stream Title"
                      className="flex-1 min-w-[180px] bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs text-white"
                    />
                    <select
                      value={selectedSource?.id || ''}
                      onMouseDown={() => void refreshCaptureSources()}
                      onFocus={() => void refreshCaptureSources()}
                      onChange={e => {
                        const source = sources.find((s: any) => s.id === e.target.value);
                        if (source) {
                          setSelectedSource(source);
                          selectedSourceRef.current = source;
                          window.electronAPI.setCaptureSource(source.id);
                          if (isBroadcasting) void hotSwapCaptureSource(source);
                        }
                      }}
                      className="bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs text-white"
                    >
                      {sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
                    </select>
                    <div className="flex items-center gap-1 p-1 bg-[#0D0E12] border border-[#2D3039] rounded-lg">
                      {([
                        ['stream', 'Gameplay / Screen'],
                        ['watch_together', 'Watch Together']
                      ] as const).map(([mode, label]) => (
                        <button
                          key={mode}
                          onClick={() => setStreamMode(mode)}
                          disabled={isBroadcasting}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold disabled:opacity-50 ${streamMode === mode ? 'bg-cyan-600 text-white' : 'text-[#A1A4B0]'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <input
                      value={liveGame}
                      onChange={e => setLiveGame(e.target.value)}
                      placeholder="Game (e.g. ROB RUN)"
                      className="w-36 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-3 py-2 text-xs text-white"
                    />
                    <select
                      value={livePrivacy}
                      onChange={e => setLivePrivacy(e.target.value as 'public' | 'private')}
                      disabled={isBroadcasting}
                      className="bg-[#0D0E12] border border-[#2D3039] rounded-lg px-2.5 py-2 text-xs text-white"
                    >
                      <option value="public">Public</option>
                      <option value="private">Private</option>
                    </select>
                    {livePrivacy === 'private' && (
                      <input
                        type="password"
                        value={livePassword}
                        onChange={e => setLivePassword(e.target.value)}
                        disabled={isBroadcasting}
                        placeholder="Password"
                        className="w-28 bg-[#0D0E12] border border-[#2D3039] rounded-lg px-2.5 py-2 text-xs text-white"
                      />
                    )}
                    <div className="flex items-center gap-1">
                      {(['720p', '1080p', '1440p'] as const).map(q => (
                        <button
                          key={q}
                          onClick={() => setStreamQuality(q)}
                          disabled={isBroadcasting}
                          className={`px-2.5 py-1.5 rounded text-[11px] font-bold disabled:opacity-50 ${streamQuality === q ? 'bg-cyan-600 text-white' : 'bg-[#0D0E12] text-[#A1A4B0] border border-[#2D3039]'}`}
                        >
                          {q === '720p' ? '720p Free' : `${q} PRO`}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        const link = watchLink;
                        navigator.clipboard.writeText(link);
                        setSuccessBanner('Watch link copied!');
                        setTimeout(() => setSuccessBanner(null), 2500);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-[#1A1C23] hover:bg-[#252832] text-[11px] font-semibold"
                    >
                      Copy Link
                    </button>
                    <button
                      onClick={() => window.electronAPI.openExternal?.(watchLink)}
                      className="px-2.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-[11px] font-semibold"
                    >
                      Open Link
                    </button>
                    {!isBroadcasting ? (
                      <button
                        onClick={() => setShowLawsModal(true)}
                        disabled={isStartingStream}
                        className="ml-auto px-5 py-2 rounded-lg bg-gradient-to-r from-[#FF4655] to-amber-400 text-white text-xs font-black"
                      >
                        {isStartingStream ? 'Starting...' : 'Go LIVE'}
                      </button>
                    ) : (
                      <button
                        onClick={endBroadcast}
                        className="ml-auto px-4 py-2 rounded-lg bg-[#FF4655] hover:bg-[#FF4655]/80 text-white text-xs font-bold"
                      >
                        End Stream
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col xl:flex-row gap-4 items-start">
                    {showChecklist && (
                      <div className="w-full xl:w-64 shrink-0">
                        <PreFlightChecklist hasSource={!!selectedSource} isLive={isBroadcasting} micLive={micAvailable} onClose={() => setShowChecklist(false)} />
                      </div>
                    )}

                    <div className="flex-1 w-full bg-[#090d16] border border-[#2D3039] rounded-2xl overflow-hidden">
                      <div className="aspect-video w-full flex items-center justify-center bg-black relative">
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
                          <video ref={livePreviewRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                        )}
                      </div>
                    </div>

                    <div className="w-full xl:w-80 shrink-0">
                      {isBroadcasting && streamMode !== 'watch_together' ? (
                        renderLiveChat(
                          hostChatMessages,
                          () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages),
                          'h-[420px]',
                          session?.user?.id,
                          liveUsername,
                          true
                        )
                      ) : (
                        <div className="p-4 bg-[#080a0f] border border-[#2D3039] rounded-2xl text-xs text-[#5E626F]">
                          Live Chat activates automatically when you go LIVE.
                        </div>
                      )}
                    </div>
                  </div>

                  {isBroadcasting && (
                    <div className="fixed bottom-0 left-16 right-0 h-16 z-40">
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
                          {activeLiveStreams.map((stream: any) => (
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
                          <p className="text-xs text-[#5E626F] mt-2">Be the first creator to broadcast to HypeDrop LIVE.</p>
                          <button onClick={() => setLiveTab('broadcast')} className="mt-5 px-5 py-2.5 rounded-lg bg-[#FF4655] text-xs font-bold">Be the First to Go Live</button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
    </>
  );
}