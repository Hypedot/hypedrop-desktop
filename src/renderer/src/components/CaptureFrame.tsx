import React, { useEffect, useId, useRef } from 'react';
import GameLight from './GameLight';
import { useWindowFocused } from '../lib/useWindowFocused';

type Props = {
  stream: MediaStream | null;
  poster?: string | null;
  /** How much of the edge is lit, from 0 to 1. */
  filled: number;
  /** Number of marks around the edge, one per second up to a minute. */
  marks: number;
  recording: boolean;
  small?: boolean;
  className?: string;
  children?: React.ReactNode;
};

/** The picture being captured. Its edge is the timeline: it lights up as seconds are held. */
export default function CaptureFrame({ stream, poster, filled, marks, recording, small, className = '', children }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const focused = useWindowFocused();
  const picture = focused ? stream : null;

  useEffect(() => {
    if (videoRef.current && videoRef.current.srcObject !== picture) videoRef.current.srcObject = picture;
  }, [picture]);

  const beam = useId();
  const stroke = small ? 2 : 4;
  const radius = small ? 11 : 30;
  const mark = small ? '8.2 1.8' : '7.6 2.4';
  const lit = Math.min(marks, Math.max(0, Math.round(filled * marks)));
  const edge: React.CSSProperties = {
    x: stroke / 2, y: stroke / 2, rx: radius, ry: radius,
    width: `calc(100% - ${stroke}px)`, height: `calc(100% - ${stroke}px)`
  } as React.CSSProperties;

  return (
    <div className={`relative isolate ${className}`}>
      {!small && <GameLight stream={stream} image={poster || null} />}
      <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" fill="none" strokeWidth={stroke}>
        <defs>
          <linearGradient id={beam} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100%" y2="100%">
            <stop stopColor="#6C88FF" />
            <stop offset="1" stopColor="#A98BFF" />
          </linearGradient>
        </defs>
        <rect style={edge} pathLength={marks * 10} strokeDasharray={mark} stroke="rgba(100,128,235,.36)" />
        {lit > 0 && (
          <rect
            style={edge}
            pathLength={marks * 10}
            strokeDasharray={`${Array(lit).fill(mark).join(' ')} 0 ${marks * 10}`}
            stroke={recording ? '#FF4D5E' : `url(#${beam})`}
          />
        )}
      </svg>
      <div className={`absolute overflow-hidden bg-deep ${small ? 'inset-[5px] rounded-[7px]' : 'inset-[13px] rounded-[19px]'}`}>
        {poster && <img src={poster} alt="" className={`absolute inset-0 h-full w-full object-cover ${picture ? '' : 'opacity-40'}`} />}
        {picture && <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-cover" />}
        {children}
      </div>
    </div>
  );
}
