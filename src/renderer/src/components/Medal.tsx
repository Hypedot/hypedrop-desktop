import React, { useId } from 'react';
import { RANKS, rankIndex } from '../lib/progression';

const TIER_METAL: [string, string, string][] = [
  ['#FFD9B0', '#C97B43', '#5E2E14'], ['#FFFFFF', '#A9B6D9', '#46527E'], ['#FFF3C9', '#F2B632', '#7E4A08'],
  ['#D9FFF6', '#5FD6C6', '#12606B'], ['#F0E8FF', '#9FB4FF', '#4A35C8']
];
const EMPTY: [string, string, string] = ['#33427F', '#1C2858', '#0D1538'];

const channel = (hex: string, index: number) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
const mix = (a: string, b: string, amount: number) =>
  `rgb(${[0, 1, 2].map(index => Math.round(channel(a, index) + (channel(b, index) - channel(a, index)) * amount)).join(',')})`;

function Cut({ metal, points, children, lit, pips, assemble }: {
  metal: [string, string, string]; points: number; children: React.ReactNode; lit: number; pips: number; assemble?: boolean;
}) {
  const face = useId();
  const step = Math.PI / points;
  // More points and deeper cuts as the rank rises.
  const inner = 50 - Math.min(11, 3 + points * 0.7);
  const corner = (index: number) => {
    const radius = index % 2 ? inner : 49;
    const angle = index * step - Math.PI / 2;
    return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius];
  };
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id={face} cx="38%" cy="30%" r="85%">
          <stop stopColor={mix(metal[2], '#0B1440', 0.45)} />
          <stop offset="1" stopColor="#050A26" />
        </radialGradient>
      </defs>
      {Array.from({ length: points * 2 }, (_, index) => {
        const [ax, ay] = corner(index), [bx, by] = corner(index + 1);
        const angle = (index + 0.5) * step - Math.PI / 2;
        // Lit from the top left, with every other facet turned slightly away.
        const light = (Math.cos(angle + Math.PI * 0.72) + 1) / 2 * 0.8 + (index % 2 ? 0 : 0.2);
        const color = light > 0.5 ? mix(metal[1], metal[0], (light - 0.5) * 2) : mix(metal[2], metal[1], light * 2);
        const style = assemble
          ? { '--fx': `${Math.cos(angle) * 170}px`, '--fy': `${Math.sin(angle) * 170}px`, animationDelay: `${index * (520 / (points * 2))}ms` } as React.CSSProperties
          : undefined;
        return <path key={index} className={assemble ? 'facet' : undefined} style={style} d={`M50 50L${ax} ${ay}L${bx} ${by}Z`} fill={color} stroke={color} strokeWidth=".4" />;
      })}
      <circle cx="50" cy="50" r="31.5" fill={metal[2]} />
      <circle cx="50" cy="50" r="30" fill={`url(#${face})`} />
      {pips > 0 && Array.from({ length: pips }, (_, index) => {
        const angle = (index - (pips - 1) / 2) * 0.34 + Math.PI / 2;
        return <circle key={index} cx={50 + Math.cos(angle) * 24} cy={50 + Math.sin(angle) * 24} r="2" fill={index >= pips - lit ? metal[0] : 'rgba(255,255,255,.16)'} />;
      })}
      {children}
    </svg>
  );
}

/** The medal of a level. Its cut and metal come from the rank, the lamps show how far through the rank it is. */
export function LevelMedal({ level, locked, assemble }: { level: number; locked?: boolean; assemble?: boolean }) {
  const index = rankIndex(level);
  const rank = RANKS[index];
  const end = RANKS[index + 1]?.from ?? rank.from + 100;
  const lit = 1 + Math.floor(((level - rank.from) / (end - rank.from)) * 5);
  const digits = String(level).length;
  return (
    <Cut metal={locked ? EMPTY : rank.metal} points={6 + index} pips={5} lit={locked ? 0 : Math.min(5, lit)} assemble={assemble}>
      <text x="50" y="49" dominantBaseline="central" textAnchor="middle" fill={locked ? '#8592C8' : '#FFFFFF'} style={{ fontSize: digits > 2 ? 19 : 25, fontWeight: 680, fontStretch: '125%', letterSpacing: '-0.05em' }}>{level}</text>
    </Cut>
  );
}

/** A career medal: the same cut stone, with a symbol. Tier 0 is not earned yet. */
export function CareerMedal({ tier, icon: Icon }: { tier: number; icon: React.ComponentType<any> }) {
  const metal = tier ? TIER_METAL[tier - 1] : EMPTY;
  return (
    <Cut metal={metal} points={7 + tier} pips={5} lit={tier}>
      <Icon x={37} y={33} width={26} height={26} color={tier ? metal[0] : '#8592C8'} strokeWidth={1.9} />
    </Cut>
  );
}
