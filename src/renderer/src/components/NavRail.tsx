import React, { useLayoutEffect, useRef, useState } from 'react';
import BrandArt from '../brand/BrandArt';
import type { Mood } from '../brand/nameEngine';
import LevelBadge from './LevelBadge';
import { motionAllowed } from '../lib/pulse';
import UseAnimations from 'react-useanimations';
import animatedSettings from 'react-useanimations/lib/settings';
import { Bug, Clapperboard, Compass, Gamepad2, Gift, HelpCircle, Library, PanelLeftClose, PanelLeftOpen, Radio, Settings, Trophy, UserRound, Video, Zap } from 'lucide-react';

const groups = [
  [
    { id: 'capture', icon: Video, label: 'Recorder' },
    { id: 'live', icon: Radio, label: 'Live' },
    { id: 'library', icon: Library, label: 'Library' },
    { id: 'hypereel', icon: Clapperboard, label: 'HypeReel' }
  ],
  [
    { id: 'discover', icon: Compass, label: 'Discover' },
    { id: 'games', icon: Gamepad2, label: 'Games' },
    { id: 'challenges', icon: Trophy, label: 'Medals' },
    { id: 'quests', icon: Gift, label: 'Quests & Shop' }
  ],
  [
    { id: 'profile', icon: UserRound, label: 'Creator Profile' },
    { id: 'help', icon: HelpCircle, label: 'Help & Diagnostics', short: 'Help' },
    { id: 'settings', icon: Settings, label: 'Settings' }
  ]
];

type Props = {
  mood: Mood;
  activeView: string;
  setActiveView: (view: any) => void;
  onPro: () => void;
  isPro: boolean;
  isBroadcasting: boolean;
  activeLiveStreams: number;
  unclaimedQuests: number;
  level: number;
  xp: number;
  onReportBug: () => void;
};

export default function NavRail({ mood, activeView, setActiveView, onPro, isPro, isBroadcasting, activeLiveStreams, unclaimedQuests, level, xp, onReportBug }: Props) {
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const placedRef = useRef<{ top: number; height: number } | null>(null);
  // Starts as icons; the choice is remembered.
  const [open, setOpen] = useState(() => localStorage.getItem('hd_nav_open') === 'true');
  const toggle = () => {
    localStorage.setItem('hd_nav_open', String(!open));
    setOpen(!open);
  };

  // One light moves between the entries: it stretches towards the next one, then lets go.
  useLayoutEffect(() => {
    const nav = navRef.current!, pill = pillRef.current!;
    const place = (animate: boolean) => {
      const button = nav.querySelector<HTMLElement>('[aria-current="page"]');
      pill.style.opacity = button ? '1' : '0';
      if (!button) { placedRef.current = null; return; }
      const to = { top: button.offsetTop, height: button.offsetHeight };
      const from = placedRef.current;
      placedRef.current = to;
      Object.assign(pill.style, { top: `${to.top}px`, height: `${to.height}px`, left: `${button.offsetLeft}px`, width: `${button.offsetWidth}px` });
      if (!animate || !from || from.top === to.top || !motionAllowed()) return;
      const top = Math.min(from.top, to.top);
      const height = Math.max(from.top + from.height, to.top + to.height) - top;
      const px = (box: { top: number; height: number }) => ({ top: `${box.top}px`, height: `${box.height}px` });
      pill.animate([px(from), { ...px({ top, height }), offset: 0.4 }, px(to)], { duration: 380, easing: 'cubic-bezier(.3,.7,.2,1)' });
      button.querySelector('svg')?.animate(
        [{ scale: 1, rotate: '0deg' }, { scale: 1.45, rotate: '-14deg', offset: 0.35 }, { scale: 0.92, rotate: '7deg', offset: 0.7 }, { scale: 1, rotate: '0deg' }],
        { duration: 460, delay: 90, easing: 'ease-out' }
      );
    };
    place(true);
    const observer = new ResizeObserver(() => place(false));
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeView, open]);

  const Toggle = open ? PanelLeftClose : PanelLeftOpen;
  const row = `flex flex-shrink-0 items-center gap-3 rounded-xl text-sm font-medium transition-colors h-10 [@media(min-height:760px)]:h-11 ${open ? 'px-3.5' : 'justify-center'}`;

  return (
    <nav ref={navRef} aria-label="Main" className={`relative z-10 flex flex-shrink-0 flex-col gap-4 overflow-y-auto [@media(min-height:760px)]:gap-6 px-3 pb-4 pt-3 transition-[width] duration-200 ${open ? 'w-[216px]' : 'w-[76px]'}`}>
      <span ref={pillRef} aria-hidden className="slant absolute" style={{ background: 'linear-gradient(180deg, #2C43C4, #1C2D8F)' }} />
      <div className={`flex flex-shrink-0 items-center gap-2 ${open ? 'justify-between pl-1.5' : 'flex-col'}`}>
        <BrandArt mark mood={mood} className="h-11 w-[38px]" />
        <button
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? 'Shrink the menu to icons' : 'Show menu names'}
          title={open ? 'Shrink to icons' : 'Show names'}
          className="grid h-9 w-9 place-items-center rounded-xl text-dim transition-colors hover:bg-surface hover:text-chalk"
        >
          <Toggle size={18} strokeWidth={1.8} />
        </button>
      </div>
      {groups.map((group, index) => (
        <div key={index} className={`flex flex-col gap-0.5 ${index === 2 ? 'mt-auto' : ''}`}>
          {index === 2 && <div className="mb-3"><LevelBadge level={level} xp={xp} open={open} onClick={() => setActiveView('challenges')} /></div>}
          {group.map(({ id, icon: Icon, label, ...item }) => {
            const active = activeView === id;
            const count = id === 'quests' ? unclaimedQuests : id === 'live' ? activeLiveStreams : 0;
            return (
              <button
                key={id}
                onClick={() => setActiveView(id)}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`relative ${row} ${active ? 'text-white' : 'text-soft hover:bg-surface hover:text-chalk'}`}
              >
                {id === 'settings'
                  ? <UseAnimations animation={animatedSettings} size={19} className="flex-shrink-0" />
                  : <Icon size={19} strokeWidth={1.8} className="flex-shrink-0" />}
                {open && <span className="truncate">{'short' in item ? (item as any).short : label}</span>}
                {id === 'live' && isBroadcasting ? (
                  open
                    ? <span className="ml-auto rounded-md bg-signal px-1.5 text-2xs font-semibold text-ink">On air</span>
                    : <span role="img" aria-label="On air" className="absolute right-2 top-1.5 h-2.5 w-2.5 rounded-full bg-signal" />
                ) : count > 0 && (
                  <span className={`text-2xs font-semibold ${open ? 'ml-auto' : 'absolute right-1.5 top-0.5'} ${active ? 'text-white' : id === 'quests' ? 'text-amber-300' : 'text-cyan-300'}`}>
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </button>
            );
          })}
          {index === 2 && (
            <button
              onClick={onReportBug}
              title="Report a Bug"
              className={`mt-2 ${row} text-soft hover:bg-surface hover:text-rose-300`}
            >
              <Bug size={19} strokeWidth={1.8} className="flex-shrink-0" />
              {open && <span>Report a Bug</span>}
            </button>
          )}
          {index === 2 && !isPro && (
            <button onClick={onPro} title="Bragbolt Pro" className={`mt-2 ${row} bg-amber-300/15 text-amber-300 hover:bg-amber-300/25`}>
              <Zap size={19} strokeWidth={1.8} className="flex-shrink-0" />
              {open && <span>Get Pro</span>}
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}
