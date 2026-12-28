import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, Check, Link, Maximize, Minimize, User } from 'lucide-react';

type PlayerRefs = {
  videoRef: React.RefObject<HTMLVideoElement>;
  peerRef: React.RefObject<RTCPeerConnection>;
};

function StreamStats({ videoRef, peerRef }: PlayerRefs) {
  const [stats, setStats] = useState({ resolution: '—', fps: '—', bitrate: '—', state: 'Connecting' });

  useEffect(() => {
    let previous: { peer: RTCPeerConnection | null; bytes: number; frames: number; time: number } | null = null;
    let cancelled = false;

    const sample = async () => {
      const peer = peerRef.current;
      const video = videoRef.current;
      let bytes = 0;
      let frames = 0;
      (await peer?.getStats())?.forEach(report => {
        if (report.type !== 'inbound-rtp') return;
        bytes += report.bytesReceived ?? 0;
        if (report.kind === 'video') frames = report.framesDecoded ?? 0;
      });
      if (cancelled) return;
      const time = performance.now();
      // Rates need two samples from the same connection.
      const last = previous?.peer === peer ? previous : null;
      const seconds = last ? (time - last.time) / 1000 : 0;
      const connection = peer?.connectionState;
      setStats({
        resolution: video?.videoWidth ? `${video.videoWidth}x${video.videoHeight}` : '—',
        fps: last ? String(Math.round((frames - last.frames) / seconds)) : '—',
        bitrate: last ? `${Math.round(((bytes - last.bytes) * 8) / seconds / 1000)} kbps` : '—',
        state: connection === 'connected' ? 'Connected'
          : connection === 'failed' || connection === 'disconnected' ? 'Disconnected'
          : 'Connecting'
      });
      previous = { peer, bytes, frames, time };
    };

    void sample();
    const interval = window.setInterval(sample, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [peerRef, videoRef]);

  return (
    <div className="absolute top-4 right-4 w-44 px-3 py-2 rounded-lg bg-black/65 text-[10px] font-mono leading-5 pointer-events-none">
      <p className="font-bold text-cyan-300">Stream Stats</p>
      {[
        ['Resolution', stats.resolution],
        ['FPS', stats.fps],
        ['Bitrate', stats.bitrate],
        ['State', stats.state]
      ].map(([label, value]) => (
        <p key={label} className="flex justify-between gap-2"><span className="text-[#A1A4B0]">{label}</span><span>{value}</span></p>
      ))}
    </div>
  );
}

type Props = PlayerRefs & { username: string; onViewProfile: () => void };

/** Right-click menu for the viewer's player. Must be rendered inside its `data-player` container. */
export default function ViewerContextMenu({ username, videoRef, peerRef, onViewProfile }: Props) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const player = anchorRef.current?.closest('[data-player]');
    const open = (event: Event) => {
      event.preventDefault();
      const { clientX, clientY, target } = event as MouseEvent;
      if (!menuRef.current?.contains(target as Node)) setPosition({ x: clientX, y: clientY });
    };
    player?.addEventListener('contextmenu', open);
    return () => player?.removeEventListener('contextmenu', open);
  }, []);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !position) return;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(position.x, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(position.y, window.innerHeight - height - 8))}px`;
  }, [position]);

  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const outside = (event: Event) => { if (!menuRef.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    // Only scrolling that moves the player; the chat list scrolls on its own.
    const scroll = (event: Event) => { if ((event.target as Node).contains(anchorRef.current)) close(); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    document.addEventListener('scroll', scroll, true);
    document.addEventListener('fullscreenchange', close);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('scroll', scroll, true);
      document.removeEventListener('fullscreenchange', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [position]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function copyWatchLink() {
    try {
      await navigator.clipboard.writeText(`https://hyped-rob-run-tracker.pages.dev/live/?user=${encodeURIComponent(username)}`);
      setNotice('Watch link copied!');
    } catch {
      setNotice('Could not copy the link.');
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void anchorRef.current?.closest('[data-player]')?.requestFullscreen();
  }

  const isFullscreen = !!document.fullscreenElement;
  const items = [
    { label: 'Copy Watch Link', Icon: Link, run: () => void copyWatchLink() },
    { label: isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen', Icon: isFullscreen ? Minimize : Maximize, run: toggleFullscreen },
    { label: 'View Creator Profile', Icon: User, run: onViewProfile },
    { label: 'Stream Stats', Icon: Activity, run: () => setShowStats(shown => !shown), checked: showStats }
  ];

  return (
    <>
      <span ref={anchorRef} hidden />
      {showStats && <StreamStats videoRef={videoRef} peerRef={peerRef} />}
      {notice && (
        <div role="status" className="absolute bottom-16 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1.5 rounded-full bg-black/80 text-xs font-bold text-emerald-300">
          {notice}
        </div>
      )}
      {position && (
        <div ref={menuRef} role="menu" className="fixed z-[95] w-56 p-1.5 rounded-xl bg-[#12141C] border border-[#2D3039] shadow-2xl">
          {items.map(({ label, Icon, run, checked }) => (
            <button
              key={label}
              type="button"
              role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={checked}
              onClick={() => { setPosition(null); run(); }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-white hover:bg-cyan-600/25"
            >
              <Icon size={14} className="text-[#A1A4B0]" />
              <span className="flex-1">{label}</span>
              {checked && <Check size={14} className="text-cyan-300" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
