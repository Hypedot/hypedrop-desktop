import { WEBSITE } from '../../../shared/serverNames';
import React from 'react';
import { ExternalLink, Radio, Scissors, UploadCloud, Users } from 'lucide-react';
import AdSlot from '../components/AdSlot';
import ClipCard, { clipLength } from '../components/ClipCard';
import ClipThumbnail from '../components/ClipThumbnail';
import Highlights from '../components/Highlights';
import { LevelMedal } from '../components/Medal';
import StreakWidget from '../components/StreakWidget';

const GAMES = ['ROB RUN', 'Roblox', 'VALORANT', 'Minecraft', 'Counter-Strike 2', 'Fortnite'];

export default function DiscoverView({ ctx }: { ctx: any }) {
  const {
    filteredClips, clipActions, activeLiveStreams, watchStream, setActiveView, setLiveTab, setStreamMode, setFeaturedGame,
    isPro, setShowProModal, activitySnapshot, profileProgress, libraryData, totalCaptureSeconds, formatDuration, hotkeys, session, openSignIn
  } = ctx;
  const [latest, ...rest] = filteredClips;
  const goLive = (mode: string) => { setActiveView('live'); setLiveTab('broadcast'); setStreamMode(mode); };
  const xp = profileProgress.xp % 250;

  return (
    <div className="w-full space-y-12">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.6fr)_minmax(270px,1fr)] xl:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)] 2xl:gap-10">
        <section className="cut relative aspect-video overflow-hidden bg-well" style={{ '--cut': '30px' } as React.CSSProperties}>
          {latest ? (
            <>
              <ClipThumbnail filePath={latest.filePath} />
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-7 pt-28" style={{ background: 'linear-gradient(transparent, rgba(2,5,20,.9))' }}>
                <div className="min-w-0">
                  <p className="text-sm text-soft">Your latest clip, {clipLength(latest.durationSec)}</p>
                  <h1 className="display mt-1 max-w-[20ch] text-3xl 2xl:text-[42px]">{latest.title || 'Untitled clip'}</h1>
                </div>
                <div className="flex gap-2">
                  <button onClick={clipActions(latest).onTrim} className="btn-glass"><Scissors size={16} /> Trim</button>
                  <button onClick={clipActions(latest).onOpen} className="btn-ice"><UploadCloud size={16} /> {latest.publishedUrl ? 'Open' : 'Publish'}</button>
                </div>
              </div>
            </>
          ) : (
            <div className="grid h-full place-content-center px-8 text-center">
              <h1 className="display text-4xl">Keep the moment</h1>
              <p className="mx-auto mt-3 max-w-[40ch] text-soft">Press {hotkeys.record} in any game to record, or {hotkeys.replay} to save what just happened.</p>
              <button onClick={() => setActiveView('capture')} className="btn-ice mx-auto mt-6">Open the recorder</button>
            </div>
          )}
        </section>

        <section className="flex flex-col">
          <h2 className="display text-xl">Live now</h2>
          <div className="mt-3 flex-1 space-y-1">
            {activeLiveStreams.slice(0, 4).map((stream: any) => (
              <button
                key={stream.user_id}
                onClick={() => { setActiveView('live'); setLiveTab('watch'); void watchStream(stream); }}
                className="-mx-3 flex w-[calc(100%+24px)] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface"
              >
                <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-raised font-semibold uppercase">{stream.username?.[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{stream.title || 'Live gameplay'}</span>
                  <span className="block truncate text-xs text-soft">{stream.username} playing {stream.game || 'a game'}</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-soft"><Users size={13} aria-label="viewers" /> {stream.viewer_count || 0}</span>
              </button>
            ))}
            {!activeLiveStreams.length && <p className="text-sm text-soft">Nobody is live right now. Start a stream and be the first one people see.</p>}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button onClick={() => goLive('stream')} className="btn-ice"><Radio size={16} /> Go live</button>
            <button onClick={() => goLive('watch_together')} className="btn-glass">Watch together</button>
          </div>
        </section>
      </div>

      {rest.length > 0 && (
        <section>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="display text-xl">Recent clips</h2>
            <button onClick={() => setActiveView('library')} className="text-sm font-medium text-cyan-300 hover:text-chalk">Open library</button>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
            {rest.slice(0, 4).map((clip: any) => <ClipCard key={clip.id} clip={clip} {...clipActions(clip)} />)}
          </div>
        </section>
      )}

      <Highlights signedIn={!!session?.user} onSignIn={openSignIn} />

      <section className="glass grid gap-8 p-7 md:grid-cols-3">
        <StreakWidget activity={activitySnapshot} />
        <div>
          <h3 className="text-sm font-medium text-soft">Level</h3>
          <button onClick={() => setActiveView('challenges')} aria-label={`Level ${profileProgress.level}. Open your medals`} className="-my-1 mt-1 block h-[68px] w-[68px]"><LevelMedal level={profileProgress.level} /></button>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-beam" style={{ width: `${(xp / 250) * 100}%` }} /></div>
          <p className="mt-2 text-xs text-soft">{250 - xp} XP to the next level, <span className="text-amber-300">{profileProgress.volts} Volts</span></p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-soft">Clips kept</h3>
          <p className="numerals mt-3 text-5xl">{libraryData.clips.length}</p>
          <p className="mt-4 text-xs text-soft">{formatDuration(totalCaptureSeconds)} of play saved</p>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="display text-xl">Browse by game</h2>
          <a href={`${WEBSITE}/clips/`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-medium text-cyan-300 hover:text-chalk">Web clip hub <ExternalLink size={14} /></a>
        </div>
        <div className="flex flex-wrap gap-2">
          {GAMES.map(game => (
            <button key={game} onClick={() => { setFeaturedGame(game); setActiveView('games'); }} className="slant bg-surface px-7 py-3 text-sm font-medium transition-colors hover:bg-raised">{game}</button>
          ))}
        </div>
      </section>

      {!isPro && <AdSlot variant="top" onRemoveAds={() => setShowProModal(true)} />}
    </div>
  );
}
