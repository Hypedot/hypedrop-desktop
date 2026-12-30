import React from 'react';
import { AlertTriangle, ArrowDownToLine, ExternalLink, RefreshCw } from 'lucide-react';

type Props = {
  state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error';
  version: string | null;
  percent: number;
  blocked: boolean;
  error?: string | null;
  onDownload: () => void;
  onInstall: () => void;
  onDownloadInstaller: () => void;
};

const base = 'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-2xs font-bold';

export default function UpdatePill({ state, version, percent, blocked, error, onDownload, onInstall, onDownloadInstaller }: Props) {
  if (state === 'available') {
    return (
      <button onClick={onDownload} className={`${base} border-amber-500/50 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30`}>
        <ArrowDownToLine size={12} /> Download {version ? `v${version}` : 'update'}
      </button>
    );
  }
  if (state === 'downloading') {
    return (
      <span role="status" className={`${base} border-cyan-500/40 bg-cyan-500/10 text-cyan-300`}>
        <RefreshCw size={12} className="animate-spin" /> Downloading {percent}%
      </span>
    );
  }
  if (state === 'downloaded') {
    return (
      <button
        onClick={onInstall}
        disabled={blocked}
        title={blocked ? 'Finish recording, streaming, watching or saving first' : undefined}
        className={`${base} border-emerald-500/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50`}
      >
        <RefreshCw size={12} /> Restart to update
      </button>
    );
  }
  if (state === 'error') {
    return (
      <span
        title={error || 'Update failed'}
        className={`${base} border-red-500/50 bg-red-500/15 text-red-300`}
      >
        <AlertTriangle size={12} /> Update failed
        <button
          onClick={onDownloadInstaller}
          className="ml-1 flex items-center gap-1 rounded-full border border-red-400/50 bg-red-500/20 px-2 py-0.5 hover:bg-red-500/30"
        >
          <ExternalLink size={11} /> Download Installer
        </button>
      </span>
    );
  }
  return null;
}
