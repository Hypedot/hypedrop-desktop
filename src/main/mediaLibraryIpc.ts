import { BrowserWindow, ipcMain, dialog } from 'electron';
import { join, basename, dirname, resolve } from 'path';
import fs from 'fs';
import os from 'os';
import ffmpeg from 'fluent-ffmpeg';
import axios from 'axios';
import FormData from 'form-data';
import type { SupabaseClient } from '@supabase/supabase-js';
import { encodeWithFallback, lastVideoTimestamp } from './encoding';
import { showMarkerToast } from './markerToast';
import { unsavedClips } from './unsavedClips';
import { DB } from '../shared/serverNames';
import { fileJobs } from './fileJobs';
import { importVideo, type Probe } from './importVideo';
import { createPublishJournal, discordFailure, publishClip, type DiscordResult } from './publishClip';
import { addMarker, markersWithin, type StreamMarker } from './streamMarkers';

let liveRecordingTempPath: string | null = null;
let liveRecordingWriteStream: fs.WriteStream | null = null;
let liveRecordingWriteFailed = false;
let activeLiveFfmpeg: any = null;
let liveSaveCancelled = false;
// Moments marked in the current stream recording. They are saved with it.
let liveMarkers: StreamMarker[] = [];
// A finished stream recording the player was offered to save or discard.
let offeredLiveRecording: string | null = null;
let rendererGone = false;
const activeMainSaves = new Set<string>();

// Recordings in progress. They go straight to disk, so length is limited by free space, not memory.
const captureFiles = new Map<string, { path: string; stream: fs.WriteStream }>();
let captureCounter = 0;

const MIN_CAPTURE_BYTES = 10240;
const TOO_SHORT = 'Capture was too short or interrupted — please record for at least 2 seconds.';
const DISCORD_UPLOAD_LIMIT = 9.5 * 1024 * 1024;

function isTempCapture(filePath: string) {
  return dirname(resolve(filePath)) === resolve(os.tmpdir()) && basename(filePath).startsWith('raw_');
}

function hasWebmHeader(head: Uint8Array) {
  return head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
}

export function hasActiveLiveFfmpeg() {
  return !!activeLiveFfmpeg;
}

/** True while a stream recording still waits for "Save" or "Discard". Saving it is tracked in unsavedClips. */
export function hasUndecidedLiveRecording() {
  const path = offeredLiveRecording;
  return !!path && path === liveRecordingTempPath && !unsavedClips.has(path) && fs.existsSync(path);
}

/** The window that offered the choice is gone. The file stays on disk. */
export function forgetLiveRecordingChoice() {
  if (offeredLiveRecording && fs.existsSync(offeredLiveRecording)) unsavedClips.markAttention(offeredLiveRecording);
  offeredLiveRecording = null;
}

function recoverableCapture(filePath: string) {
  try {
    if (!fs.existsSync(filePath) || fs.statSync(filePath).size < MIN_CAPTURE_BYTES) return false;
    const head = Buffer.alloc(4);
    const fd = fs.openSync(filePath, 'r');
    try { fs.readSync(fd, head, 0, 4, 0); } finally { fs.closeSync(fd); }
    return hasWebmHeader(head);
  } catch { return false; }
}

/** Renderer loss must not leave writers open or silently discard footage already on disk. */
export async function handleRendererGone() {
  rendererGone = true;
  const captures = [...captureFiles.values()];
  captureFiles.clear();
  await Promise.all(captures.map(async file => {
    if (!file.stream.destroyed && !file.stream.writableFinished) {
      await new Promise<void>(resolve => {
        file.stream.once('close', resolve);
        file.stream.once('error', () => resolve());
        file.stream.end();
      });
    }
    if (recoverableCapture(file.path)) unsavedClips.markAttention(file.path);
    else { fs.rmSync(file.path, { force: true }); unsavedClips.done(file.path); }
  }));
  await finishLiveRecordingStream();
  if (liveRecordingTempPath && fs.existsSync(liveRecordingTempPath) && fs.statSync(liveRecordingTempPath).size >= 1000) {
    if (!activeMainSaves.has(liveRecordingTempPath)) unsavedClips.markAttention(liveRecordingTempPath);
  }
  offeredLiveRecording = null;
  unsavedClips.attentionExcept(activeMainSaves);
}

async function finishLiveRecordingStream() {
  const stream = liveRecordingWriteStream;
  liveRecordingWriteStream = null;
  if (!stream || stream.destroyed || stream.writableFinished) return;
  await new Promise<void>(resolve => {
    stream.once('close', resolve);
    stream.once('error', () => resolve());
    stream.end();
  });
}

export interface MediaLibraryDeps {
  getClipsDir: () => string;
  getLibrary: () => any[];
  saveLibrary: (data: any) => void;
  supabase: SupabaseClient;
  /** A client that acts as the signed-in player. */
  authorClient: (accessToken: string) => SupabaseClient;
  probeVideo: Probe;
  /** Where unfinished publications are remembered. */
  publishJournalFile: string;
}

export function registerMediaLibraryIpc({ getClipsDir, getLibrary, saveLibrary, supabase, authorClient, probeVideo, publishJournalFile }: MediaLibraryDeps) {
  const publishJournal = createPublishJournal(publishJournalFile);
  const publishing = new Set<string>();

  ipcMain.handle('live-recording:start', async (_event, { title }: { title: string }) => {
    rendererGone = false;
    if (liveRecordingWriteStream || hasUndecidedLiveRecording() ||
        (liveRecordingTempPath && unsavedClips.has(liveRecordingTempPath))) {
      throw new Error('The previous stream recording still needs to be saved or discarded.');
    }
    // A recovered recording is detached, never deleted, so a new stream can start.
    liveRecordingTempPath = null;
    offeredLiveRecording = null;
    const safeTitle = String(title || 'live').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    liveRecordingTempPath = join(os.tmpdir(), `bragbolt-live-${Date.now()}-${safeTitle || 'stream'}.webm`);
    liveRecordingWriteFailed = false;
    liveMarkers = [];
    liveRecordingWriteStream = fs.createWriteStream(liveRecordingTempPath, { flags: 'w' });
    liveRecordingWriteStream.on('error', err => {
      liveRecordingWriteFailed = true;
      console.error('[Main] Live recording file error:', err);
    });
    return liveRecordingTempPath;
  });

  ipcMain.on('live-recording:chunk', (_event, bytes: Uint8Array) => {
    if (!liveRecordingTempPath || !bytes?.length) return;
    try {
      liveRecordingWriteStream?.write(Buffer.from(bytes));
    } catch (err) {
      console.error('[Main] Failed to append live recording chunk:', err);
    }
  });

  ipcMain.handle('live-recording:mark', (event, seconds: number) => {
    const next = liveRecordingWriteStream ? addMarker(liveMarkers, seconds) : null;
    if (next) {
      liveMarkers = next;
      // The window itself says so when it is in front.
      if (!BrowserWindow.fromWebContents(event.sender)?.isFocused()) showMarkerToast('Moment marked');
    }
    return { ok: !!next, count: liveMarkers.length };
  });

  ipcMain.handle('live-recording:stop', async () => {
    const tempPath = liveRecordingTempPath;
    if (!tempPath) return { tempPath: null, size: 0 };
    await finishLiveRecordingStream();
    if (!fs.existsSync(tempPath)) return { tempPath: null, size: 0 };
    const stat = fs.statSync(tempPath);
    // The window offers nothing for a smaller file.
    if (stat.size >= 1000) offeredLiveRecording = tempPath;
    return { tempPath, size: stat.size, incomplete: liveRecordingWriteFailed };
  });

  ipcMain.handle('live-recording:discard', async (_event, tempPath: string) => {
    if (!liveRecordingTempPath || tempPath !== liveRecordingTempPath) return { success: false };
    if (liveRecordingWriteStream) {
      liveRecordingWriteStream.destroy();
      liveRecordingWriteStream = null;
    }
    if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
    offeredLiveRecording = null;
    unsavedClips.done(tempPath);
    return { success: true };
  });

  ipcMain.handle('live-recording:cancel-save', async (_event, tempPath: string) => {
    if (!liveRecordingTempPath || tempPath !== liveRecordingTempPath) return { success: false };
    try {
      if (activeLiveFfmpeg) {
        liveSaveCancelled = true;
        activeLiveFfmpeg.kill?.('SIGKILL');
        activeLiveFfmpeg = null;
      }
    } catch (err) {
      console.warn('[Main] Could not stop live FFmpeg:', err);
    }
    if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
    offeredLiveRecording = null;
    unsavedClips.done(tempPath);
    return { success: true };
  });

  ipcMain.handle('live-recording:save', async (_event, { tempPath, title, durationSec, quality }: { tempPath: string; title: string; durationSec: number; quality?: any }) => {
    try {
      if (!liveRecordingTempPath || tempPath !== liveRecordingTempPath || !fs.existsSync(tempPath)) {
        throw new Error('The temporary stream recording is missing.');
      }
      unsavedClips.add(tempPath);
      activeMainSaves.add(tempPath);
      await finishLiveRecordingStream();

      const id = `${Date.now()}-live`;
      const mp4Path = join(getClipsDir(), `${id}.mp4`);
      const videoCodec = await new Promise<string>((resolve) => {
        ffmpeg.ffprobe(tempPath, (err, metadata) => {
          if (err) return resolve('unknown');
          const codec = metadata?.streams?.find(stream => stream.codec_type === 'video')?.codec_name;
          resolve(codec || 'unknown');
        });
      });

      liveSaveCancelled = false;
      const streams = ['-map', '0:v:0', '-map', '0:a?'];
      const audio = ['-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart'];
      if (videoCodec === 'h264' && quality?.codec !== 'h265' && quality?.codec !== 'av1') {
        await new Promise<void>((done, reject) => {
          const command = ffmpeg(tempPath)
            .outputOptions([...streams, '-c:v', 'copy', ...audio])
            .output(mp4Path)
            .on('end', () => done())
            .on('error', (err: Error) => reject(new Error(`Live recording conversion failed: ${err.message}`)));
          activeLiveFfmpeg = command;
          command.run();
        });
      } else {
        await encodeWithFallback({
          inputPath: tempPath,
          outputPath: mp4Path,
          quality,
          beforeVideo: streams,
          afterVideo: ['-r', String(quality?.fps || 30), '-b:v', `${quality?.bitrateKbps || 12000}k`, ...audio],
          onCommand: command => { activeLiveFfmpeg = command; },
          isCancelled: () => liveSaveCancelled
        });
      }

      const markers = markersWithin(liveMarkers, Number(durationSec) || 0);
      const entry = {
        id,
        title: String(title || 'Live Gameplay'),
        filePath: mp4Path,
        durationSec: Math.max(1, Math.round(durationSec)),
        createdAt: new Date().toISOString(),
        publishedUrl: null,
        favorite: false,
        source: 'live',
        ...(markers.length ? { markers } : {})
      };
      const library = getLibrary();
      library.unshift(entry);
      saveLibrary(library);
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
      offeredLiveRecording = null;
      unsavedClips.done(tempPath);
      return entry;
    } catch (err: any) {
      // Cancelling the save removes the recording on purpose.
      if (liveSaveCancelled || !fs.existsSync(tempPath)) unsavedClips.done(tempPath);
      // An offered stream recording is already handled by the undecided prompt; do not also mark it needs-attention.
      else unsavedClips.failed(tempPath, tempPath !== offeredLiveRecording && fs.existsSync(tempPath));
      throw new Error(err?.message || 'Could not save live recording.');
    } finally {
      activeLiveFfmpeg = null;
      activeMainSaves.delete(tempPath);
    }
  });

  ipcMain.handle('capture-file:open', async () => {
    rendererGone = false;
    const id = `${Date.now()}-${++captureCounter}`;
    const path = join(os.tmpdir(), `raw_${id}.webm`);
    const stream = fs.createWriteStream(path, { flags: 'w' });
    await new Promise<void>((done, reject) => {
      stream.once('open', () => done());
      stream.once('error', reject);
    });
    stream.on('error', err => console.error('[Main] Recording file error:', err));
    captureFiles.set(id, { path, stream });
    unsavedClips.add(path, { recording: true });
    return id;
  });

  ipcMain.handle('capture-file:write', async (_event, { id, bytes }: { id: string; bytes: Uint8Array }) => {
    const file = captureFiles.get(id);
    if (!file) throw new Error('This recording is no longer open.');
    if (!bytes?.length) return;
    await new Promise<void>((done, reject) => {
      file.stream.write(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), err => (err ? reject(err) : done()));
    });
  });

  ipcMain.handle('capture-file:close', async (_event, { id, discard }: { id: string; discard?: boolean }) => {
    const file = captureFiles.get(id);
    if (!file) throw new Error('This recording is no longer open.');
    captureFiles.delete(id);
    if (!discard) unsavedClips.finishing(file.path);
    // A write error (a full disk, for example) destroys the stream; what was written is still usable.
    try {
      if (!file.stream.destroyed) {
        await new Promise<void>(done => {
          file.stream.once('close', () => done());
          file.stream.end();
        });
      }
      const head = Buffer.alloc(4);
      let size = 0;
      if (fs.existsSync(file.path)) {
        size = fs.statSync(file.path).size;
        const fd = fs.openSync(file.path, 'r');
        fs.readSync(fd, head, 0, 4, 0);
        fs.closeSync(fd);
      }
      if (discard || size < MIN_CAPTURE_BYTES || !hasWebmHeader(head)) {
        fs.rmSync(file.path, { force: true });
        unsavedClips.done(file.path);
        if (!discard) throw new Error(TOO_SHORT);
        return null;
      }
      return { filePath: file.path, size };
    } catch (err: any) {
      if (err?.message === TOO_SHORT) unsavedClips.done(file.path);
      else unsavedClips.failed(file.path, fs.existsSync(file.path));
      throw err;
    }
  });

  ipcMain.handle('save-video', async (_, { buffer, duration }) => {
    const buf = Buffer.from(buffer);
    if (buf.length < MIN_CAPTURE_BYTES || !hasWebmHeader(buf)) throw new Error(TOO_SHORT);
    const filePath = join(os.tmpdir(), `raw_${Date.now()}-${++captureCounter}.webm`);
    unsavedClips.add(filePath);
    activeMainSaves.add(filePath);
    try {
      await fs.promises.writeFile(filePath, buf);
    } catch (err) {
      unsavedClips.failed(filePath, fs.existsSync(filePath));
      throw err;
    } finally { activeMainSaves.delete(filePath); }
    if (rendererGone) unsavedClips.markAttention(filePath);
    return { filePath, duration };
  });

  ipcMain.handle('compress-video', async (_, { inputPath, outputPath, duration, quality, tailSec }) => {
    const safeDuration = Number.isFinite(duration) && duration > 0.5 ? duration : 10;
    const defaultBitrate = Math.max(300, Math.min(4000, Math.floor(((9.1 * 8192) / safeDuration) - 128)));
    const targetBitrate = Math.max(300, Number(quality?.bitrateKbps) || defaultBitrate);
    const height = Math.max(360, Number(quality?.height) || 720);
    const fps = Math.max(24, Number(quality?.fps) || 30);

    // A replay is the start of the buffer (it holds the file header) plus the newest seconds, with a gap
    // between them. Keep only the newest part, or the gap turns into a long frozen picture.
    const trim: string[] = [];
    if (Number(tailSec) > 0) {
      const last = await lastVideoTimestamp(inputPath);
      const start = last === null ? 0 : last - Number(tailSec);
      if (start > 0) trim.push('-ss', start.toFixed(3));
    }

    activeMainSaves.add(inputPath);
    try {
      await encodeWithFallback({
        inputPath,
        outputPath,
        quality,
        // Cap the height (never upscale) and force even width/height, then lock the pixel format to
        // yuv420p: an odd dimension or a format the GPU encoder cannot take is what produced EINVAL (-22).
        beforeVideo: [
          ...trim,
          '-vf', `scale=-2:trunc(min(${height}\\,ih)/2)*2,format=yuv420p`,
          '-r', String(fps)
        ],
        afterVideo: [
          '-b:v', `${targetBitrate}k`,
          '-maxrate', `${targetBitrate}k`,
          '-bufsize', `${targetBitrate * 2}k`,
          '-c:a', 'aac',
          '-b:a', '160k',
          '-movflags', '+faststart'
        ]
      });
    } catch (err: any) {
      // Never throw away footage because a conversion failed.
      unsavedClips.failed(inputPath, fs.existsSync(inputPath));
      activeMainSaves.delete(inputPath);
      throw new Error(`Could not convert the clip. The raw recording is kept at ${inputPath}. ${err?.message || ''}`);
    }
    unsavedClips.replace(inputPath, outputPath);
    if (isTempCapture(inputPath)) fs.rmSync(inputPath, { force: true });
    const size = fs.statSync(outputPath).size;
    activeMainSaves.delete(inputPath);
    if (rendererGone) unsavedClips.markAttention(outputPath);
    return { path: outputPath, size };
  });

  ipcMain.handle('publish-clip', async (_, { filePath, title, discordHandle, region, mode, category, webhookUrl, clipId, userId, accessToken, durationSec, isSpark, aspectRatio }) => {
    const file = await fs.promises.stat(filePath);
    // The same file by the same player is the same publication, also after a restart.
    const key = [userId || 'guest', clipId || filePath, file.size, Math.round(file.mtimeMs)].join('|');
    if (publishing.has(key)) throw new Error('This clip is already being published.');
    publishing.add(key);
    try {
      return await fileJobs.run('publish', async () => {
        const fileBuffer = await fs.promises.readFile(filePath);
        const row = {
          title,
          user_id: typeof userId === 'string' ? userId : null,
          discord_handle: discordHandle,
          creator_handle: discordHandle || '@Anonymous',
          heist_tag: `${region} · ${mode} · ${category}`,
          region,
          mode,
          category,
          upvotes: 0,
          duration_sec: Number.isFinite(Number(durationSec)) ? Number(durationSec) : null,
          [DB.isSpark]: !!isSpark,
          aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9'
        };
        const messageOf = (error: any) => (error ? String(error.message || error) : null);
        const insertWith = (client: () => SupabaseClient) => async (url: string) => {
          try {
            return messageOf((await client().from('clips').insert({ ...row, video_url: url })).error);
          } catch (err) { return messageOf(err); }
        };
        // The database only accepts a clip from its own author, so the row is written with the player's sign-in.
        const asAuthor = typeof accessToken === 'string' && accessToken ? () => authorClient(accessToken) : null;

        const result = await publishClip(key, {
          journal: publishJournal,
          urlOf: name => supabase.storage.from('clips').getPublicUrl(name).data.publicUrl,
          async upload(name) {
            try {
              return messageOf((await supabase.storage.from('clips')
                .upload(name, fileBuffer, { contentType: 'video/mp4', upsert: true })).error);
            } catch (err) { return messageOf(err); }
          },
          async isUploaded(url) {
            try {
              const { headers } = await axios.head(url, { timeout: 15000 });
              return Number(headers['content-length']) === file.size;
            } catch { return false; }
          },
          inserts: [...(asAuthor ? [insertWith(asAuthor)] : []), insertWith(() => supabase)],
          async isPublished(url) {
            try {
              const { data, error } = await (asAuthor?.() ?? supabase).from('clips').select('id').eq('video_url', url).limit(1);
              return error || !data ? null : data.length > 0;
            } catch { return null; }
          },
          remember(url) {
            if (!clipId) return;
            const library = getLibrary();
            const clip = library.find((c: any) => c.id === clipId);
            if (!clip) return;
            clip.publishedUrl = url;
            saveLibrary(library);
          },
          announce: webhookUrl ? async (url): Promise<DiscordResult> => {
            const formData = new FormData();
            // Discord rejects large uploads, so bigger clips are posted as a link that Discord plays inline.
            const attach = fileBuffer.length <= DISCORD_UPLOAD_LIMIT;
            if (attach) formData.append('file', fileBuffer, 'clip.mp4');
            formData.append('payload_json', JSON.stringify({
              ...(attach ? {} : { content: url }),
              allowed_mentions: { parse: [] },
              embeds: [{
                title: title,
                description: `New clip by ${discordHandle || 'Anonymous'}\nRegion: ${region}\nMode: ${mode}\nCategory: ${category}`,
                url
              }]
            }));
            try {
              await axios.post(webhookUrl, formData, { headers: formData.getHeaders(), maxBodyLength: Infinity, timeout: 60000 });
              return 'sent';
            } catch (err: any) {
              console.error('Webhook failed:', err.message);
              return discordFailure(err);
            }
          } : null
        });
        return { success: true, ...result };
      });
    } finally {
      publishing.delete(key);
    }
  });

  ipcMain.handle('library:list', async () => {
    const clips = getLibrary();
    let totalSize = 0;
    clips.forEach((c: any) => {
      if (fs.existsSync(c.filePath)) {
        totalSize += fs.statSync(c.filePath).size;
      }
    });
    return {
      clips,
      storageUsedMb: Math.round(totalSize / (1024 * 1024))
    };
  });

  ipcMain.handle('library:save-clip', async (_, { filePath, title, durationSec, source, temporary, pendingReview, studioLayout }) => {
    // An export can be made again from its clip, so a failed save of one is no lost footage.
    const isExport = fileJobs.holds(filePath);
    const taken = fileJobs.claim(filePath);
    const id = Date.now().toString();
    const destPath = join(getClipsDir(), `${id}.mp4`);
    let metadataSaved = false;
    activeMainSaves.add(filePath);
    try {
      await fs.promises.copyFile(filePath, destPath);
      const entry = {
        id,
        title,
        filePath: destPath,
        durationSec,
        createdAt: new Date().toISOString(),
        publishedUrl: null,
        favorite: false,
        source, // 'capture' | 'replay' | 'auto' | 'import' | 'live' | 'boltcut'
        ...(pendingReview ? { pendingReview: true } : {}),
        // Saved Bragbolt LIVE Studio 9:16 composition, used by BoltCut exports.
        ...(Array.isArray(studioLayout) && studioLayout.length ? { studioLayout } : {})
      };
      const library = getLibrary();
      library.push(entry);
      saveLibrary(library);
      metadataSaved = true;
      if (temporary) await fs.promises.rm(filePath, { force: true }).catch(() => {});
      unsavedClips.done(filePath);
      taken(true);
      return entry;
    } catch (err) {
      taken(false);
      if (!metadataSaved) await fs.promises.rm(destPath, { force: true }).catch(() => {});
      unsavedClips.failed(filePath, !isExport && fs.existsSync(filePath));
      throw err;
    } finally { activeMainSaves.delete(filePath); }
  });

  ipcMain.handle('library:toggle-favorite', async (_, id) => {
    const library = getLibrary();
    const clip = library.find((c: any) => c.id === id);
    if (clip) {
      clip.favorite = !clip.favorite;
      saveLibrary(library);
    }
    return getLibrary();
  });

  /** The clip is no longer online. The file on this PC stays. */
  ipcMain.handle('library:unpublished', async (_, id) => {
    const library = getLibrary();
    const clip = library.find((c: any) => c.id === id);
    if (clip) {
      clip.publishedUrl = null;
      saveLibrary(library);
    }
    return getLibrary();
  });

  ipcMain.handle('library:delete', async (_, id) => {
    const library = getLibrary();
    const index = library.findIndex((c: any) => c.id === id);
    if (index !== -1) {
      const clip = library[index];
      try {
        fs.rmSync(clip.filePath, { force: true });
      } catch {
        throw new Error('This clip is still open in a player. Close it and try again.');
      }
      library.splice(index, 1);
      saveLibrary(library);
    }
    return getLibrary();
  });

  /**
   * Session Auto-Clips review: `keep` promotes a pending auto-clip into the permanent library,
   * anything else deletes the file and removes the entry.
   */
  ipcMain.handle('library:resolve-auto', async (_, { id, keep }: { id: string; keep: boolean }) => {
    const library = getLibrary();
    const index = library.findIndex((c: any) => c.id === id);
    if (index === -1) return getLibrary();
    if (keep) {
      library[index].pendingReview = false;
      library[index].keptAt = new Date().toISOString();
      saveLibrary(library);
      return getLibrary();
    }
    const clip = library[index];
    try {
      fs.rmSync(clip.filePath, { force: true });
    } catch {
      throw new Error('This clip is still open in a player. Close it and try again.');
    }
    library.splice(index, 1);
    saveLibrary(library);
    return getLibrary();
  });

  ipcMain.handle('library:import-dialog', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      filters: [{ name: 'Videos', extensions: ['mp4', 'webm', 'mov'] }],
      properties: ['openFile']
    });
    if (canceled || filePaths.length === 0) return null;
    
    return fileJobs.run('import', job =>
      importVideo(filePaths[0], job, { clipsDir: getClipsDir(), probe: probeVideo, getLibrary, saveLibrary }));
  });
}
