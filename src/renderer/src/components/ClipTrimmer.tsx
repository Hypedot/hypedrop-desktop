import React, { useState, useRef, useEffect } from 'react';
import { X, Scissors, Play, Check } from 'lucide-react';
import { fileUrl } from '../lib/fileUrl';

interface ClipTrimmerProps {
  clip: { id: string; title: string; filePath: string; durationSec?: number };
  onClose: () => void;
  onTrimmed: () => void;
}

export default function ClipTrimmer({ clip, onClose, onTrimmed }: ClipTrimmerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState<number>(clip.durationSec || 10);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(clip.durationSec || 10);
  const [trimming, setTrimming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      const handleLoadedMetadata = () => {
        const d = videoRef.current?.duration || clip.durationSec || 10;
        setDuration(d);
        setEndSec(d);
      };
      videoRef.current.addEventListener('loadedmetadata', handleLoadedMetadata);
      return () => {
        videoRef.current?.removeEventListener('loadedmetadata', handleLoadedMetadata);
      };
    }
  }, []);

  const handleStartChange = (val: number) => {
    const s = Math.max(0, Math.min(val, endSec - 0.1));
    setStartSec(Number(s.toFixed(1)));
    if (videoRef.current) videoRef.current.currentTime = s;
  };

  const handleEndChange = (val: number) => {
    const e = Math.max(startSec + 0.1, Math.min(val, duration));
    setEndSec(Number(e.toFixed(1)));
    if (videoRef.current) videoRef.current.currentTime = e;
  };

  const selectedDuration = Math.max(0.1, endSec - startSec).toFixed(1);

  const handleSaveTrim = async () => {
    setTrimming(true);
    setError(null);
    try {
      const res = await window.electronAPI?.trimClip?.({
        inputPath: clip.filePath,
        startSec,
        endSec
      });
      if (res?.ok && res?.outputPath) {
        await window.electronAPI?.saveClip?.({
          filePath: res.outputPath,
          title: `${clip.title || 'Clip'} (Trimmed)`,
          durationSec: Math.round(Number(selectedDuration)),
          source: 'import'
        });
        onTrimmed();
        onClose();
      } else {
        throw new Error('Trim failed');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to trim clip');
      setTrimming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-sheet border border-line rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <div className="flex items-center gap-2">
            <h2 className="display text-xl">Trim clip</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-dim hover:text-white hover:bg-surface transition-all">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && <div className="p-3 bg-red-900/50 border border-red-500/50 rounded-xl text-red-200 text-xs">{error}</div>}
          
          <div className="aspect-video bg-black rounded-xl overflow-hidden relative border border-line">
            <video
              ref={videoRef}
              src={fileUrl(clip.filePath)}
              controls
              className="w-full h-full object-contain"
            />
          </div>

          <div className="space-y-4 bg-well p-4 rounded-xl border border-line">
            <div className="flex items-center justify-between text-xs font-semibold text-soft">
              <span>Starts at {startSec.toFixed(1)}s</span>
              <span className="text-cyan-400 font-bold">Keeping {selectedDuration}s</span>
              <span>Ends at {endSec.toFixed(1)}s</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-2xs text-dim mb-1 block">Start</label>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={startSec}
                  onChange={e => handleStartChange(parseFloat(e.target.value))}
                  className="w-full accent-[#5C78F0] cursor-pointer"
                />
              </div>

              <div>
                <label className="text-2xs text-dim mb-1 block">End</label>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={endSec}
                  onChange={e => handleEndChange(parseFloat(e.target.value))}
                  className="w-full accent-[#5C78F0] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-deep border-t border-line">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-soft hover:text-white hover:bg-surface transition-all"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveTrim}
            disabled={trimming}
            className="px-5 py-2.5 bg-ice hover:bg-white text-ink rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {trimming ? 'Saving…' : 'Save as a new clip'}
          </button>
        </div>
      </div>
    </div>
  );
}
