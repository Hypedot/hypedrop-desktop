import React from 'react';
import LivingName from '../brand/LivingName';
import { UserAnimatedBadge } from './AnimatedIcon';

/** Everyone who is live. Each stream is known by its title, since no preview picture exists yet. */
export default function LiveDirectory({ streams, onWatch, onGoLive }: { streams: any[]; onWatch: (stream: any) => void; onGoLive: () => void }) {
  if (!streams.length) {
    return (
      <div className="pb-16 text-center">
        <LivingName mood="live" className="melt mx-auto h-[300px] w-full max-w-[920px]" />
        <p className="display text-3xl">Nobody is live yet</p>
        <p className="mx-auto mt-3 max-w-[44ch] text-soft">Start a stream and be the first one people see here.</p>
        <button onClick={onGoLive} className="btn-signal mt-7 px-8">Set up a stream</button>
      </div>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {streams.map(stream => {
        const party = stream.stream_mode === 'watch_together';
        return (
          <button key={stream.user_id} onClick={() => onWatch(stream)} className="glass group flex min-h-[250px] flex-col p-6 text-left">
            <span className="flex w-full items-center justify-between text-sm">
              <span className={`flex items-center gap-2 font-semibold ${party ? 'text-cyan-300' : 'text-red-400'}`}>
                <span className="h-2 w-2 rounded-full bg-current" /> {party ? 'Watch party' : 'Live'}
              </span>
              <span className="text-soft">{stream.viewer_count || 0} watching</span>
            </span>
            <span className="display mt-6 line-clamp-3 text-[28px]">{stream.title || 'Live gameplay'}</span>
            <span className="mt-auto flex w-full items-center gap-3 pt-6">
              <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-lift font-semibold uppercase">{stream.username?.[0]}</span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1 truncate text-sm font-semibold" style={stream.name_aura_enabled ? { color: stream.name_aura_color || undefined } : undefined}><UserAnimatedBadge icon={stream.active_icon} size={14} />{stream.username}</span>
                <span className="block truncate text-xs text-soft">{stream.game || 'Gaming'}, {stream.quality}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
