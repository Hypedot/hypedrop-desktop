import React, { useEffect, useRef, useState } from 'react';
import { useWindowFocused } from '../lib/useWindowFocused';

/** The glow around the capture frame, in the colours of the game. */
export default function GameLight({ stream, image }: { stream: MediaStream | null; image: string | null }) {
  const [sampled, setSampled] = useState<string | null>(null);
  const focused = useWindowFocused();
  const previousRef = useRef<string | null>(null);

  useEffect(() => {
    if (!stream) setSampled(null);
    if (!stream || !focused) return;
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 14;
    video.muted = true;
    video.srcObject = stream;
    void video.play().catch(() => {});
    const sample = () => {
      // A tiny frame every few seconds: enough for colour.
      if (video.readyState < 2) return;
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      setSampled(canvas.toDataURL('image/jpeg', 0.7));
    };
    const first = window.setTimeout(sample, 600);
    const timer = window.setInterval(sample, 6000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      video.srcObject = null;
    };
  }, [stream, focused]);

  const current = sampled || image;
  const previous = previousRef.current;
  useEffect(() => { previousRef.current = current; }, [current]);

  const layer = (source: string, className = '') => (
    <div
      key={source}
      className={`absolute inset-0 bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url("${source}")`, filter: 'blur(22px) saturate(1.8)' }}
    />
  );

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-40">
      {previous && previous !== current && layer(previous)}
      {current && layer(current, 'game-light')}
    </div>
  );
}
