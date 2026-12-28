import React, { useEffect, useState } from "react";
import { Trash2, ExternalLink, Play, Globe } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function CommunityFeed({ session, isModerator }: { session: any; isModerator: boolean }) {
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCommunityClips();
  }, []);

  async function fetchCommunityClips() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('clips')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setClips(data || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load community clips');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteClip(clip: any) {
    if (!confirm(`Are you sure you want to delete "${clip.title || 'Untitled Clip'}"?`)) return;

    try {
      // 1. Delete file from storage bucket if file_path or storage path exists
      if (clip.file_path) {
        // extract filename or path relative to clips bucket
        const pathParts = clip.file_path.split('/clips/');
        const storagePath = pathParts.length > 1 ? pathParts[1] : clip.file_path;
        await supabase.storage.from('clips').remove([storagePath]);
      }

      // 2. Delete row from public.clips
      const { error } = await supabase
        .from('clips')
        .delete()
        .eq('id', clip.id);

      if (error) throw error;

      setClips(clips.filter(c => c.id !== clip.id));
    } catch (err: any) {
      alert('Failed to delete clip: ' + (err?.message || String(err)));
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><Globe className="text-cyan-400" size={24} /> Community Feed</h2>
          <p className="text-xs text-[#5E626F] mt-1">Explore and watch recent gaming clips shared by the HypeDrop community.</p>
        </div>
        <button onClick={fetchCommunityClips} className="px-3 py-1.5 bg-[#1A1C23] hover:bg-[#252832] border border-[#2D3039] rounded-lg text-xs font-medium transition-colors">
          Refresh Feed
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-900/40 border border-red-500/40 rounded-xl text-red-300 text-xs">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#5E626F] text-sm">Loading community clips...</div>
      ) : clips.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-[#5E626F] gap-2">
          <Globe size={40} className="opacity-40" />
          <p className="text-sm">No community clips found yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {clips.map(clip => {
            const isOwner = session?.user?.id && clip.user_id === session.user.id;
            const canDelete = isOwner || isModerator;
            const videoUrl = clip.video_url || clip.url || clip.clip_url || (clip.storage_path ? supabase.storage.from('clips').getPublicUrl(clip.storage_path).data.publicUrl : '') || (clip.file_path ? (clip.file_path.startsWith('http') ? clip.file_path : supabase.storage.from('clips').getPublicUrl(clip.file_path).data.publicUrl) : '');
            const isMp4 = clip.file_path?.toLowerCase().endsWith('.mp4') || clip.title?.toLowerCase().includes('mp4') || videoUrl.toLowerCase().includes('.mp4');

            return (
              <div key={clip.id} className="bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden flex flex-col shadow-lg">
                <div className="aspect-video bg-black relative group">
                  <video 
                    src={videoUrl} 
                    controls 
                    className="w-full h-full object-cover"
                    preload="metadata"
                    playsInline
                    onError={(e) => console.error('[Clip Video Error]', videoUrl, e)}
                  />
                  {isMp4 && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/70 backdrop-blur-md text-[10px] font-semibold text-cyan-400 rounded border border-cyan-500/30">
                      Captured with HypeDrop
                    </span>
                  )}
                </div>
                <div className="p-4 flex flex-col flex-1 gap-3">
                  <div>
                    <h3 className="font-semibold text-sm text-white truncate">{clip.title || 'Untitled Clip'}</h3>
                    <div className="flex items-center justify-between text-[11px] text-[#5E626F] mt-1">
                      <span>{clip.discord_handle || clip.region || 'HypeDrop Player'}</span>
                      <span>{new Date(clip.created_at || Date.now()).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {canDelete && (
                    <div className="mt-auto pt-2 border-t border-[#2D3039] flex items-center justify-between">
                      <span className="text-[10px] text-amber-400 font-medium">{isOwner ? 'Your Clip' : 'Moderator Privilege'}</span>
                      <button 
                        onClick={() => handleDeleteClip(clip)}
                        className="flex items-center gap-1 px-2.5 py-1 bg-red-900/30 hover:bg-red-900/60 border border-red-500/30 text-red-400 rounded-lg text-xs font-medium transition-colors"
                      >
                        <Trash2 size={13} /><span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}