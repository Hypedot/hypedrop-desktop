import React from 'react';
import { Check, Trash2, Zap } from 'lucide-react';
import { clipLength } from './ClipCard';

/**
 * "Session Auto-Clips" review tray: clips the audio spike detector saved on its own.
 * Keep promotes one into the permanent library; Discard deletes the file.
 */
export default function AutoClipTray({ clips, onKeep, onDiscard }: {
  clips: any[];
  onKeep: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  if (!clips?.length) return null;
  return (
    <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Zap size={16} className="text-amber-300" />
          <h2 className="display text-lg">Session Auto-Clips</h2>
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-2xs font-bold text-amber-300">{clips.length} to review</span>
        </div>
        <p className="text-2xs text-soft">Caught by audio spike detection — keep the good ones.</p>
      </div>
      <ul className="space-y-2">
        {clips.map((clip: any) => (
          <li key={clip.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-well border border-line px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{clip.title || 'Auto-Clip'}</p>
              <p className="text-2xs text-dim">
                {clipLength(clip.durationSec)} · {clip.createdAt ? new Date(clip.createdAt).toLocaleTimeString() : ''}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onDiscard(clip.id)}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-soft hover:text-white"
              >
                <Trash2 size={13} /> Discard
              </button>
              <button
                onClick={() => onKeep(clip.id)}
                className="flex items-center gap-1.5 rounded-lg bg-ice px-3 py-1.5 text-xs font-bold text-ink hover:bg-white"
              >
                <Check size={13} /> Keep
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
