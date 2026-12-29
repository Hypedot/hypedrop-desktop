import React from 'react';
import { Download, Search } from 'lucide-react';
import ClipCard from '../components/ClipCard';
import AutoClipTray from '../components/AutoClipTray';

const FILTERS = [{ id: 'all', label: 'All' }, { id: 'favorites', label: 'Favorites' }, { id: 'published', label: 'Published' }] as const;

export default function LibraryView({ ctx }: { ctx: any }) {
  const {
    librarySearch, setLibrarySearch, libraryFilter, setLibraryFilter, librarySort, setLibrarySort,
    libraryVisibleClips, libraryData, handleImport, clipActions, setActiveView,
    autoClips, keepAutoClip, discardAutoClip
  } = ctx;
  const { clips, storageUsedMb } = libraryData;
  const used = storageUsedMb >= 1024 ? `${(storageUsedMb / 1024).toFixed(1)} GB` : `${storageUsedMb} MB`;
  const count = (id: string) => id === 'all' ? clips.length : clips.filter((clip: any) => id === 'published' ? clip.publishedUrl : clip.favorite).length;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl">Library</h1>
          <p className="mt-2 text-sm text-soft">{clips.length} {clips.length === 1 ? 'clip' : 'clips'}, {used} on this PC</p>
        </div>
        <button onClick={handleImport} className="btn-glass"><Download size={16} /> Import a video</button>
      </div>

      <div className="mb-8">
        <AutoClipTray clips={autoClips} onKeep={keepAutoClip} onDiscard={discardAutoClip} />
      </div>

      <div className="mb-8 mt-8 flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-well p-1">
          {FILTERS.map(filter => (
            <button
              key={filter.id}
              aria-pressed={libraryFilter === filter.id}
              onClick={() => setLibraryFilter(filter.id)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${libraryFilter === filter.id ? 'bg-iris text-white' : 'text-soft hover:text-chalk'}`}
            >
              {filter.label} <span className="ml-1 opacity-60">{count(filter.id)}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Search clips</span>
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
          <input value={librarySearch} onChange={event => setLibrarySearch(event.target.value)} placeholder="Search clips" className="h-10 w-full rounded-xl bg-well pl-10 pr-3 text-sm" />
        </label>
        <select aria-label="Sort clips" value={librarySort} onChange={event => setLibrarySort(event.target.value)} className="h-10 rounded-xl bg-well px-3 text-sm">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      {libraryVisibleClips.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-3 2xl:grid-cols-4">
          {libraryVisibleClips.map((clip: any) => <ClipCard key={clip.id} clip={clip} {...clipActions(clip)} />)}
        </div>
      ) : (
        <div className="py-24 text-center">
          <p className="display text-2xl">{clips.length ? 'No clips match' : 'Your first clip goes here'}</p>
          <p className="mx-auto mt-2 max-w-[44ch] text-sm text-soft">
            {clips.length ? 'Try another word, or show all clips.' : 'Record a moment, save a replay, or import a video you already have.'}
          </p>
          <button
            onClick={() => { if (clips.length) { setLibrarySearch(''); setLibraryFilter('all'); } else setActiveView('capture'); }}
            className="btn-ice mt-6"
          >
            {clips.length ? 'Show all clips' : 'Open the recorder'}
          </button>
        </div>
      )}
    </div>
  );
}
