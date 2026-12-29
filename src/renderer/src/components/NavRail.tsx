import React from 'react';
import { Compass, Gamepad2, Gift, HelpCircle, Library, Radio, Settings, Trophy, UserRound, Video, Zap } from 'lucide-react';

const groups = [
  [
    { id: 'capture', icon: Video, label: 'Recorder' },
    { id: 'live', icon: Radio, label: 'Live' },
    { id: 'library', icon: Library, label: 'Library' }
  ],
  [
    { id: 'discover', icon: Compass, label: 'Discover' },
    { id: 'games', icon: Gamepad2, label: 'Games' },
    { id: 'challenges', icon: Trophy, label: 'Challenges' },
    { id: 'quests', icon: Gift, label: 'Quests & Shop' }
  ],
  [
    { id: 'profile', icon: UserRound, label: 'Creator Profile' },
    { id: 'help', icon: HelpCircle, label: 'Help & Diagnostics', short: 'Help' },
    { id: 'settings', icon: Settings, label: 'Settings' }
  ]
];

type Props = {
  activeView: string;
  setActiveView: (view: any) => void;
  onPro: () => void;
  isPro: boolean;
  isBroadcasting: boolean;
  activeLiveStreams: number;
  unclaimedQuests: number;
};

export default function NavRail({ activeView, setActiveView, onPro, isPro, isBroadcasting, activeLiveStreams, unclaimedQuests }: Props) {
  return (
    <nav aria-label="Main" className="relative z-10 flex w-[76px] flex-shrink-0 flex-col gap-4 overflow-y-auto [@media(min-height:760px)]:gap-6 px-3 pb-4 pt-3 xl:w-[216px]">
      <img src="./icon.png" alt="HypeDrop Studio" className="ml-1.5 h-10 w-10 rounded-xl object-cover" />
      {groups.map((group, index) => (
        <div key={index} className={`flex flex-col gap-0.5 ${index === 2 ? 'mt-auto' : ''}`}>
          {group.map(({ id, icon: Icon, label, ...item }) => {
            const active = activeView === id;
            const count = id === 'quests' ? unclaimedQuests : id === 'live' ? activeLiveStreams : 0;
            return (
              <button
                key={id}
                onClick={() => setActiveView(id)}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-10 [@media(min-height:760px)]:h-11 items-center justify-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors xl:justify-start ${active ? 'bg-ice text-ink' : 'text-soft hover:bg-surface hover:text-chalk'}`}
              >
                <Icon size={19} strokeWidth={1.8} className="flex-shrink-0" />
                <span className="hidden truncate xl:inline">{'short' in item ? (item as any).short : label}</span>
                {id === 'live' && isBroadcasting ? (
                  <span className="absolute right-2 top-2 rounded-md bg-signal px-1.5 text-2xs font-semibold text-ink xl:static xl:ml-auto">On air</span>
                ) : count > 0 && (
                  <span className={`absolute right-1.5 top-1 text-2xs font-semibold xl:static xl:ml-auto ${active ? 'text-ink' : id === 'quests' ? 'text-amber-300' : 'text-cyan-300'}`}>
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </button>
            );
          })}
          {index === 2 && !isPro && (
            <button onClick={onPro} title="HypeDrop Pro" className="mt-2 flex h-11 items-center justify-center gap-3 rounded-xl bg-amber-300/10 px-3.5 text-sm font-medium text-amber-300 transition-colors hover:bg-amber-300/20 xl:justify-start">
              <Zap size={19} strokeWidth={1.8} className="flex-shrink-0" />
              <span className="hidden xl:inline">Get Pro</span>
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}
