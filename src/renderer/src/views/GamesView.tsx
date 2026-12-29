import React from 'react';

export default function GamesView({ ctx }: { ctx: any }) {
  const { featuredGame, setFeaturedGame, featuredGames, detectedGame, setActiveView, setLibrarySearch, libraryData } = ctx;
  const any = featuredGame === 'ANY GAME';
  const clipCount = (game: string) => libraryData.clips.filter((clip: any) => String(clip.title).toLowerCase().includes(game.toLowerCase())).length;
  const count = any ? libraryData.clips.length : clipCount(featuredGame);

  return (
    <div className="w-full">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <h1 className="sr-only">Games</h1>
          <ul>
            {featuredGames.map((game: string) => {
              const active = game === featuredGame;
              return (
                <li key={game}>
                  <button
                    onClick={() => setFeaturedGame(game)}
                    aria-pressed={active}
                    className={`display block w-full py-1.5 text-left text-[34px] transition-colors 2xl:text-[44px] ${active ? 'text-chalk' : 'text-chalk/50 hover:text-chalk/80'}`}
                  >
                    {game === 'ANY GAME' ? 'Any game' : game}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <aside className="glass h-fit p-7 lg:sticky lg:top-0">
          <h2 className="display text-2xl">{any ? 'Any game' : featuredGame}</h2>
          <p className="mt-3 text-sm text-soft">
            {any ? 'HypeDrop Studio finds whichever game fills your screen and records it.' : 'Recorded automatically when it is running. You can also pick its window in the recorder.'}
          </p>
          <p className="mt-6 text-sm">{detectedGame?.detected ? `${detectedGame.game} is running now` : 'No game is running'}</p>
          <p className="mt-1 text-sm text-soft">{count} {count === 1 ? 'clip' : 'clips'} in your library</p>
          <div className="mt-7 flex flex-col gap-2">
            <button onClick={() => setActiveView('capture')} className="btn-ice">Open the recorder</button>
            {count > 0 && (
              <button onClick={() => { setLibrarySearch(any ? '' : featuredGame); setActiveView('library'); }} className="btn-glass">Show clips</button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
