import React, { useState, useRef, useEffect } from 'react';
import { X, Scissors, Smartphone, ZoomIn, Type, LayoutTemplate } from 'lucide-react';
import AnimatedIcon from './AnimatedIcon';
import { fileUrl } from '../lib/fileUrl';
import { moveTrim } from '../lib/trimRange';
import { horizontalFocusX, verticalFocusY } from '../lib/studioScenes';

interface ClipTrimmerProps {
  clip: { id: string; title: string; filePath: string; durationSec?: number; maxSec?: number; startSec?: number; hypeTrim?: boolean; studioLayout?: { rect: { x: number; y: number; w: number; h: number }; visible: boolean; kind: string }[] };
  onClose: () => void;
  onTrimmed: () => void;
  onExported?: (message: string, entry?: any) => void;
}

export default function ClipTrimmer({ clip, onClose, onTrimmed, onExported }: ClipTrimmerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const maxSec = clip.maxSec ?? Number.POSITIVE_INFINITY;
  const initialEnd = Math.min(clip.durationSec || 10, maxSec);
  const [duration, setDuration] = useState<number>(clip.durationSec || 10);
  const [startSec, setStartSec] = useState<number>(Math.min(clip.startSec || 0, initialEnd));
  const [endSec, setEndSec] = useState<number>(initialEnd);
  const [trimming, setTrimming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // HypeTrim (9:16) export state
  const [hypeMode, setHypeMode] = useState<'center' | 'blur'>('center');
  const [hypeCaption, setHypeCaption] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (videoRef.current) {
      const handleLoadedMetadata = () => {
        // Some WebM files do not know their own length.
        const own = videoRef.current?.duration;
        const d = own && Number.isFinite(own) ? own : clip.durationSec || 10;
        setDuration(d);
        setEndSec(prev => Math.min(clip.durationSec ? prev : maxSec, d));
        setStartSec(prev => Math.min(prev, Math.max(0, d - 0.1)));
      };
      videoRef.current.addEventListener('loadedmetadata', handleLoadedMetadata);
      return () => {
        videoRef.current?.removeEventListener('loadedmetadata', handleLoadedMetadata);
      };
    }
  }, []);

  const handleMove = (side: 'start' | 'end', value: number) => {
    const next = moveTrim({ start: startSec, end: endSec }, side, value, duration, maxSec);
    setStartSec(next.start);
    setEndSec(next.end);
    if (videoRef.current) videoRef.current.currentTime = next[side];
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
          source: 'import',
          temporary: true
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

  // Saved HypeDrop LIVE Studio 9:16 composition -> guides the vertical crop on
  // both axes; horizontal focus alone cannot reproduce every vertical layout.
  const studioFocusX = clip.studioLayout?.length ? horizontalFocusX(clip.studioLayout as any) : undefined;
  const studioFocusY = clip.studioLayout?.length ? verticalFocusY(clip.studioLayout as any) : undefined;

  const handleSaveHypeTrim = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await window.electronAPI?.exportHypereel?.({
        inputPath: clip.filePath,
        startSec,
        endSec,
        mode: hypeMode,
        caption: hypeCaption.trim() || undefined,
        focusX: studioFocusX,
        focusY: studioFocusY
      });
      if (res?.ok && res?.outputPath) {
        const entry = await window.electronAPI?.saveClip?.({
          filePath: res.outputPath,
          title: `${clip.title || 'Clip'} (HypeTrim)`,
          durationSec: Math.round(Number(selectedDuration)),
          source: 'hypereel',
          temporary: true
        });
        if (onExported) onExported('HypeTrim exported to your clips!', entry);
        else onTrimmed();
        onClose();
      } else {
        throw new Error(res?.message || 'HypeTrim export failed');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to export HypeTrim');
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-sheet border border-line rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <div className="flex items-center gap-2">
            <AnimatedIcon icon="scissors" size={20} className="text-cyan-300" />
            <h2 className="display text-xl">{clip.hypeTrim ? 'HypeTrim' : 'Trim clip'}</h2>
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
            <div className="flex items-center gap-2">
              <Smartphone size={15} className="text-cyan-300" />
              <h3 className="text-sm font-semibold">HypeTrim (9:16)</h3>
              <span className="text-2xs text-dim">1080×1920 vertical export</span>
              {clip.studioLayout?.length ? (
                <span className="ml-auto flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-2xs font-bold text-violet-200 ring-1 ring-violet-400/40" title="This clip carries your saved HypeDrop LIVE Studio 9:16 scene composition">
                  <LayoutTemplate size={11} /> Studio layout
                </span>
              ) : null}
            </div>

            <div>
              <p className="text-2xs text-dim mb-1.5">Framing</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHypeMode('center')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${hypeMode === 'center' ? 'bg-iris text-white border-iris' : 'bg-surface border-line text-soft hover:text-white'}`}
                >
                  <ZoomIn size={13} /> Action Center Zoom
                </button>
                <button
                  type="button"
                  onClick={() => setHypeMode('blur')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition-colors ${hypeMode === 'blur' ? 'bg-iris text-white border-iris' : 'bg-surface border-line text-soft hover:text-white'}`}
                >
                  <Smartphone size={13} /> Blurred Backdrop
                </button>
              </div>
            </div>

            <label className="block text-xs text-soft">
              <span className="flex items-center gap-1.5"><Type size={12} /> Caption text <span className="text-dim font-normal">(optional)</span></span>
              <input
                type="text"
                value={hypeCaption}
                maxLength={120}
                onChange={e => setHypeCaption(e.target.value)}
                placeholder="e.g. INSANE CLUTCH"
                className="mt-1.5 w-full rounded-lg border border-line bg-deep p-2 text-sm text-white placeholder:text-dim"
              />
            </label>

            <button
              type="button"
              onClick={handleSaveHypeTrim}
              disabled={exporting || trimming}
              className="w-full rounded-xl bg-ice px-4 py-2.5 text-xs font-bold text-ink hover:bg-white transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {exporting ? 'Exporting HypeTrim…' : <><AnimatedIcon icon="download" size={15} interaction="hover" /> Export HypeTrim (9:16)</>}
            </button>
            <p className="text-2xs text-dim text-center">Exports the selected range to a new 9:16 clip in your library.</p>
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
                  onChange={e => handleMove('start', parseFloat(e.target.value))}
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
                  onChange={e => handleMove('end', parseFloat(e.target.value))}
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
            disabled={trimming || exporting}
            className="px-5 py-2.5 bg-ice hover:bg-white text-ink rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {trimming ? 'Saving…' : 'Save as a new clip'}
          </button>
        </div>
      </div>
    </div>
  );
}
