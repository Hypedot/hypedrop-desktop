import React from 'react';
import { Flame } from 'lucide-react';
import type { ActivitySnapshot } from '../lib/activity';

export default function StreakWidget({ activity }: { activity: ActivitySnapshot }) {
  return (
    <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-2xl">
      <div className="flex items-center gap-2 text-amber-300">
        <Flame size={18} />
        <h3 className="text-sm font-semibold">Daily Activity Streak</h3>
      </div>
      <p className="text-2xl font-black mt-3">{activity.streak} day streak</p>
      <div className="grid grid-cols-7 gap-1 mt-4">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => (
          <div key={day} className="text-center">
            <div className={`mx-auto w-6 h-6 rounded-full flex items-center justify-center ${activity.activeByDay[index] ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.35)]' : 'bg-[#2D3039] text-[#5E626F]'}`}>
              {activity.activeByDay[index] ? <Flame size={12} /> : <span className="w-1 h-1 rounded-full bg-[#5E626F]" />}
            </div>
            <span className="text-[8px] text-[#5E626F]">{day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
