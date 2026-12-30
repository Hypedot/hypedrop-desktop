import React from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { Segmented } from './Controls';

const MODES = [{ value: 'stream', label: 'Game or screen' }, { value: 'watch_together', label: 'Watch together' }] as const;
const QUALITIES = [{ value: '720p', label: '720p' }, { value: '1080p', label: '1080p', pro: true }, { value: '1440p', label: '1440p', pro: true }] as const;
const PRIVACY = [{ value: 'public', label: 'Everyone' }, { value: 'private', label: 'With password' }] as const;

const field = 'mt-2 h-11 w-full rounded-xl bg-well px-3.5 text-sm font-normal text-chalk';

/** Everything a stream needs before it starts. `wide` lays it out across the page. */
export default function LiveSetup({ ctx, watchLink, wide }: { ctx: any; watchLink: string; wide: boolean }) {
  const {
    liveTitle, setLiveTitle, liveGame, setLiveGame, sources, selectedSource, chooseSource, refreshCaptureSources, streamMode, setStreamMode,
    streamQuality, setStreamQuality, livePrivacy, setLivePrivacy, livePassword, setLivePassword, isPro, isStartingStream, setShowLawsModal,
    session, openSignIn, setSuccessBanner
  } = ctx;
  const copyLink = () => {
    void navigator.clipboard.writeText(watchLink);
    setSuccessBanner('Watch link copied!');
    setTimeout(() => setSuccessBanner(null), 2500);
  };

  return (
    <div className={wide ? 'glass grid gap-5 p-6 md:grid-cols-2 xl:grid-cols-3' : 'flex flex-col gap-5'}>
      <label className="block text-sm font-medium">
        Title
        <input value={liveTitle} maxLength={100} onChange={event => setLiveTitle(event.target.value)} className={field} />
      </label>
      <label className="block text-sm font-medium">
        Game
        <input value={liveGame} maxLength={60} onChange={event => setLiveGame(event.target.value)} className={field} />
      </label>
      {streamMode !== 'watch_together' && (
        <label className="block text-sm font-medium">
          Source
          <select value={selectedSource?.id || ''} onMouseDown={() => void refreshCaptureSources()} onChange={event => chooseSource(event.target.value)} className={field}>
            {sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
          </select>
        </label>
      )}
      <div>
        <p className="mb-2 text-sm font-medium">Type</p>
        <Segmented label="Stream type" options={MODES} value={streamMode} onChange={setStreamMode} isPro={isPro} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Quality</p>
        <Segmented label="Stream quality" options={QUALITIES} value={streamQuality} onChange={setStreamQuality} isPro={isPro} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Who can watch</p>
        <Segmented label="Who can watch" options={PRIVACY} value={livePrivacy} onChange={setLivePrivacy} isPro={isPro} />
        {livePrivacy === 'private' && (
          <input type="password" aria-label="Stream password" placeholder="Password for viewers" value={livePassword} onChange={event => setLivePassword(event.target.value)} className={field} />
        )}
      </div>
      <div className={`flex gap-2 ${wide ? 'md:col-span-2 xl:col-span-3 xl:justify-end' : 'pt-1'}`}>
        {session ? (
          <>
            <button onClick={() => setShowLawsModal(true)} disabled={isStartingStream} className={`btn-signal h-12 text-base ${wide ? 'px-10 xl:order-last' : 'flex-1'}`}>
              {isStartingStream ? 'Starting…' : 'Go live'}
            </button>
            <button onClick={copyLink} title="Copy watch link" aria-label="Copy watch link" className="btn-glass h-12"><Copy size={17} /></button>
            <button onClick={() => window.electronAPI.openExternal?.(watchLink)} title="Open watch page" aria-label="Open watch page" className="btn-glass h-12"><ExternalLink size={17} /></button>
          </>
        ) : <button onClick={openSignIn} className="btn-ice h-12 flex-1 text-base">Sign in to go live</button>}
      </div>
    </div>
  );
}
