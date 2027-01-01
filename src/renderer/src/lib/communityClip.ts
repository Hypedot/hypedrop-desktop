const PUBLIC_CLIPS = '/storage/v1/object/public/clips/';

/** Where the video of a community clip is stored in the `clips` bucket, or null when it is kept elsewhere. */
export function clipStoragePath(clip: { storage_path?: string | null; file_path?: string | null; video_url?: string | null }): string | null {
  for (const value of [clip.storage_path, clip.file_path, clip.video_url]) {
    if (!value) continue;
    if (!/^https?:/i.test(value)) return value.replace(/^\/?(?:clips\/)?/, '') || null;
    try {
      const { pathname } = new URL(value);
      if (pathname.startsWith(PUBLIC_CLIPS)) return decodeURIComponent(pathname.slice(PUBLIC_CLIPS.length)) || null;
    } catch { /* not a usable address */ }
  }
  return null;
}

/** Removes a community clip and its video. Resolves to false when the clip is gone but its video is not. */
export async function removeCommunityClip(db: any, clip: any): Promise<boolean> {
  // The server quietly skips rows the player may not delete, so ask which ones it removed.
  const { data, error } = await db.from('clips').delete().eq('id', clip.id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('You cannot delete this clip.');

  const path = clipStoragePath(clip);
  if (!path) return true;
  // Another post can show the same video.
  if (clip.video_url) {
    const shared = await db.from('clips').select('id').eq('video_url', clip.video_url).limit(1);
    if (shared.error) return false;
    if (shared.data?.length) return true;
  }
  const removed = await db.storage.from('clips').remove([path]);
  if (!removed.error && removed.data?.length) return true;
  console.warn('[Community] The video of a deleted clip is still stored:', path, removed.error?.message || '');
  return false;
}

/** Takes the player's own published clip offline. Resolves like removeCommunityClip. */
export async function removePublishedClip(db: any, url: string, userId: string): Promise<boolean> {
  const { data, error } = await db.from('clips').select('*').eq('video_url', url).limit(10);
  if (error) throw error;
  // Gone already, for example removed by a moderator or from another PC.
  if (!data?.length) return true;
  const own = data.filter((clip: any) => clip.user_id === userId);
  if (!own.length) throw new Error('This clip was published from another account. Sign in with that account to remove it.');
  let complete = true;
  for (const clip of own) complete = await removeCommunityClip(db, clip) && complete;
  return complete;
}
