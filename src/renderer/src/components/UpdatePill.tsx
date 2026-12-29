import React from 'react';
import { ArrowDownToLine, RefreshCw } from 'lucide-react';

type Props = {
  state: 'idle' | 'available' | 'downloading' | 'downloaded';
  version: string | null;
  percent: number;
  blocked: boolean;
  onDownload: () => void;
  onInstall: () => void;
};

const base = 'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold';

export default function UpdatePill({ state, version, percent, blocked, onDownload, onInstall }: Props) {
  if (state === 'available') {
    return (
      <button onClick={onDownload} className={`${base} border-amber-500/50 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30`}>
        <ArrowDownToLine size={12} /> Download {version ? `v${version}` : 'update'}
      </button>
    );
  }
  if (state === 'downloading') {
    return (
      <span role="status" className={`${base} border-cyan-500/40 bg-cyan-500/10 text-cyan-300 tabular-nums`}>
        <RefreshCw size={12} className="animate-spin" /> Downloading {percent}%
      </span>
    );
  }
  if (state === 'downloaded') {
    return (
      <button
        onClick={onInstall}
        disabled={blocked}
        title={blocked ? 'Finish recording or streaming first' : undefined}
        className={`${base} border-emerald-500/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50`}
      >
        <RefreshCw size={12} /> Restart to update
      </button>
    );
  }
  return null;
}
