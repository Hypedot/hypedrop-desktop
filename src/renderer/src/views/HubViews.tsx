import React from 'react';
import { Star, Scissors, Share2, Trash2, Sparkles } from 'lucide-react';
import CommunityFeed from '../components/CommunityFeed';

export default function HubViews({ ctx }: { ctx: any }) {
  const {
    activeView,
    setActiveView,
    session,
    isModerator,
    isRecording,
    setCompressedVideo,
    statusMessage,
    errorBanner,
    setErrorBanner,
    successBanner,
    setSuccessBanner,
    setTrimmingClip,
    isPro,
    setShowProModal,
    captureQuality,
    replayEnabled,
    setReplayEnabled,
    replayDurationSec,
    setReplayDurationSec,
    replayBufferedSec,
    isGuest,
    libraryData,
    libraryFilter,
    setLibraryFilter
  } = ctx;

  return (
    <div className="w-full max-w-6xl mx-auto">
          {activeView === 'studio' && (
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
                        <button onClick={() => { setCompressedVideo({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id }); setActiveView('studio'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors">Studio</button>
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
                <div className="grid grid-cols-3 gap-4">
                  {filteredClips.map(clip => (
                    <div key={clip.id} className="h-full min-w-0 bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden p-3 flex flex-col gap-2">
                      <div className="aspect-video bg-black rounded-lg overflow-hidden relative group">
                        <ClipThumbnail filePath={clip.filePath} />
                        <button onClick={() => toggleFavorite(clip.id)} className={`absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 backdrop-blur-sm transition-colors ${clip.favorite ? 'text-yellow-400' : 'text-white/60 hover:text-white'}`}>
                          <Star size={16} fill={clip.favorite ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm truncate text-white whitespace-nowrap">{clip.title || 'Untitled Clip'}</h3>
                        <p className="text-[11px] text-[#5E626F]">{new Date(clip.createdAt).toLocaleDateString()}</p>
                      </div>
                      <div className="flex items-center gap-2 mt-auto pt-2 border-t border-[#2D3039]">
                        <button onClick={() => setTrimmingClip(clip)} className="p-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-cyan-400 transition-colors" title="Trim Clip">
                          <Scissors size={16} />
                        </button>
                        <button onClick={() => { setCompressedVideo({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id }); setActiveView('studio'); }} className="flex-1 py-1.5 bg-[#252832] hover:bg-[#2D3039] rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5">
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

          {(activeView === 'community' || activeView === 'discover') && (
            <CommunityFeed session={session} isModerator={isModerator} />
          )}
    </div>
  );
}
