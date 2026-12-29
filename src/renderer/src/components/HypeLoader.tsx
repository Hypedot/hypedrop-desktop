import React from 'react';
import { Sparkles, Zap } from 'lucide-react';

type Props = {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
};

export default function HypeLoader({ label = 'Loading HypeDrop Studio...', size = 'md' }: Props) {
  const dim = size === 'sm' ? 40 : size === 'lg' ? 96 : 64;
  const boltSize = size === 'sm' ? 16 : size === 'lg' ? 32 : 22;

  return (
    <div className="flex flex-col items-center justify-center p-6 select-none" role="status" aria-label={label}>
      <div className="relative flex items-center justify-center" style={{ width: dim * 1.8, height: dim }}>
        {/* Mix-blend-screen overlap container with glowing orbs */}
        <div className="absolute inset-0 flex items-center justify-center mix-blend-screen pointer-events-none">
          <div
            className="absolute rounded-full animate-orbit-cyan opacity-85 blur-md"
            style={{
              width: dim,
              height: dim,
              background: 'radial-gradient(circle, #22d3ee 0%, rgba(34,211,238,0.2) 70%, transparent 100%)',
              boxShadow: '0 0 24px #22d3ee'
            }}
          />
          <div
            className="absolute rounded-full animate-orbit-coral opacity-85 blur-md"
            style={{
              width: dim,
              height: dim,
              background: 'radial-gradient(circle, #fb7185 0%, #facc15 50%, rgba(251,113,133,0.15) 80%, transparent 100%)',
              boxShadow: '0 0 24px #fb7185'
            }}
          />
        </div>

        {/* Central HypeDrop micro-bolt icon */}
        <div className="relative z-10 flex items-center justify-center w-10 h-10 rounded-xl bg-[#080a0f]/90 border border-cyan-500/40 shadow-[0_0_15px_rgba(34,211,238,0.35)] animate-pulse">
          <Zap size={boltSize} className="text-cyan-400 drop-shadow-[0_0_8px_#22d3ee]" />
        </div>
      </div>

      {label && (
        <div className="mt-4 flex items-center gap-2">
          <Sparkles size={14} className="text-cyan-400 animate-spin" />
          <span className="text-xs font-bold tracking-wider text-cyan-200 uppercase">{label}</span>
        </div>
      )}

      <style>{`
        @keyframes orbitCyan {
          0%, 100% { transform: translateX(-24px) scale(0.95); z-index: 1; }
          50% { transform: translateX(24px) scale(1.1); z-index: 20; filter: brightness(1.2); }
        }
        @keyframes orbitCoral {
          0%, 100% { transform: translateX(24px) scale(1.1); z-index: 20; filter: brightness(1.2); }
          50% { transform: translateX(-24px) scale(0.95); z-index: 1; }
        }
        .animate-orbit-cyan {
          animation: orbitCyan 2.2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
        }
        .animate-orbit-coral {
          animation: orbitCoral 2.2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
        }
      `}</style>
    </div>
  );
}
