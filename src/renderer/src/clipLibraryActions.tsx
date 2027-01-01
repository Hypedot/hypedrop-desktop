import { openCaptureFile } from "./lib/captureFile";
import { removePublishedClip } from "./lib/communityClip";
import { supabase } from "./lib/supabase";
import type { AppBindings } from './useAppState';

type ClipLibraryBindings = Pick<AppBindings,
  | 'awardXp' | 'compressedVideo' | 'formData' | 'isPublishing'
  | 'libraryData' | 'openSignIn' | 'playConfiguredChime' | 'progression'
  | 'qualitySettings' | 'scrollRef' | 'session' | 'setActiveView'
  | 'setCompressedVideo' | 'setDiskSpace' | 'setErrorBanner' | 'setFormData'
  | 'setIsPublishing' | 'setLibraryData' | 'setLibraryLoaded' | 'setStatusMessage'
  | 'setSuccessBanner' | 'setTrimmingClip' | 'trackQuestProgress' | 'truncateError'
>;

/** ClipLibrary actions. Dependencies are listed in the binding type below. */
export function createClipLibraryActions(getContext: () => ClipLibraryBindings) {
  async function refreshLibrary() {
    const { setLibraryData, setLibraryLoaded } = getContext();
    const data = await window.electronAPI.listLibrary();
    setLibraryData(data);
    setLibraryLoaded(true);
  }

  async function refreshDiskSpace() {
    const { setDiskSpace } = getContext();
    try {
      setDiskSpace(await window.electronAPI.getDiskSpace());
    } catch (err) {
      console.error('Failed to read disk space:', err);
    }
  }

  function formatBytes(bytes: number) {
    if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`;
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${bytes} B`;
  }

  async function saveRecording(file: Awaited<ReturnType<typeof openCaptureFile>>, duration: number) {
    const { setStatusMessage, playConfiguredChime, qualitySettings, trackQuestProgress, progression, setErrorBanner, setActiveView, truncateError } = getContext();
    try {
      setStatusMessage("SAVING RAW CAPTURE...");
      const raw = await file.finish();
      playConfiguredChime('clip');
      setStatusMessage("COMPRESSING...");
      const compressed = await window.electronAPI!.compressVideo({
        inputPath: raw.filePath,
        outputPath: raw.filePath.replace(/\.webm$/, ".mp4"),
        duration,
        quality: qualitySettings
      });
      const libraryEntry = await window.electronAPI!.saveClip({
        filePath: compressed.path,
        title: `Capture ${new Date().toLocaleTimeString()}`,
        durationSec: Math.round(duration),
        source: 'capture',
        temporary: true
      });
      trackQuestProgress('clip_saved');
      progression.track('clips');
      openInPublisher({ path: libraryEntry.filePath, size: compressed.size, libraryId: libraryEntry.id }, libraryEntry.title);
      setStatusMessage("READY TO PREVIEW & PUBLISH");
      if (raw.incomplete) setErrorBanner('The disk stopped accepting data, so the end of this recording is missing. Check your free space.');
      refreshLibrary();
      setActiveView('capture');
    } catch (err: any) {
      setErrorBanner("Error: " + truncateError(err));
      setStatusMessage("");
    }
  }

  function openInPublisher(video: { path: string; size?: number; libraryId?: string; publishedUrl?: string | null; durationSec?: number; source?: string }, title: string) {
    const { setCompressedVideo, setFormData } = getContext();
    setCompressedVideo(video);
    setFormData(current => ({ ...current, title }));
  }

  function clipActions(clip: any) {
    const { setActiveView, scrollRef, setTrimmingClip, setSuccessBanner } = getContext();
    return {
      onOpen: () => {
        openInPublisher({ path: clip.filePath, size: clip.size || 0, libraryId: clip.id, publishedUrl: clip.publishedUrl, durationSec: clip.durationSec, source: clip.source }, clip.title);
        setActiveView('capture');
        scrollRef.current?.scrollTo(0, 0);
      },
      onFavorite: () => void toggleFavorite(clip.id),
      onTrim: () => setTrimmingClip(clip),
      onHypeTrim: () => {
        const maxSec = 60;
        const duration = Number(clip.durationSec) || 0;
        const endSec = duration > maxSec ? maxSec : duration;
        setTrimmingClip({ ...clip, durationSec: endSec, maxSec, startSec: 0, hypeTrim: true });
      },
      onDelete: () => void deleteClip(clip.id),
      onCopyLink: () => {
        void navigator.clipboard.writeText(clip.publishedUrl);
        setSuccessBanner('Link copied!');
        setTimeout(() => setSuccessBanner(null), 2500);
      }
    };
  }

  function requireAccount(action: string) {
    const { session, setErrorBanner, openSignIn } = getContext();
    if (session?.user) return true;
    setErrorBanner(`${action} needs an account. Sign in or create one — your local clips stay right where they are.`);
    openSignIn();
    return false;
  }

  async function handlePublish(postToHypeReel = false) {
    const { compressedVideo, isPublishing, formData, setErrorBanner, setSuccessBanner, setIsPublishing, libraryData, session, setCompressedVideo, progression, awardXp, truncateError } = getContext();
    if (!compressedVideo || isPublishing) return;
    if (!requireAccount('Publishing clips')) return;
    if (!formData.title.trim()) {
      setErrorBanner('Give the clip a title before publishing.');
      return;
    }
    localStorage.setItem("discordHandle", formData.discordHandle);
    localStorage.setItem("webhookUrl", formData.webhookUrl);
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsPublishing(true);
    try {
      const libraryClip = libraryData.clips.find(clip => clip.id === compressedVideo.libraryId);
      const result = await window.electronAPI!.publishClip({
        filePath: compressedVideo.path,
        clipId: compressedVideo.libraryId,
        userId: session?.user?.id,
        accessToken: session?.access_token,
        ...formData,
        title: formData.title.trim(),
        durationSec: compressedVideo.durationSec ?? libraryClip?.durationSec,
        isHypereel: postToHypeReel,
        aspectRatio: compressedVideo.source === 'hypereel' ? '9:16' : '16:9'
      });
      setCompressedVideo((current: any) => current?.path === compressedVideo.path ? { ...current, publishedUrl: result.publicUrl } : current);
      setSuccessBanner(result.discord === 'sent' ? "Published to HypeDrop & Discord!" : "Published to HypeDrop!");
      if (result.discord === 'failed') setErrorBanner('The clip is online, but the Discord post failed. Check the webhook URL.');
      if (result.discord === 'unknown') setErrorBanner('The clip is online, but Discord did not confirm the post. Look in the channel before you post it there yourself.');
      progression.track('publishes');
      refreshLibrary();
      // The clip is already online, so a problem with XP must not look like a failed upload.
      awardXp(100).catch(err => console.warn('[XP] Publish reward failed:', err));
    } catch (err: any) {
      setErrorBanner("Publishing failed: " + truncateError(err));
    } finally {
      setIsPublishing(false);
    }
  }

  async function unpublishClip() {
    const { compressedVideo, session, isPublishing, setIsPublishing, setCompressedVideo, setErrorBanner, setSuccessBanner, truncateError } = getContext();
    const url = compressedVideo?.publishedUrl;
    if (!url || isPublishing) return;
    if (!requireAccount('Removing a published clip')) return;
    if (!confirm('Remove this clip from HypeDrop? Links to it stop working. The clip on this PC stays in your library.')) return;
    setErrorBanner(null);
    setIsPublishing(true);
    try {
      const complete = await removePublishedClip(supabase, url, session.user.id);
      if (compressedVideo.libraryId) await window.electronAPI.markUnpublished(compressedVideo.libraryId);
      setCompressedVideo((current: any) => current?.path === compressedVideo.path ? { ...current, publishedUrl: null } : current);
      if (complete) {
        setSuccessBanner('Removed from HypeDrop.');
        setTimeout(() => setSuccessBanner(null), 3000);
      } else {
        setErrorBanner('The clip is off HypeDrop, but its video could not be removed, so old links may still work. Please tell the HypeDrop team.');
      }
      refreshLibrary();
    } catch (err: any) {
      setErrorBanner(`The clip could not be removed: ${truncateError(err)}`);
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleImport() {
    const { setActiveView, setErrorBanner, truncateError } = getContext();
    try {
      const entry = await window.electronAPI.importClip();
      if (!entry) return;
      refreshLibrary();
      openInPublisher({ path: entry.filePath, libraryId: entry.id }, entry.title);
      setActiveView('capture');
    } catch (err: any) {
      setErrorBanner(`The video could not be imported: ${truncateError(err)}`);
    }
  }

  async function resolveAutoClip(id: string, keep: boolean) {
    const { trackQuestProgress, progression, setSuccessBanner, setErrorBanner, truncateError } = getContext();
    try {
      await window.electronAPI.resolveAutoClip?.(id, keep);
      await refreshLibrary();
      if (keep) {
        trackQuestProgress('clip_saved');
        progression.track('clips');
        setSuccessBanner('Auto-Clip kept in your library.');
      } else {
        setSuccessBanner('Auto-Clip discarded.');
      }
      setTimeout(() => setSuccessBanner(null), 3000);
    } catch (err: any) {
      setErrorBanner(truncateError(err));
    }
  }

  async function toggleFavorite(id: string) {
    const { libraryData, progression } = getContext();
    const starred = libraryData.clips.find(clip => clip.id === id)?.favorite;
    await window.electronAPI.toggleFavorite(id);
    if (!starred) progression.trackStar(id);
    refreshLibrary();
  }

  async function deleteClip(id: string) {
    const { compressedVideo, libraryData, setCompressedVideo, setErrorBanner, truncateError } = getContext();
    const marked = libraryData.clips.find((clip: any) => clip.id === id)?.markers?.length;
    if (confirm(marked
      ? 'Delete this stream? Its marked moments are deleted with it. Highlights you already saved stay in your library.'
      : 'Are you sure you want to delete this clip?')) {
      if (compressedVideo?.libraryId === id) setCompressedVideo(null);
      try {
        await window.electronAPI.deleteClip(id);
      } catch (err) {
        setErrorBanner(truncateError(err));
      }
      refreshLibrary();
    }
  }

  return { refreshLibrary, refreshDiskSpace, formatBytes, saveRecording, openInPublisher, clipActions, requireAccount, handlePublish, handleImport, resolveAutoClip, toggleFavorite, deleteClip, unpublishClip };
}
