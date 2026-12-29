import React from 'react';
import { Camera, Gamepad2, Info, Keyboard } from 'lucide-react';

export default function HubViews({ ctx }: { ctx: any }) {
  const { capture, text,  activeView, setActiveView } = ctx;

  const views = [
    { id: 'capture', label: 'Capture', icon: Camera },
    { id: 'quest', label: 'Quests', icon: Gamepad2 },
    { id: 'help', label: 'Help', icon: Info },
    { id: 'keyboard', label: 'Shortcuts', icon: Keyboard }
  ];

  return (
    <>
      {views.map(view => activeView === view.id && (
        <div key={view.id} className="max-w-6xl mx-auto p-6 bg-[#0D0E12] border border-[#1A1C23] rounded-2xl">
          <h2 className="text-xl font-bold">{view.label}</h2>
          <p className="text-xs text-[#5E626F] mt-2">Placeholder for {view.label} View</p>
        </div>
      ))}
    </>
  );
}
