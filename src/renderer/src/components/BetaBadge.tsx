import React from 'react';

/** Invite-only BETA TESTER tag, shown on profiles, clips, chat and the leaderboard. */
export default function BetaBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-violet-400/50 bg-violet-500/15 px-1.5 py-px text-2xs font-extrabold tracking-wide text-violet-300 ${className}`}
      title="Invite-only Beta Tester"
    >
      BETA TESTER
    </span>
  );
}
