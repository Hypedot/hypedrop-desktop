import React from 'react';
import type { ActivitySnapshot } from '../lib/activity';

export default function StreakWidget({ activity }: { activity: ActivitySnapshot }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-soft">Day streak</h3>
      <p className="numerals mt-3 text-5xl">{activity.streak}</p>
      <div className="mt-5 grid max-w-[260px] grid-cols-7 gap-1.5">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => (
          <div key={day} title={activity.activeByDay[index] ? `${day}: active` : day}>
            <div className={`h-1.5 rounded-full ${activity.activeByDay[index] ? 'bg-beam' : 'bg-raised'}`} />
            <span className="mt-1.5 block text-2xs text-dim">{day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
