import React, { useEffect, useState } from 'react';

export function GuestStreamWelcome() {
  return (
    <div className="flex flex-col items-center justify-center p-8 bg-[#0D0E12] border border-[#2D3039] rounded-xl text-center">
      <h2 className="text-lg font-bold text-white mb-2">Welcome to HypeDrop LIVE</h2>
      <p className="text-sm text-[#5E626F] mb-4">Sign in to start your broadcast or engage with the community.</p>
    </div>
  );
}

export function PreLiveLawsModal({ isOpen, onClose, onConfirm }: { isOpen: boolean, onClose: () => void, onConfirm: () => void }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
      <div className="w-full max-w-lg rounded-2xl border border-[#2D3039] bg-[#080a0f] p-6 text-center">
        <h2 className="text-xl font-bold text-white mb-4">Local Law Compliance</h2>
        <p className="text-sm text-[#A1A4B0] mb-6">
          Please ensure your LIVE stream complies with applicable local laws, copyright rules, and online privacy regulations. Streaming illegal content, private personal data, or restricted/sensitive locations is strictly prohibited and may result in account suspension or legal liability.
        </p>
        <button onClick={onConfirm} className="w-full py-3 bg-cyan-600 rounded-lg text-sm font-bold hover:bg-cyan-500">
          Got it
        </button>
      </div>
    </div>
  );
}

export function PreFlightChecklist({ hasSource, isLive, micLive, onClose }: {
  hasSource: boolean; isLive: boolean; micLive: boolean; onClose: () => void;
}) {
  const [micFound, setMicFound] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const checkMic = () => void navigator.mediaDevices.enumerateDevices()
      .then(devices => setMicFound(devices.some(device => device.kind === 'audioinput')))
      .catch(() => setMicFound(false));
    const checkNetwork = () => setOnline(navigator.onLine);
    checkMic();
    navigator.mediaDevices.addEventListener('devicechange', checkMic);
    window.addEventListener('online', checkNetwork);
    window.addEventListener('offline', checkNetwork);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', checkMic);
      window.removeEventListener('online', checkNetwork);
      window.removeEventListener('offline', checkNetwork);
    };
  }, []);

  const micReady = isLive ? micLive : micFound;
  return (
    <div className="w-full bg-[#080a0f] border border-[#2D3039] rounded-xl p-4 pointer-events-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-white">Pre-Flight Checklist</h3>
        <button onClick={onClose}><span className="text-[#5E626F]">✕</span></button>
      </div>
      <div className="space-y-2">
        {[
          { label: 'Microphone', ok: micReady, status: micReady ? 'connected' : 'not found' },
          { label: 'Internet', ok: online, status: online ? 'connected' : 'offline' },
          { label: 'Capture source', ok: hasSource, status: hasSource ? 'selected' : 'choose one' }
        ].map((item, i) => (
          <div key={i} className="flex items-center justify-between text-xs p-2 bg-[#1A1C23] rounded">
            <span className="text-[#A1A4B0]">{item.label}</span>
            <span className={item.ok ? "text-emerald-400" : "text-amber-400"}>{item.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
