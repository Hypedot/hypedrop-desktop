import React from 'react';
import { Radio, Square } from 'lucide-react';
import LiveSetup from './LiveSetup';
import WatchPartyTheater from './WatchPartyTheater';

/** Host-side Watch Together studio: stream title, shared queue, transport and live chat. */
export default function WatchTogetherStudio({ ctx, watchLink }: { ctx: any; watchLink: string }) {
  const {
    liveTitle, setLiveTitle, isBroadcasting, isStartingStream, session,
    setShowLawsModal, endBroadcast, supabase,
    watchUrlInput, setWatchUrlInput, watchQueue, playWatchUrlNow, addWatchQueueItem,
    advanceWatchQueue, watchSourceMode, changeWatchSourceMode, allowViewerLinks,
    setAllowViewerLinks, broadcastPlayback, emitWatchReaction, renderLiveChat,
    hostChatMessages, liveHostChatChannelRef, sendLiveChat, liveUsername,
    livePreviewRef,
  } = ctx;

  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-2xs font-bold uppercase tracking-wide text-violet-300">Watch Together Host Studio</p>
          <input
            value={liveTitle}
            maxLength={100}
            onChange={event => setLiveTitle(event.target.value)}
            placeholder="Stream title"
            aria-label="Stream title"
            className="mt-1 h-10 w-full max-w-md rounded-xl bg-well px-3.5 text-sm font-normal text-chalk"
          />
        </div>
        {isBroadcasting ? (
          <button onClick={endBroadcast} className="btn-signal flex items-center gap-2">
            <Square size={14} fill="currentColor" /> End Watch Together
          </button>
        ) : (
          <button onClick={() => setShowLawsModal(true)} disabled={isStartingStream} className="btn-signal flex items-center gap-2">
            <Radio size={14} /> {isStartingStream ? 'Starting…' : 'Start Watch Together'}
          </button>
        )}
      </div>

      {!isBroadcasting && <LiveSetup ctx={ctx} watchLink={watchLink} wide />}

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
        chat={renderLiveChat(hostChatMessages, () => sendLiveChat(liveHostChatChannelRef.current), 'h-[360px]', session?.user?.id, liveUsername, true)}
      />
    </div>
  );
}
