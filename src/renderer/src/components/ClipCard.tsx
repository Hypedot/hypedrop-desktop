import React from 'react';
import { Link2, Scissors, Smartphone, Trash2, UploadCloud } from 'lucide-react';
import ClipThumbnail from './ClipThumbnail';
import AnimatedIcon from './AnimatedIcon';

type Props = {
  clip: any;
  onOpen: () => void;
  onFavorite: () => void;
  onTrim: () => void;
  onHypeTrim?: () => void;
  onDelete: () => void;
  onCopyLink: () => void;
};

export const clipLength = (seconds: number) => `${Math.floor((seconds || 0) / 60)}:${String(Math.floor((seconds || 0) % 60)).padStart(2, '0')}`;

const action = 'rounded-lg p-2 text-soft transition-colors hover:bg-raised hover:text-chalk';

export default function ClipCard({ clip, onOpen, onFavorite, onTrim, onHypeTrim, onDelete, onCopyLink }: Props) {
  const title = clip.title || 'Untitled clip';
  const marks = clip.markers?.length || 0;
  return (
    <article className="group min-w-0">
      <div className="relative">
        <button onClick={onOpen} aria-label={`Open ${title}`} className="block aspect-video w-full overflow-hidden rounded-2xl bg-well">
          <ClipThumbnail filePath={clip.filePath} />
        </button>
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-black/60 px-2 py-0.5 text-xs font-semibold">{clipLength(clip.durationSec)}</span>
        {marks > 0 && <span className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-amber-300 px-2 py-0.5 text-xs font-bold text-ink">{marks} {marks === 1 ? 'moment' : 'moments'}</span>}
        <button
          onClick={onFavorite}
          aria-pressed={!!clip.favorite}
          aria-label={clip.favorite ? 'Remove from favorites' : 'Add to favorites'}
          className={`absolute right-2.5 top-2.5 rounded-lg bg-black/50 p-2 transition-opacity focus-visible:opacity-100 ${clip.favorite ? 'text-amber-300' : 'text-chalk opacity-0 group-hover:opacity-100'}`}
        >
          <AnimatedIcon icon="star" size={15} interaction="click-replay" />
        </button>
      </div>
      <h3 className="mt-3 truncate text-[15px] font-semibold">{title}</h3>
      <div className="mt-0.5 flex h-9 items-center justify-between gap-2">
        <p className="truncate text-xs text-dim">
          {new Date(clip.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          {clip.publishedUrl && <span className="ml-2 text-cyan-300">Published</span>}
        </p>
        <div className="-mr-2 flex opacity-60 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {clip.publishedUrl
            ? <button onClick={onCopyLink} title="Copy link" aria-label="Copy link" className={action}><Link2 size={16} /></button>
            : <button onClick={onOpen} title="Preview and publish" aria-label="Preview and publish" className={action}><UploadCloud size={16} /></button>}
          <button onClick={onTrim} title={marks ? 'Open Highlight Studio' : 'Trim'} aria-label={marks ? 'Open Highlight Studio' : 'Trim'} className={action}><Scissors size={16} /></button>
          {onHypeTrim && <button onClick={onHypeTrim} title="HypeTrim 9:16" aria-label="HypeTrim 9:16" className={action}><Smartphone size={16} /></button>}
          <button onClick={onDelete} title="Delete" aria-label="Delete" className={`${action} hover:text-red-300`}><Trash2 size={16} /></button>
        </div>
      </div>
    </article>
  );
}
