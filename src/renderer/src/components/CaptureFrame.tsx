import React, { useEffect, useRef } from 'react';
import GameLight from './GameLight';
import TickEdge from './TickEdge';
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

  return (
    <div className={`relative isolate ${className}`}>
      {!small && <GameLight stream={stream} image={poster || null} />}
      <TickEdge marks={marks} filled={filled} stroke={small ? 2 : 4} cut={small ? 10 : 30} tone={recording ? 'signal' : 'beam'} />
      <div className={`absolute overflow-hidden bg-deep ${small ? 'inset-[5px]' : 'inset-[13px]'} cut`} style={{ '--cut': small ? '7px' : '25px' } as React.CSSProperties}>
        {poster && <img src={poster} alt="" className={`absolute inset-0 h-full w-full object-cover ${picture ? '' : 'opacity-40'}`} />}
        {picture && <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-cover" />}
        {children}
      </div>
    </div>
  );
}
