import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Monitor,
  Plus,
  Radio,
  RotateCcw,
  Trash2,
  Type,
  Unlock,
  Video,
  Volume2,
  VolumeX,
  Mic,
  MicOff
} from 'lucide-react';
import {
  addLayer,
  addScene,
  getActiveScene,
  getLayerRect,
  loadStudioLayout,
  moveLayer,
  hideScreenCaptureInPrivacyScenes,
  privacyScenesExposingScreen,
  removeLayer,
  resetStudioLayout,
  saveStudioLayout,
  setActiveScene,
  setCanvasMode,
  toggleLayerLocked,
  toggleLayerVisible,
  updateLayerImage,
  updateLayerMirror,
  updateLayerRect,
  updateLayerText,
  webcamDevicesForScenes,
  type StudioAspect,
  type StudioCanvasMode,
  type StudioLayer,
  type StudioLayerKind,
  type StudioLayout,
  type StudioRect
} from '../lib/studioScenes';
import { persistAudioSettings } from '../lib/recordingSettings';
import {
  acquireStudioWebcam,
  listStudioCameras,
  loadStudioImage,
  releaseStudioWebcam,
  resolveStudioImageSrc,
  syncBroadcastWebcams
} from '../lib/studioCompositor';
import { PreFlightChecklist } from './StudioModals';
import FullscreenButton from './FullscreenButton';
import './studioControlRoom.css';

const KIND_ICONS: Record<StudioLayerKind, React.ReactNode> = {
  screen: <Monitor size={12} />,
  webcam: <Video size={12} />,
  image: <ImageIcon size={12} />,
  text: <Type size={12} />
};

const KIND_LABELS: Record<StudioLayerKind, string> = {
  screen: 'Screen / Game Capture',
  webcam: 'Webcam',
  image: 'Image / Overlay',
  text: 'Custom Text'
};

function Panel({
  title,
  open,
  onToggle,
  children,
  actions,
  fill = false
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
  fill?: boolean;
}) {
  return (
    <section className={`flex min-h-0 flex-col rounded-xl border border-line bg-[#0a0f1e]/80 ${fill && open ? 'flex-1' : ''}`}>
      <header className="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <button onClick={onToggle} className="flex items-center gap-1.5 text-2xs font-bold uppercase tracking-widest text-soft hover:text-white">
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          {title}
        </button>
        {actions}
      </header>
      {open && <div className={`min-h-0 overflow-y-auto border-t border-line/60 px-3 py-2.5 ${fill ? 'flex flex-1 flex-col' : ''}`}>{children}</div>}
    </section>
  );
}

function parseHealth(detail?: string) {
  const fps = detail?.match(/(\d+(?:\.\d+)?)\s*fps/i);
  const kbps = detail?.match(/(\d[\d,]*)\s*kbps/i);
  return {
    fps: fps ? Math.round(Number(fps[1])) : null,
    kbps: kbps ? Math.round(Number(kbps[1].replace(/,/g, ''))) : null
  };
}

export default function StudioControlRoom({ ctx, meters, audioTesting, audioError, onTestAudio }: {
  ctx: any; meters: { game: number; microphone: number };
  audioTesting: boolean; audioError: string | null; onTestAudio: () => void;
}) {
  const {
    chooseSource, micAvailable, streamMuted, micMuted, toggleStreamMute, toggleMicMute,
    audioLevels, setLiveLevel,
    isBroadcasting, streamQuality, session, selectedSource,
    refreshCaptureSources, sources, hotSwapCaptureSource, liveUsername, setSuccessBanner,
    showChecklist, setShowChecklist, livePreviewRef,
    broadcastHealth, isGuest, liveHostChatChannelRef, setHostChatMessages, sendLiveChat,
    hostChatMessages, renderLiveChat, liveQualitySpec, audioSettings, setAudioSettings,
    liveMixerRef, liveCompositorRef, openSignIn, setErrorBanner
  } = ctx;

  const [layout, setLayout] = useState<StudioLayout>(() => loadStudioLayout());
  const [panels, setPanels] = useState({ scenes: true, sources: true, mixer: false, chat: true, health: true });
  const [compactPanel, setCompactPanel] = useState<'scenes' | 'audio' | 'chat' | null>(null);
  const toggleCompactPanel = (panel: 'scenes' | 'audio' | 'chat') => {
    setCompactPanel(current => current === panel ? null : panel);
    if (panel === 'audio') setPanels(current => ({ ...current, mixer: true }));
  };
  const [micMonitor, setMicMonitor] = useState(() => {
    try { return localStorage.getItem('hd_mic_monitor') === '1'; } catch { return false; }
  });
  const scene = getActiveScene(layout);
  // Signature of the privacy-warning the user dismissed; any change to the
  // exposed scenes produces a new signature and warns again.
  const [privacyAck, setPrivacyAck] = useState<string | null>(null);
  // Saved layouts from before the privacy-scene defaults can still show the
  // screen in Starting Soon / BRB / Ending. Warn and offer an explicit fix;
  // nothing is changed until the user picks "Hide screen capture".
  const exposedPrivacyScenes = privacyScenesExposingScreen(layout);
  const privacySignature = exposedPrivacyScenes
    .map(s => `${s.id}:${s.layers.map(l => `${l.id}${l.visible ? 'v' : 'h'}`).join(',')}`)
    .join('|');
  const showPrivacyWarning = exposedPrivacyScenes.length > 0 && privacySignature !== privacyAck;
  const spec = liveQualitySpec ? liveQualitySpec(streamQuality) : { width: 1920, height: 1080, maxBitrate: 6_000_000 };
  const healthStats = parseHealth(broadcastHealth?.detail);

  // Real webcam sources, live audio meters, 9:16 program preview, reset undo.
  const [cameras, setCameras] = useState<{ deviceId: string; label: string }[]>([]);
  const [webcamStreams, setWebcamStreams] = useState<Record<string, MediaStream>>({});
  const [layoutUndo, setLayoutUndo] = useState<StudioLayout | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageLayerRef = useRef<{ layerId: string; sceneId: string } | null>(null);
  const verticalPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const heldWebcamsRef = useRef<Set<string>>(new Set());
  const wantedWebcamsRef = useRef<Set<string>>(new Set());
  const acquiringWebcamsRef = useRef<Set<string>>(new Set());
  const undoTimerRef = useRef<number | null>(null);

  const apply = (next: StudioLayout) => {
    setLayout(next);
    saveStudioLayout(next);
  };

  const togglePanel = (key: keyof typeof panels) => setPanels(p => ({ ...p, [key]: !p[key] }));

  const handleResetLayout = () => {
    setLayoutUndo(layout);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setLayoutUndo(null), 8000);
    apply(resetStudioLayout());
    setSuccessBanner('Studio layout reset to defaults.');
    setTimeout(() => setSuccessBanner(null), 2500);
  };

  const handleUndoLayout = () => {
    if (!layoutUndo) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    apply(layoutUndo);
    setLayoutUndo(null);
    setSuccessBanner('Studio layout restored.');
    setTimeout(() => setSuccessBanner(null), 2500);
  };

  // Image / Overlay layers: pick a local file, stored as a data URL.
  const pickImageForLayer = (layerId: string, sceneId = scene.id) => {
    pendingImageLayerRef.current = { layerId, sceneId };
    imageInputRef.current?.click();
  };

  const addImageLayer = () => {
    const next = addLayer(layout, scene.id, 'image');
    apply(next);
    const added = getActiveScene(next).layers.at(-1);
    if (added) pickImageForLayer(added.id, scene.id);
  };

  const onImagePicked = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const pending = pendingImageLayerRef.current;
    pendingImageLayerRef.current = null;
    if (!file || !pending) return;
    if (file.size > 2_500_000) {
      setErrorBanner?.('Image is larger than 2.5 MB — pick a smaller file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) return;
      setLayout(prev => {
        const updated = updateLayerImage(prev, pending.sceneId, pending.layerId, src);
        saveStudioLayout(updated);
        return updated;
      });
    };
    reader.readAsDataURL(file);
  };

  // Keep the preview video fed even when the canvas mode swaps the element it
  // is attached to, and keep the dual-preview clone in sync.
  const cloneRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const primary = livePreviewRef?.current as HTMLVideoElement | null;
      const stream = (primary?.srcObject as MediaStream | null) ?? null;
      if (stream) streamRef.current = stream;
      if (primary && streamRef.current && primary.srcObject !== streamRef.current) {
        primary.srcObject = streamRef.current;
        void primary.play().catch(() => undefined);
      }
      const clone = cloneRef.current;
      if (clone && streamRef.current && clone.srcObject !== streamRef.current) {
        clone.srcObject = streamRef.current;
        void clone.play().catch(() => undefined);
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [livePreviewRef]);

  // Camera list for webcam layers (labels populate after permission is granted).
  useEffect(() => {
    let cancelled = false;
    void listStudioCameras().then(list => { if (!cancelled) setCameras(list); });
    return () => { cancelled = true; };
  }, [panels.sources]);

  // Acquire/release webcam streams per device for the OFF-AIR preview only.
  // While broadcasting, camera ownership lives in the broadcast-scoped holds
  // in studioCompositor (synced below), so navigating away from this view can
  // never stop a camera the live scenes still need.
  const webcamDevices = webcamDevicesForScenes(isBroadcasting ? [] : [scene]);
  const webcamKey = webcamDevices.join('|');
  useEffect(() => {
    const wanted = new Set(webcamDevices);
    wantedWebcamsRef.current = wanted;
    for (const id of heldWebcamsRef.current) {
      if (!wanted.has(id)) {
        releaseStudioWebcam(id);
        heldWebcamsRef.current.delete(id);
      }
    }
    setWebcamStreams(prev => {
      const next = { ...prev };
      let changed = false;
      for (const id of Object.keys(next)) {
        if (!wanted.has(id)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    for (const id of webcamDevices) {
      if (heldWebcamsRef.current.has(id) || acquiringWebcamsRef.current.has(id)) continue;
      acquiringWebcamsRef.current.add(id);
      acquireStudioWebcam(id)
        .then(stream => {
          if (!wantedWebcamsRef.current.has(id)) {
            // The scene changed while the camera was still opening.
            releaseStudioWebcam(id);
            return;
          }
          heldWebcamsRef.current.add(id);
          setWebcamStreams(prev => ({ ...prev, [id]: stream }));
          void listStudioCameras().then(setCameras);
        })
        .catch(() => undefined)
        .finally(() => acquiringWebcamsRef.current.delete(id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webcamKey]);

  // Keep the broadcast camera holds in sync with layout edits while live.
  // The holds themselves are owned by the broadcast lifecycle, so they survive
  // this component unmounting (Settings, Library, ...).
  useEffect(() => {
    if (isBroadcasting && liveCompositorRef?.current) syncBroadcastWebcams(layout.scenes);
  }, [isBroadcasting, layout, liveCompositorRef]);

  // Warm the compositor's image cache for every image layer in the scene.
  const imageKey = scene.layers.filter(l => l.kind === 'image' && l.src).map(l => `${l.id}:${l.src}`).join('|');
  useEffect(() => {
    for (const layer of scene.layers) {
      if (layer.kind === 'image' && layer.src) void loadStudioImage(layer.src);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKey]);

  // Release every webcam when the studio unmounts.
  useEffect(() => () => {
    wantedWebcamsRef.current = new Set();
    for (const id of heldWebcamsRef.current) releaseStudioWebcam(id);
    heldWebcamsRef.current.clear();
  }, []);

  // Register the 9:16 preview canvas with the program compositor while live.
  useEffect(() => {
    const canvas = verticalPreviewRef.current;
    const compositor = liveCompositorRef?.current;
    const needsVertical = isBroadcasting && layout.canvasMode !== 'landscape';
    if (!canvas || !compositor || !needsVertical) return;
    compositor.addPreviewCanvas(canvas, 'vertical');
    return () => compositor.removePreviewCanvas(canvas);
  }, [isBroadcasting, layout.canvasMode, liveCompositorRef]);

  const toggleMicMonitor = () => {
    const next = !micMonitor;
    setMicMonitor(next);
    try { localStorage.setItem('hd_mic_monitor', next ? '1' : '0'); } catch { /* ignore */ }
    liveMixerRef?.current?.setMicMonitor?.(next);
  };

  const updateAudio = (patch: Partial<typeof audioSettings>) => {
    if (!audioSettings || !setAudioSettings) return;
    const next = { ...audioSettings, ...patch };
    setAudioSettings(next);
    persistAudioSettings(next);
  };

  // ---- interactive layer boxes -------------------------------------------------

  const dragRef = useRef<{
    layerId: string;
    aspect: StudioAspect;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    rect: StudioRect;
    box: DOMRect;
  } | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });

  const SNAP = 0.018;

  const beginDrag = (event: React.PointerEvent, layer: StudioLayer, aspect: StudioAspect, mode: 'move' | 'resize') => {
    if (layer.locked) return;
    const box = (event.currentTarget as HTMLElement).closest('[data-canvas]')?.getBoundingClientRect();
    if (!box) return;
    dragRef.current = {
      layerId: layer.id,
      aspect,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      rect: { ...getLayerRect(layer, aspect) },
      box
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onDragMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / drag.box.width;
    const dy = (event.clientY - drag.startY) / drag.box.height;
    const { rect, aspect, layerId, mode } = drag;
    let next: StudioRect;
    if (mode === 'move') {
      next = { ...rect, x: rect.x + dx, y: rect.y + dy };
    } else {
      next = { ...rect, w: rect.w + dx, h: rect.h + dy };
    }
    // Snap-to-center (and edges) alignment guides.
    const v: number[] = [];
    const h: number[] = [];
    const cx = next.x + next.w / 2;
    const cy = next.y + next.h / 2;
    if (Math.abs(cx - 0.5) < SNAP) { next.x = 0.5 - next.w / 2; v.push(0.5); }
    if (Math.abs(next.x) < SNAP) { next.x = 0; v.push(0); }
    if (Math.abs(next.x + next.w - 1) < SNAP) { next.x = 1 - next.w; v.push(1); }
    if (Math.abs(cy - 0.5) < SNAP) { next.y = 0.5 - next.h / 2; h.push(0.5); }
    if (Math.abs(next.y) < SNAP) { next.y = 0; h.push(0); }
    if (Math.abs(next.y + next.h - 1) < SNAP) { next.y = 1 - next.h; h.push(1); }
    setGuides({ v, h });
    const { layerId: id, aspect: asp } = drag;
    setLayout(prev => updateLayerRect(prev, scene.id, id, asp, next));
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setGuides({ v: [], h: [] });
    setLayout(prev => {
      saveStudioLayout(prev);
      return prev;
    });
  };

  // ---- canvas rendering ---------------------------------------------------------

  const screenLayerFor = (aspect: StudioAspect) =>
    scene.layers.find(l => l.kind === 'screen' && l.visible) ?? scene.layers.find(l => l.kind === 'screen');

  const videoRectStyle = (aspect: StudioAspect): React.CSSProperties => {
    const target = screenLayerFor(aspect);
    const rect = target ? getLayerRect(target, aspect) : { x: 0, y: 0, w: 1, h: 1 };
    return {
      position: 'absolute',
      left: `${rect.x * 100}%`,
      top: `${rect.y * 100}%`,
      width: `${rect.w * 100}%`,
      height: `${rect.h * 100}%`
    };
  };

  const renderLayerBox = (layer: StudioLayer, aspect: StudioAspect, isPrimary: boolean) => {
    const rect = getLayerRect(layer, aspect);
    const style: React.CSSProperties = {
      position: 'absolute',
      left: `${rect.x * 100}%`,
      top: `${rect.y * 100}%`,
      width: `${rect.w * 100}%`,
      height: `${rect.h * 100}%`
    };
    const interactive = !layer.locked;
    return (
      <div
        key={`${layer.id}-${aspect}`}
        data-canvas-box
        className={`group/layer overflow-hidden rounded-md border ${layer.visible ? 'border-cyan-400/50 bg-cyan-400/5' : 'border-line/40 bg-black/30 opacity-50'} ${interactive ? 'cursor-move' : ''}`}
        style={style}
        onPointerDown={e => beginDrag(e, layer, aspect, 'move')}
        onDoubleClick={() => {
          if (layer.kind === 'text') {
            const next = window.prompt('Overlay text', layer.text ?? '');
            if (next !== null) apply(updateLayerText(layout, scene.id, layer.id, next));
          } else if (layer.kind === 'image') {
            pickImageForLayer(layer.id);
          }
        }}
        title={layer.locked ? `${layer.name} (locked)` : `${layer.name} — drag to move, double-click to edit`}
      >
        {layer.kind === 'webcam' && (
          webcamStreams[layer.src || '']
            ? <video {...{ srcObject: webcamStreams[layer.src || ''] }} autoPlay muted playsInline className="h-full w-full object-cover" style={layer.mirror ? { transform: 'scaleX(-1)' } : undefined} />
            : <div className="flex h-full flex-col items-center justify-center gap-1 text-cyan-200/70"><Video size={18} /><span className="text-2xs font-bold uppercase tracking-wider">{layer.src ? 'Camera unavailable' : 'Webcam — pick a camera below'}</span></div>
        )}
        {layer.kind === 'image' && (
          layer.src
            ? <img src={resolveStudioImageSrc(layer.src)} alt={layer.name} className="h-full w-full object-cover" draggable={false} />
            : <div className="flex h-full flex-col items-center justify-center gap-1 text-violet-200/70"><ImageIcon size={18} /><span className="text-2xs font-bold uppercase tracking-wider">Double-click to add image</span></div>
        )}
        {layer.kind === 'text' && (
          <div className="flex h-full items-center justify-center px-2 text-center text-sm font-bold" style={{ color: layer.color || '#22d3ee', textShadow: `0 0 12px ${layer.color || '#22d3ee'}66` }}>
            {layer.text || 'Your text'}
          </div>
        )}
        {layer.kind === 'screen' && (selectedSource?.thumbnail
          ? <img src={selectedSource.thumbnail} alt="Selected capture source preview" className="h-full w-full object-cover" draggable={false} />
          : <div className="flex h-full items-center justify-center text-2xs font-bold uppercase tracking-widest text-cyan-200/50">Screen preview unavailable</div>
        )}
        <span className="absolute left-1 top-1 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-200/80">
          {KIND_ICONS[layer.kind]}{layer.name}
        </span>
        {interactive && (
          <span
            data-resize-handle
            className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize rounded-tl-md border-l border-t border-cyan-300/70 bg-cyan-400/30 opacity-0 transition-opacity group-hover/layer:opacity-100"
            onPointerDown={e => { e.stopPropagation(); beginDrag(e, layer, aspect, 'resize'); }}
          />
        )}
      </div>
    );
  };

  const renderPane = (aspect: StudioAspect, isPrimary: boolean) => {
    const vertical = aspect === 'vertical';
    const live = isBroadcasting;
    const visibleLayers = scene.layers.filter(l => l.visible);
    // While live, the program feed is the compositor's canvas output: the
    // primary pane shows it fullscreen and the vertical pane shows the real
    // 9:16 HypeReel composition rendered by the same compositor.
    const showVerticalCanvas = live && vertical && !!liveCompositorRef?.current;
    const showRawVertical = live && vertical && !liveCompositorRef?.current;
    return (
      <div
        key={aspect}
        data-canvas
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={`relative overflow-hidden rounded-xl bg-black ring-1 ring-line ${vertical ? 'aspect-[9/16] w-[315px] max-w-full mx-auto' : 'aspect-video w-full'}`}
      >
        {!live && selectedSource?.thumbnail && !isPrimary && (
          <img src={selectedSource.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        )}
        {isPrimary && (
          <video
            ref={livePreviewRef}
            autoPlay
            muted
            playsInline
            className={showRawVertical ? 'object-contain' : 'object-cover'}
            style={live ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : videoRectStyle(aspect)}
          />
        )}
        {!isPrimary && (!live || showRawVertical) && (
          <video
            ref={cloneRef}
            autoPlay
            muted
            playsInline
            className={showRawVertical ? 'object-contain' : 'object-cover'}
            style={showRawVertical ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : videoRectStyle(aspect)}
          />
        )}
        {showVerticalCanvas && (
          <canvas
            ref={verticalPreviewRef}
            width={540}
            height={960}
            className="absolute inset-0 z-10 h-full w-full"
          />
        )}
        {!live && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-8 text-center">
            <p className="text-sm font-semibold">{selectedSource?.name || 'Choose what to stream'}</p>
            <p className="text-2xs text-soft">Your picture appears here when you go live.</p>
          </div>
        )}
        {vertical && (
          <div className="pointer-events-none absolute inset-x-[7%] top-[5%] bottom-[7%] rounded-lg border border-dashed border-cyan-300/40">
            <span className="absolute -top-2 left-2 bg-[#0a0f1e] px-1 text-[9px] font-bold uppercase tracking-widest text-cyan-300/80">HypeReel safe area</span>
          </div>
        )}
        {/* Orientation honesty: the outgoing program is ALWAYS the landscape
            compositor feed. The 9:16 pane (and the side-by-side layout) only
            previews the vertical composition - it never changes what viewers
            receive. */}
        {live && vertical && (
          <div className="pointer-events-none absolute left-2 top-2 z-20 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-cyan-300 ring-1 ring-cyan-400/40">
            9:16 preview · program stays 16:9
          </div>
        )}
        {live && !vertical && layout.canvasMode === 'dual' && (
          <div className="pointer-events-none absolute left-2 top-2 z-20 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-emerald-300 ring-1 ring-emerald-400/40">
            Program · 16:9 out
          </div>
        )}
        {/* alignment guides */}
        {guides.v.map(x => (
          <div key={`v${x}`} className="pointer-events-none absolute inset-y-0 w-px bg-cyan-300/80" style={{ left: `${x * 100}%` }} />
        ))}
        {guides.h.map(y => (
          <div key={`h${y}`} className="pointer-events-none absolute inset-x-0 h-px bg-cyan-300/80" style={{ top: `${y * 100}%` }} />
        ))}
        {!live && visibleLayers.map(l => renderLayerBox(l, aspect, isPrimary))}
        <div className="absolute right-2 top-2">
          <FullscreenButton />
        </div>
      </div>
    );
  };

  const canvasModes: { id: StudioCanvasMode; label: string }[] = [
    { id: 'landscape', label: '16:9 Landscape' },
    { id: 'vertical', label: '9:16 Vertical' },
    { id: 'dual', label: 'Side-by-Side' }
  ];

  const mixerChannels = [
    {
      key: 'game',
      label: 'Game / Desktop Audio',
      level: audioLevels?.game ?? 100,
      live: meters.game,
      muted: streamMuted,
      onMute: toggleStreamMute,
      onLevel: (v: number) => setLiveLevel('game', v),
      MuteIcon: streamMuted ? VolumeX : Volume2,
      available: true
    },
    {
      key: 'microphone',
      label: 'Microphone',
      level: audioLevels?.microphone ?? 50,
      live: meters.microphone,
      muted: micMuted,
      onMute: toggleMicMute,
      onLevel: (v: number) => setLiveLevel('microphone', v),
      MuteIcon: micMuted ? MicOff : Mic,
      available: micAvailable !== false
    },
    {
      key: 'clipSound',
      label: 'Media / Alerts',
      level: audioLevels?.clipSound ?? 100,
      muted: audioSettings?.enabledSources?.clipSound === false,
      onMute: () => updateAudio({ enabledSources: { ...audioSettings?.enabledSources, clipSound: !(audioSettings?.enabledSources?.clipSound !== false) } }),
      onLevel: (v: number) => updateAudio({ levels: { ...audioSettings?.levels, clipSound: v } }),
      MuteIcon: (audioSettings?.enabledSources?.clipSound === false) ? VolumeX : Volume2,
      available: true
    }
  ];

  const healthLevelColor =
    broadcastHealth?.level === 'smooth' ? 'bg-emerald-400'
    : broadcastHealth?.level === 'waiting' ? 'bg-cyan-400'
    : broadcastHealth?.level === 'lagging' ? 'bg-amber-400'
    : 'bg-red-400';

  return (
    <div data-studio-workspace className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-[#080c17] shadow-[0_0_60px_-20px_rgba(34,211,238,0.35)]">
      <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={onImagePicked} />
      {/* ── Top Studio Header Bar ─────────────────────────────────────────── */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-[#0b1120] px-3 py-1.5">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500/20 to-violet-500/20 px-2.5 py-1 text-2xs font-black uppercase tracking-widest text-cyan-300 ring-1 ring-cyan-400/40">
            <Radio size={12} /> HypeDrop LIVE Studio
          </span>
          <span className="hidden rounded-md bg-well px-2 py-1 font-mono text-2xs font-bold text-soft sm:inline">
            {streamQuality}p · {spec.width}×{spec.height}
          </span>
          <span className="hidden rounded-md bg-well px-2 py-1 font-mono text-2xs font-bold text-soft md:inline">
            {isBroadcasting ? `${healthStats.fps ?? '—'} fps` : ' standby'}
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {isBroadcasting && (
            <>
              <span className="flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 text-2xs font-black text-red-300 ring-1 ring-red-400/50">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> REC
              </span>
              <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-bold ring-1 ${broadcastHealth?.level === 'smooth' ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/40' : broadcastHealth?.level === 'waiting' ? 'bg-cyan-500/10 text-cyan-300 ring-cyan-400/40' : 'bg-amber-500/10 text-amber-300 ring-amber-400/40'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${healthLevelColor}`} />
                {broadcastHealth?.label.replace('LIVE • ', '') ?? 'Connecting'}
              </span>
              <span className="rounded-full bg-well px-2.5 py-1 text-2xs font-bold text-cyan-200">
                {broadcastHealth?.viewers ?? 0} {broadcastHealth?.viewers === 1 ? 'viewer' : 'viewers'}
              </span>
            </>
          )}
          {!isBroadcasting && (
            <span className="rounded-full bg-well px-2.5 py-1 text-2xs font-bold text-soft">Offline</span>
          )}
          <button onClick={handleResetLayout} title="Reset Layout" className="btn-glass !px-3 !py-1.5 text-2xs font-bold">
            <RotateCcw size={13} className="inline -mt-0.5" /> Reset Layout
          </button>
          {layoutUndo && (
            <button
              onClick={handleUndoLayout}
              className="animate-pulse rounded-lg bg-violet-500/20 px-3 py-1.5 text-2xs font-black text-violet-200 ring-1 ring-violet-400/50"
              title="Restore the previous studio layout"
            >
              Undo reset
            </button>
          )}
        </div>
      </header>

      {showPrivacyWarning && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-amber-400/30 bg-amber-500/10 px-3 py-2">
          <p className="min-w-0 flex-1 text-2xs font-semibold text-amber-200">
            Screen capture is still visible in {exposedPrivacyScenes.map(s => s.name).join(', ')} - viewers will see your game during those scenes.
          </p>
          <button
            onClick={() => apply(hideScreenCaptureInPrivacyScenes(layout))}
            className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-2xs font-bold text-amber-200 ring-1 ring-amber-400/50 hover:bg-amber-500/30"
          >
            Hide screen capture
          </button>
          <button
            onClick={() => setPrivacyAck(privacySignature)}
            className="rounded-lg bg-well px-2.5 py-1 text-2xs font-bold text-soft ring-1 ring-line hover:text-white"
          >
            Keep my layout
          </button>
        </div>
      )}

      <nav className="studio-compact-tools" aria-label="Studio panels">
        {([['scenes', 'Scenes & sources'], ['audio', 'Audio'], ['chat', 'Chat & health']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={compactPanel === key}
            onClick={() => toggleCompactPanel(key)}>{label}</button>
        ))}
      </nav>
      {/* The compact layout keeps the program preview visible behind the selected panel. */}
      <div data-studio-grid data-compact-panel={compactPanel ?? 'none'} className="grid min-h-0 flex-1 grid-cols-[minmax(130px,18%)_minmax(0,1fr)_minmax(160px,23%)] gap-2 p-2">
        {/* LEFT: SCENES & SOURCES */}
        <div data-studio-column="scenes" className="flex min-h-0 min-w-0 flex-col gap-2">
          <Panel title="Scenes" open={panels.scenes} onToggle={() => togglePanel('scenes')}>
            <div className="flex flex-col gap-1">
              {layout.scenes.map(s => (
                <button
                  key={s.id}
                  onClick={() => apply(setActiveScene(layout, s.id))}
                  onDoubleClick={() => {
                    const name = window.prompt('Scene name', s.name);
                    if (name) apply({ ...layout, scenes: layout.scenes.map(x => x.id === s.id ? { ...x, name: name.trim() || x.name } : x) });
                  }}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${s.id === scene.id ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/50' : 'text-soft hover:bg-white/5 hover:text-white'}`}
                >
                  <span className="truncate">{s.name}</span>
                  {s.id === scene.id && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />}
                </button>
              ))}
              <button
                onClick={() => apply(addScene(layout))}
                className="mt-1 flex items-center justify-center gap-1 rounded-lg border border-dashed border-line px-2 py-1.5 text-2xs font-bold text-soft hover:border-cyan-400/50 hover:text-cyan-300"
              >
                <Plus size={12} /> Add Custom Scene
              </button>
            </div>
          </Panel>

          <Panel
            title="Sources"
            open={panels.sources}
            onToggle={() => togglePanel('sources')}
            actions={
              <div className="flex gap-1">
                {(Object.keys(KIND_LABELS) as StudioLayerKind[]).map(kind => (
                  <button
                    key={kind}
                    title={`Add ${KIND_LABELS[kind]}`}
                    onClick={() => (kind === 'image' ? addImageLayer() : apply(addLayer(layout, scene.id, kind)))}
                    className="rounded p-1 text-soft hover:bg-white/5 hover:text-cyan-300"
                  >
                    {KIND_ICONS[kind]}
                  </button>
                ))}
              </div>
            }
          >
            <div className="flex flex-col gap-1">
              {scene.layers.map((l, index) => (
                <div
                  key={l.id}
                  className={`flex items-center gap-1 rounded-lg px-1.5 py-1 ${l.visible ? 'bg-white/[0.03]' : 'opacity-50'}`}
                >
                  <span className="text-cyan-300/70">{KIND_ICONS[l.kind]}</span>
                  <span className="min-w-0 flex-1 truncate text-2xs font-semibold text-soft" title={l.name}>{l.name}</span>
                  <button title={l.visible ? 'Hide' : 'Show'} onClick={() => apply(toggleLayerVisible(layout, scene.id, l.id))} className="rounded p-1 text-soft hover:text-white">
                    {l.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button title={l.locked ? 'Unlock' : 'Lock'} onClick={() => apply(toggleLayerLocked(layout, scene.id, l.id))} className="rounded p-1 text-soft hover:text-white">
                    {l.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                  <button title="Move up" disabled={index === scene.layers.length - 1} onClick={() => apply(moveLayer(layout, scene.id, l.id, 'up'))} className="rounded p-1 text-soft hover:text-white disabled:opacity-30">
                    <ChevronUp size={13} />
                  </button>
                  <button title="Move down" disabled={index === 0} onClick={() => apply(moveLayer(layout, scene.id, l.id, 'down'))} className="rounded p-1 text-soft hover:text-white disabled:opacity-30">
                    <ChevronDown size={13} />
                  </button>
                  <button title="Remove" onClick={() => apply(removeLayer(layout, scene.id, l.id))} className="rounded p-1 text-soft hover:text-red-300">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              {scene.layers.length === 0 && <p className="text-2xs text-dim">No sources in this scene.</p>}
            </div>
            {scene.layers.some(l => l.kind === 'webcam') && (
              <div className="mt-2 space-y-1.5 border-t border-line/60 pt-2">
                {scene.layers.filter(l => l.kind === 'webcam').map(l => (
                  <div key={l.id} className="flex items-center gap-1.5">
                    <Video size={12} className="shrink-0 text-cyan-300/70" />
                    <select
                      aria-label={`Camera for ${l.name}`}
                      value={l.src || ''}
                      onChange={e => apply(updateLayerImage(layout, scene.id, l.id, e.target.value))}
                      className="h-7 min-w-0 flex-1 rounded-md bg-well px-1.5 text-2xs"
                    >
                      <option value="">Default camera</option>
                      {cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
                    </select>
                    <label className="flex shrink-0 items-center gap-1 text-2xs text-soft" title="Mirror the webcam image">
                      <input
                        type="checkbox"
                        checked={l.mirror === true}
                        onChange={e => apply(updateLayerMirror(layout, scene.id, l.id, e.target.checked))}
                        className="accent-cyan-400"
                      />
                      Mirror
                    </label>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* CENTER: STREAM PREVIEW + AUDIO MIXER */}
        <div data-studio-column="preview" className="flex min-h-0 min-w-0 flex-col gap-2">
          <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-[#0a0f1e]/80 p-2">
            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-1">
              <h2 className="text-2xs font-bold uppercase tracking-widest text-soft">Stream Preview</h2>
              <div className="flex rounded-lg bg-well p-0.5">
                {canvasModes.map(m => (
                  <button
                    key={m.id}
                    onClick={() => apply(setCanvasMode(layout, m.id))}
                    className={`rounded-md px-2.5 py-1 text-2xs font-bold transition-colors ${layout.canvasMode === m.id ? 'bg-iris text-white' : 'text-soft hover:text-white'}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className={`grid min-h-0 flex-1 gap-2 ${layout.canvasMode === 'dual' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {layout.canvasMode !== 'vertical' && <div className="studio-pane-fit">{renderPane('landscape', true)}</div>}
              {layout.canvasMode !== 'landscape' && <div className="studio-pane-fit studio-pane-vertical">{renderPane('vertical', layout.canvasMode === 'vertical')}</div>}
            </div>
              <div className="mt-2 flex shrink-0 items-center justify-between gap-3">
                <select
                  aria-label="Source"
                  value={selectedSource?.id || ''}
                  onMouseDown={() => void refreshCaptureSources()}
                  onChange={e => {
                    const source = sources.find((s: any) => s.id === e.target.value);
                    if (!source) return;
                    if (isBroadcasting) {
                      // While live the swap is confirmed asynchronously: the
                      // picker keeps showing the previous source until the new
                      // capture is actually feeding the program, and a failed
                      // switch leaves the working source selected.
                      void hotSwapCaptureSource(source);
                    } else {
                      chooseSource(e.target.value);
                    }
                  }}
                  className="h-9 min-w-0 flex-1 rounded-lg bg-well px-2.5 text-xs"
                >
                  {sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
                </select>
                {showChecklist && (
                  <button onClick={() => setShowChecklist(false)} className="rounded-lg bg-well px-2.5 py-1.5 text-2xs font-bold text-soft">Hide checklist</button>
                )}
              </div>
          </section>

          {showChecklist && (
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onMouseDown={() => setShowChecklist(false)}>
              <div role="dialog" aria-modal="true" aria-label="Pre-flight checklist" className="w-full max-w-sm" onMouseDown={e => e.stopPropagation()}>
                <PreFlightChecklist hasSource={!!selectedSource} isLive={isBroadcasting} micLive={micAvailable !== false} onClose={() => setShowChecklist(false)} />
              </div>
            </div>
          )}

          <div data-studio-column="audio" className="min-h-0 shrink-0">
          <Panel title="Audio Mixer" open={panels.mixer} onToggle={() => togglePanel('mixer')}>
            <div className="flex flex-col gap-2.5">
              {!isBroadcasting && (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={onTestAudio} className="rounded-lg bg-cyan-500/15 px-2 py-1 text-2xs font-bold text-cyan-200">
                    {audioTesting ? 'Stop audio test' : 'Test audio'}
                  </button>
                  <span className="text-2xs text-soft">{audioTesting ? 'Testing locally' : 'Start a test to see levels'}</span>
                </div>
              )}
              {audioError && audioTesting && <p role="status" className="text-2xs text-amber-300">{audioError}</p>}
              {mixerChannels.map(ch => (
                <div key={ch.key} className="flex items-center gap-2.5">
                  <button onClick={ch.onMute} title={ch.muted ? 'Unmute' : 'Mute'} className={`rounded-lg p-1.5 ${ch.muted ? 'bg-red-500/20 text-red-300' : 'text-soft hover:text-white'}`}>
                    <ch.MuteIcon size={15} />
                  </button>
                  <div className="w-24">
                    <p className="truncate text-2xs font-bold text-soft">{ch.label}</p>
                    {typeof ch.live === 'number' && (
                      <StudioSignalMeter label={ch.label} value={ch.live} muted={ch.muted}
                        active={isBroadcasting || audioTesting} volume={ch.level} />
                    )}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ch.level}
                    onChange={e => ch.onLevel(Number(e.target.value))}
                    aria-label={`${ch.label} volume`}
                    className="min-w-0 flex-1 accent-cyan-400"
                  />
                  <span className="w-7 text-right font-mono text-2xs text-dim">{ch.level}</span>
                </div>
              ))}
              <div className="mt-1 flex flex-wrap gap-1.5 border-t border-line/60 pt-2">
                <button
                  onClick={toggleMicMonitor}
                  className={`rounded-lg px-2 py-1 text-2xs font-bold ring-1 ${micMonitor ? 'bg-violet-500/20 text-violet-200 ring-violet-400/50' : 'bg-well text-soft ring-line'}`}
                  title="Hear your microphone through your speakers (local only)"
                >
                  Mic Monitor {micMonitor ? 'On' : 'Off'}
                </button>
                <button
                  onClick={() => updateAudio({ noiseSuppression: !(audioSettings?.noiseSuppression ?? true) })}
                  className={`rounded-lg px-2 py-1 text-2xs font-bold ring-1 ${(audioSettings?.noiseSuppression ?? true) ? 'bg-cyan-500/15 text-cyan-200 ring-cyan-400/40' : 'bg-well text-soft ring-line'}`}
                  title="Noise suppression on the microphone"
                >
                  Noise Suppression {(audioSettings?.noiseSuppression ?? true) ? 'On' : 'Off'}
                </button>
                <button
                  onClick={() => updateAudio({ noiseThreshold: (audioSettings?.noiseThreshold ?? 8) > 0 ? 0 : 8 })}
                  className={`rounded-lg px-2 py-1 text-2xs font-bold ring-1 ${(audioSettings?.noiseThreshold ?? 8) > 0 ? 'bg-cyan-500/15 text-cyan-200 ring-cyan-400/40' : 'bg-well text-soft ring-line'}`}
                  title="Noise gate on the microphone"
                >
                  Noise Gate {(audioSettings?.noiseThreshold ?? 8) > 0 ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </Panel>
          </div>
        </div>

        {/* RIGHT: LIVE CHAT & STREAM HEALTH */}
        <div data-studio-column="chat" className="flex min-h-0 min-w-0 flex-col gap-2">
          <Panel title="Live Chat" open={panels.chat} onToggle={() => togglePanel('chat')} fill>
            {isBroadcasting ? (
              renderLiveChat(hostChatMessages, () => sendLiveChat(liveHostChatChannelRef.current, setHostChatMessages), 'min-h-0 flex-1', session?.user?.id, liveUsername, true)
            ) : isGuest ? (
              <button onClick={openSignIn} className="w-full rounded-lg bg-signal py-2 text-xs font-bold text-ink">Sign in to comment in Live Chat</button>
            ) : (
              <p className="text-xs text-soft">Chat messages appear here when you go live.</p>
            )}
          </Panel>

          <Panel title="Stream Health" open={panels.health} onToggle={() => togglePanel('health')}>
            <div className="flex flex-col gap-1.5 text-2xs">
              <HealthRow label="Status" value={isBroadcasting ? (broadcastHealth?.label ?? 'Connecting…') : 'Offline'} accent={healthLevelColor} />
              <HealthRow label="Viewers" value={String(broadcastHealth?.viewers ?? 0)} />
              <HealthRow label="Bitrate" value={broadcastHealth?.kbps ? `${(broadcastHealth.kbps / 1000).toFixed(1)} Mbps` : `up to ${(spec.maxBitrate / 1_000_000).toFixed(1)} Mbps target`} />
              <HealthRow label="Frame rate" value={isBroadcasting ? `${broadcastHealth?.fps ?? healthStats.fps ?? '—'} fps` : '—'} />
              <HealthRow label="Quality" value={`${streamQuality}p (${spec.width}×${spec.height})`} />
              <HealthRow label="Dropped frames" value={broadcastHealth?.droppedFrames != null ? String(broadcastHealth.droppedFrames) : '—'} dim={broadcastHealth?.droppedFrames == null} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function HealthRow({ label, value, accent, dim }: { label: string; value: string; accent?: string; dim?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-dim">{label}</span>
      <span className={`flex items-center gap-1.5 font-bold ${dim ? 'text-dim' : 'text-soft'}`}>
        {accent && <span className={`h-1.5 w-1.5 rounded-full ${accent}`} />}
        {value}
      </span>
    </div>
  );
}


function StudioSignalMeter({ label, value, muted, active, volume }: {
  label: string; value: number; muted: boolean; active: boolean; volume: number;
}) {
  const level = active && !muted && volume > 0 && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const percent = Math.round(level * 100);
  return (
    <div className="mt-1">
      <div role="meter" aria-label={`${label} input level`} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={percent} aria-valuetext={muted ? 'Muted' : !active ? 'Not testing' : `${percent} percent`}
        className="h-2 overflow-hidden rounded-full bg-[#26324c]">
        <div className="h-full rounded-full transition-[width] duration-100"
          style={{ width: `${percent}%`, background: 'linear-gradient(90deg, #22c55e, #84cc16 65%, #eab308 82%, #ef4444)' }} />
      </div>
      <span className="text-[10px] text-dim">{muted ? 'Muted' : !active ? 'Inactive' : level >= 0.82 ? 'High level' : 'Input level'}</span>
    </div>
  );
}
