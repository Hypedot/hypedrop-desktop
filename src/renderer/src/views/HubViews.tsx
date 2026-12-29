import React from 'react';
import { Star, Scissors, Share2, Trash2, Sparkles, Search, Gamepad2, Zap, Palette, Wrench, Copy } from 'lucide-react';
import QuestsShop from '../components/QuestsShop';
import AdSlot from '../components/AdSlot';
import StreakWidget from '../components/StreakWidget';

export default function HubViews({ ctx }: { ctx: any }) {
  const {
    activeView,
    setActiveView,
    session,
    isModerator,
    isRecording,
    isGuest,
    isPro,
    openInPublisher,
    hotkeys,
    latestRelease,
    statusMessage,
    errorBanner,
    setErrorBanner,
    successBanner,
    setSuccessBanner,
    setTrimmingClip,
    captureQuality,
    selectCaptureQuality,
    toggleRecording,
    toggleFavorite,
    deleteClip,
    saveReplayBuffer,
    replayEnabled,
    setReplayEnabled,
    replayDurationSec,
    setReplayDurationSec,
    replayBufferedSec,
    filteredClips,
    libraryVisibleClips,
    libraryData,
    libraryFilter,
    setLibraryFilter,
    librarySearch,
    setLibrarySearch,
    librarySort,
    setLibrarySort,
    handleImport,
    ClipThumbnail,
    LibrarySidebar,
    liveTab,
    setLiveTab,
    streamMode,
    setStreamMode,
    featuredGame,
    setFeaturedGame,
    featuredGames,
    detectedGame,
    challengeMilestones,
    challengeFilter,
    setChallengeFilter,
    challengeSearch,
    setChallengeSearch,
    questsShopData,
    questsLoading,
    questAction,
    refreshQuests,
    handleClaimQuest,
    handleRedeemReward,
    openSponsoredOffer,
    profileProgress,
    liveUsername,
    formData,
    setSettingsTab,
    profileTab,
    setProfileTab,
    profileAccent,
    setProfileAccent,
    proPassTimeLeft,
    nameAuraStyle,
    appVersion,
    quickRepair,
    diagnosticReport,
    activitySnapshot,
    totalCaptureSeconds,
    formatDuration,
    setShowProModal,
    openSignIn
  } = ctx;

  return (
    <div className="w-full">
          {activeView === 'capture' && (
            <div className="w-full space-y-6">
              <div className="p-4 rounded-lg bg-gray-900">
                {errorBanner && <div className="bg-red-900 text-white p-2 rounded mb-2">{errorBanner}</div>}
                {successBanner && <div className="bg-emerald-900 text-white p-2 rounded mb-2">{successBanner}</div>}
                <p className="mb-4">Status: {isRecording ? `RECORDING (${hotkeys.record} to stop)` : (statusMessage || `READY (${hotkeys.record} to start)`)}</p>
                <button onClick={toggleRecording} className={isRecording ? "bg-red-600 px-4 py-2 rounded" : "bg-blue-600 px-4 py-2 rounded"}>
                  {isRecording ? `Stop Recording (${hotkeys.record})` : "Start Recording"}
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
                  {filteredClips.map((clip: any) => (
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
                        <button onClick={() => { openInPublisher({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id, publishedUrl: clip.publishedUrl }, clip.title); setActiveView('capture'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors">Studio</button>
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
                    <span>⚡ Save Last {replayDurationSec}s [{hotkeys.replay}]</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeView === 'library' && (
            <div className="w-full flex gap-6">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                  {libraryVisibleClips.map((clip: any) => (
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
                        <button onClick={() => { openInPublisher({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id, publishedUrl: clip.publishedUrl }, clip.title); setActiveView('capture'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5">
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
            <div className="w-full flex gap-6">
              <div className="flex-1 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2D3039] bg-[#12141C] p-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-widest text-cyan-400">HYPEDROP STUDIO</p>
                    <p className="text-xs text-[#A1A4B0]">Start a room or capture a highlight without leaving the directory.</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setActiveView('live'); setLiveTab('broadcast'); setStreamMode('stream'); }} className="rounded-lg bg-[#FF4655] px-3 py-2 text-xs font-bold">Go Live</button>
                    <button onClick={() => { setActiveView('live'); setLiveTab('broadcast'); setStreamMode('watch_together'); }} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold">Watch Together</button>
                    <button onClick={() => { setActiveView('capture'); toggleRecording(); }} className="rounded-lg border border-[#2D3039] bg-[#252832] px-3 py-2 text-xs font-bold">{isRecording ? 'Stop Clip' : 'Record Clip'} <kbd className="ml-1 text-[9px] text-cyan-300">{hotkeys.record}</kbd></button>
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
                    {['ROB RUN', 'Roblox', 'VALORANT', 'Minecraft', 'Counter-Strike 2', 'Fortnite'].map((game: any) => (
                      <button key={game} onClick={() => { setFeaturedGame(game); setActiveView('games'); }} className="px-4 py-2 rounded-full bg-[#1A1C23] border border-[#2D3039] text-xs text-[#A1A4B0] hover:border-cyan-500/50 hover:text-cyan-300 whitespace-nowrap">{game}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-3">Latest Local Clips</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                    {filteredClips.slice(0, 6).map((clip: any) => (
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
                  <button onClick={() => setActiveView('capture')} className="mt-4 w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold">Start Recording [{hotkeys.record}]</button>
                </div>
              </aside>
            </div>
          )}

          {activeView === 'games' && (
            <div className="w-full space-y-6">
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
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {featuredGames.map((game: any) => (
                    <button key={game} onClick={() => setFeaturedGame(game)} className={`p-4 rounded-xl border text-left transition-all ${featuredGame === game ? 'border-cyan-500 bg-cyan-500/10' : 'border-[#2D3039] bg-[#1A1C23] hover:border-cyan-500/40'}`}>
                      <Gamepad2 size={20} className={featuredGame === game ? 'text-cyan-400' : 'text-[#5E626F]'} />
                      <p className="mt-3 text-xs font-semibold">{game}</p>
                      <p className="text-[10px] text-[#5E626F]">{libraryData.clips.filter((c: any) => String(c.title).toLowerCase().includes(game.toLowerCase())).length} local clips</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeView === 'challenges' && (
            <div className="w-full space-y-5">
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
              <div className={`grid gap-4 ${streamMode === 'watch_together' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
                {challengeMilestones
                  .filter((item: any) => !challengeSearch || item.title.toLowerCase().includes(challengeSearch.toLowerCase()))
                  .filter((item: any) => challengeFilter === 'All' || (challengeFilter === 'Completed' ? item.completed : !item.completed))
                  .map((item: any) => (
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
            <div className="w-full">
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
            <div className="w-full space-y-5">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Published Clips</h3>
                  <p className="text-3xl font-black mt-3">{libraryData.clips.filter((c: any) => c.publishedUrl).length}</p>
                  <p className="text-xs text-[#5E626F]">Shared to the HypeDrop Hub</p>
                </div>
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Unlocked Badges</h3>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {challengeMilestones.filter((c: any) => c.completed).map((c: any) => <span key={c.title} className="px-2 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[9px]">{c.title}</span>)}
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
            <div className="w-full grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5">
              <div className="space-y-5">
                <div className="p-5 bg-gradient-to-r from-cyan-500/10 to-[#1A1C23] border border-cyan-500/30 rounded-xl">
                  <p className="text-[10px] font-bold tracking-widest text-cyan-400">WHAT'S NEW</p>
                  <h2 className="text-xl font-bold mt-2">{latestRelease.title}</h2>
                  <p className="text-xs text-[#A1A4B0] mt-2">{latestRelease.highlights.join('. ')}.</p>
                  <p className="text-xs text-[#5E626F] mt-3">Current Version: v{appVersion}</p>
                  <button onClick={async () => { try { await window.electronAPI?.checkForUpdates?.(); } catch (e) { console.error(e); } }} className="mt-4 px-4 py-2 rounded-lg bg-cyan-600 text-xs font-bold">Check for Updates</button>
                </div>
                <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl">
                  <h3 className="text-sm font-semibold">Help & Support</h3>
                  <div className="mt-4 space-y-2">
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">{hotkeys.record} / {hotkeys.replay} hotkeys</summary><p className="text-[11px] text-[#5E626F] mt-2">{hotkeys.record} toggles recording. {hotkeys.replay} saves the instant replay buffer. Change them in Settings → Keybinds.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Auto-game capture</summary><p className="text-[11px] text-[#5E626F] mt-2">Enable it in Settings to match the detected game window before screen fallback.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Local clip storage</summary><p className="text-[11px] text-[#5E626F] mt-2">Captured clips stay in your local library until you publish them.</p></details>
                    <details className="p-3 bg-[#0D0E12] rounded-lg"><summary className="text-xs cursor-pointer">Troubleshooting & FAQ</summary><div className="mt-2 space-y-2 text-[11px] text-[#5E626F]"><p><strong className="text-[#A1A4B0]">Black screen or flickering capture:</strong> select the exact window or display again, then restart the capture source.</p><p><strong className="text-[#A1A4B0]">No audio or quiet mic in clips:</strong> enable System/Game Audio, allow microphone access, and lower any duplicate mic mute.</p><p><strong className="text-[#A1A4B0]">Game window not detected:</strong> open the game before HypeDrop refreshes sources and use Capture Source to pick it explicitly.</p><p><strong className="text-[#A1A4B0]">Where clips are stored:</strong> open Clip Settings → Storage Location. Uninstall keeps Clips and app data by default.</p></div></details>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <a href="https://discord.gg/8EQ28EBR2U" target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-[#252832] text-xs">Community Discord</a>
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

    </div>
  );
}
