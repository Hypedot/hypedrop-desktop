import React from 'react';
import UseAnimations, { type Animation } from 'react-useanimations';
import { Lottie } from 'lottie-react';
import activity from 'react-useanimations/lib/activity';
import airplay from 'react-useanimations/lib/airplay';
import award from 'react-useanimations/lib/award';
import bell from 'react-useanimations/lib/notification';
import checkmark from 'react-useanimations/lib/checkmark';
import download from 'react-useanimations/lib/download';
import heart from 'react-useanimations/lib/heart';
import infinity from 'react-useanimations/lib/infinity';
import micOff from 'react-useanimations/lib/micOff';
import microphone from 'react-useanimations/lib/microphone';
import playPause from 'react-useanimations/lib/playPause';
import radio from 'react-useanimations/lib/radio';
import scissors from 'react-useanimations/lib/scissors';
import settings from 'react-useanimations/lib/settings';
import star from 'react-useanimations/lib/star';
import video from 'react-useanimations/lib/video';
import videoOff from 'react-useanimations/lib/videoOff';
import zap from 'react-useanimations/lib/zap';

/**
 * Curated animated icons. Every entry plays through react-useanimations and
 * inherits `currentColor`, so it picks up accent/aura colors automatically.
 * Any `.json` Lottie file dropped into `assets/lottie/` becomes usable too:
 * its file name (without extension) is its icon key.
 */
const ICON_ANIMATIONS: Record<string, Animation> = {
  activity,
  airplay,
  award,
  bell,
  checkmark,
  download,
  heart,
  infinity,
  micOff,
  microphone,
  playPause,
  radio,
  scissors,
  settings,
  star,
  video,
  videoOff,
  zap
};

const ICON_LABELS: Record<string, string> = {
  activity: 'Activity',
  airplay: 'AirPlay',
  award: 'Award',
  bell: 'Bell',
  checkmark: 'Check',
  download: 'Download',
  heart: 'Heart',
  infinity: 'Infinity',
  micOff: 'Mic Off',
  microphone: 'Microphone',
  playPause: 'Play / Pause',
  radio: 'Radio',
  scissors: 'Scissors',
  settings: 'Settings',
  star: 'Star',
  video: 'Video',
  videoOff: 'Camera Off',
  zap: 'Zap'
};

// Custom Jitter Lottie animations: file name -> animation data.
const lottieAssets = import.meta.glob('../assets/lottie/*.json', {
  eager: true,
  import: 'default'
}) as Record<string, unknown>;

export const LOTTIE_ICON_KEYS = Object.keys(lottieAssets).map(path =>
  path.split('/').pop()!.replace(/\.json$/i, '')
);

/** Every selectable animated icon key: curated set + dropped-in Lottie files. */
export const ANIMATED_ICON_KEYS = [...Object.keys(ICON_ANIMATIONS), ...LOTTIE_ICON_KEYS];

export function iconLabel(key: string) {
  if (ICON_LABELS[key]) return ICON_LABELS[key];
  return key.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/** Free starter emotes for everyone; the rest are PRO / staff unlocks. */
export const FREE_EMOTE_KEYS = ['zap', 'star', 'heart', 'checkmark', 'bell'];
export const PRO_EMOTE_KEYS = ANIMATED_ICON_KEYS.filter(key => !FREE_EMOTE_KEYS.includes(key));

type Resolved = { animation: Animation } | { lottie: unknown };

function resolveIcon(icon: string | null | undefined): Resolved | null {
  const key = (icon || '').trim();
  if (!key) return null;
  if (ICON_ANIMATIONS[key]) return { animation: ICON_ANIMATIONS[key] };
  const lottieKey = LOTTIE_ICON_KEYS.find(name => name.toLowerCase() === key.toLowerCase());
  if (lottieKey) return { lottie: lottieAssets[`../assets/lottie/${lottieKey}.json`] };
  return null;
}

export function hasAnimatedIcon(icon: string | null | undefined) {
  return !!resolveIcon(icon);
}

export default function AnimatedIcon({
  icon,
  size = 18,
  className = '',
  loop,
  interaction,
  active,
  title
}: {
  icon: string | null | undefined;
  size?: number | string;
  className?: string;
  loop?: boolean | number;
  interaction?: 'loop' | 'click-toggle' | 'click-replay' | 'hover' | 'hover-loop' | 'hover-replay';
  active?: boolean;
  title?: string;
}) {
  const resolved = resolveIcon(icon);
  if (!resolved) return null;
  if ('lottie' in resolved) {
    return (
      <span title={title} className={`inline-block align-middle ${className}`} style={{ width: size, height: size }}>
        <Lottie src={resolved.lottie as object} loop={loop ?? true} autoplay style={{ width: '100%', height: '100%' }} />
      </span>
    );
  }
  return (
    <UseAnimations
      animation={resolved.animation}
      size={size}
      className={className}
      loop={loop}
      interaction={interaction}
      active={active}
      title={title}
    />
  );
}

/** The equipped animated name icon, sized to sit inline next to a username. */
export function UserAnimatedBadge({ icon, size = 15, className = '' }: { icon: string | null | undefined; size?: number; className?: string }) {
  if (!hasAnimatedIcon(icon)) return null;
  return <AnimatedIcon icon={icon} size={size} title={iconLabel(String(icon))} className={`inline-block align-[-0.15em] ${className}`} />;
}

/**
 * Renders chat text with `:icon_key:` tokens swapped for live animated icons.
 * Unknown tokens are left as literal text.
 */
export function AnimatedChatText({ text, size = 15 }: { text: string; size?: number }) {
  const parts = String(text || '').split(/(:[a-zA-Z0-9_-]+:)/g);
  return (
    <>
      {parts.map((part, index) => {
        const match = part.match(/^:([a-zA-Z0-9_-]+):$/);
        if (match && hasAnimatedIcon(match[1])) {
          return <AnimatedIcon key={index} icon={match[1]} size={size} className="mx-0.5 inline-block align-[-0.2em]" />;
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
}
