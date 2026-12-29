import React, { useEffect, useRef, useState } from 'react';
import { useWindowFocused } from '../lib/useWindowFocused';

// Dawn colours, for when there is no clip to take the light from yet.
const DAWN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1f6f78"/><stop offset=".5" stop-color="#8fd0c6"/><stop offset="1" stop-color="#f0a56b"/></linearGradient></defs><rect width="160" height="90" fill="url(#g)"/></svg>')}`;

/** Lights the app with the colours of what is being captured, or of the newest clip when nothing is. */
export default function Ambient({ stream, image, bright }: { stream: MediaStream | null; image: string | null; bright?: boolean }) {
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

  const current = sampled || image || DAWN;
  const previous = previousRef.current;
  useEffect(() => { previousRef.current = current; }, [current]);

  const layer = (source: string, className = '') => (
    <div
      key={source}
      className={`absolute -inset-24 bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url("${source}")`, filter: 'blur(70px) saturate(1.7) brightness(0.5)' }}
    />
  );

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-ink">
      {previous && previous !== current && layer(previous)}
      {layer(current, 'ambient-frame')}
      <div className="absolute inset-0" style={{ background: bright ? 'rgba(11,17,20,.34)' : 'linear-gradient(180deg, rgba(11,17,20,.66), rgba(11,17,20,.84) 70%)' }} />
    </div>
  );
}
