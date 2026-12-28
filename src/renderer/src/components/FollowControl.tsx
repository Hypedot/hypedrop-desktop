import React, { useState } from 'react';
import type { FollowState } from '../lib/follows';

export const followerLabel = (count: number | null) =>
  count === null ? '— followers' : `${count} follower${count === 1 ? '' : 's'}`;

type Props = { follow: FollowState; signedIn: boolean; isOwn: boolean; onSignIn: () => void };

/** Follower count and Follow button shown under the player. */
export default function FollowControl({ follow, signedIn, isOwn, onSignIn }: Props) {
  const [prompted, setPrompted] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-xs text-[#A1A4B0]">{followerLabel(follow.count)}</span>
      {!isOwn && (
        <button
          onClick={() => (signedIn ? follow.toggleFollow() : setPrompted(true))}
          disabled={follow.busy}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold disabled:opacity-60 ${follow.following ? 'bg-[#252832] text-cyan-300' : 'bg-cyan-600 hover:bg-cyan-500 text-white'}`}
        >
          {follow.following ? 'Following' : 'Follow'}
        </button>
      )}
      {!signedIn && prompted && (
        <button onClick={onSignIn} className="text-xs font-bold text-amber-300 underline">Sign in to follow</button>
      )}
      {follow.error && <span className="text-xs text-[#FF4655]">{follow.error}</span>}
    </div>
  );
}
