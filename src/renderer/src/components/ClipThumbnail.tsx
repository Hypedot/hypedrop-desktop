import React, { useEffect, useState } from 'react';
import { Film, Play } from 'lucide-react';
import { fileUrl } from '../lib/fileUrl';

export default function ClipThumbnail({ filePath }: { filePath: string }) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setThumbnail(null);
    window.electronAPI?.getClipThumbnail(filePath)
      .then(data => {
        if (!cancelled) setThumbnail(data);
      })
      .catch(() => {
        if (!cancelled) setThumbnail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
  return () => {
      cancelled = true;
    };
  }, [filePath]);

  return (
    <div
      className="w-full h-full bg-surface flex items-center justify-center relative"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {thumbnail ? (
        <img src={thumbnail} alt="Clip thumbnail" className="w-full h-full object-cover" />
      ) : (
        <Film size={28} className="text-dim" />
      )}
      {loading && <div className="absolute inset-0 bg-surface animate-pulse" />}
      {isHovered && (
        <video
          src={fileUrl(filePath)}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}


      {!isHovered && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Play size={26} fill="currentColor" className="text-white/90 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      )}
    </div>
  

  );
}
