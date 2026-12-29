import { ipcMain, dialog } from 'electron';
import { join, basename } from 'path';
import fs from 'fs';
import os from 'os';
import ffmpeg from 'fluent-ffmpeg';
import axios from 'axios';
import FormData from 'form-data';
import type { SupabaseClient } from '@supabase/supabase-js';

let liveRecordingTempPath: string | null = null;
let liveRecordingWriteStream: fs.WriteStream | null = null;
let activeLiveFfmpeg: any = null;

export function hasActiveLiveFfmpeg() {
  return !!activeLiveFfmpeg;
}

export interface MediaLibraryDeps {
  getClipsDir: () => string;
  getLibrary: () => any[];
  saveLibrary: (data: any) => void;
  supabase: SupabaseClient;
}

export function registerMediaLibraryIpc({ getClipsDir, getLibrary, saveLibrary, supabase }: MediaLibraryDeps) {
  const CLIPS_DIR_PROXY = {
    toString: () => getClipsDir()
  };
  ipcMain.handle('live-recording:start', async (_event, { title }: { title: string }) => {
    if (liveRecordingWriteStream) {
      liveRecordingWriteStream.close();
      liveRecordingWriteStream = null;
    }
    if (liveRecordingTempPath && fs.existsSync(liveRecordingTempPath)) fs.unlinkSync(liveRecordingTempPath);
    const safeTitle = String(title || 'live').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    liveRecordingTempPath = join(os.tmpdir(), `hypedrop-live-${Date.now()}-${safeTitle || 'stream'}.webm`);
    liveRecordingWriteStream = fs.createWriteStream(liveRecordingTempPath, { flags: 'w' });
    return liveRecordingTempPath;
  });

  ipcMain.on('live-recording:chunk', (_event, bytes: number[]) => {
    if (!liveRecordingTempPath || !Array.isArray(bytes) || bytes.length === 0) return;
    try {
      liveRecordingWriteStream?.write(Buffer.from(bytes));
    } catch (err) {
      console.error('[Main] Failed to append live recording chunk:', err);
    }
  });

  ipcMain.handle('live-recording:stop', async () => {
    const tempPath = liveRecordingTempPath;
    if (!tempPath) return { tempPath: null, size: 0 };
    if (liveRecordingWriteStream) {
      const stream = liveRecordingWriteStream;
      liveRecordingWriteStream = null;
      await new Promise<void>(resolve => {
        stream.end(() => resolve());
      });
    }
    if (!fs.existsSync(tempPath)) return { tempPath: null, size: 0 };
    const stat = fs.statSync(tempPath);
    return { tempPath, size: stat.size };
  });

  ipcMain.handle('live-recording:discard', async (_event, tempPath: string) => {
    if (liveRecordingWriteStream) {
      liveRecordingWriteStream.destroy();
      liveRecordingWriteStream = null;
    }
    if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
    return { success: true };
  });

  ipcMain.handle('live-recording:cancel-save', async (_event, tempPath: string) => {
    try {
      if (activeLiveFfmpeg) {
        activeLiveFfmpeg.kill?.('SIGKILL');
        activeLiveFfmpeg = null;
      }
    } catch (err) {
      console.warn('[Main] Could not stop live FFmpeg:', err);
    }
    if (typeof tempPath === 'string' && tempPath && fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
    return { success: true };
  });

  ipcMain.handle('live-recording:save', async (_event, { tempPath, title, durationSec, quality }: { tempPath: string; title: string; durationSec: number; quality?: any }) => {
    try {
      if (typeof tempPath !== 'string' || !fs.existsSync(tempPath)) {
        throw new Error('The temporary stream recording is missing.');
      }
      if (liveRecordingWriteStream) {
        await new Promise<void>(resolve => liveRecordingWriteStream?.end(() => resolve()));
        liveRecordingWriteStream = null;
      }

      const id = `${Date.now()}-live`;
      const mp4Path = join(getClipsDir(), `${id}.mp4`);
      const videoCodec = await new Promise<string>((resolve) => {
        ffmpeg.ffprobe(tempPath, (err, metadata) => {
          if (err) return resolve('unknown');
          const codec = metadata?.streams?.find(stream => stream.codec_type === 'video')?.codec_name;
          resolve(codec || 'unknown');
        });
      });

      await new Promise<void>((resolve, reject) => {
        const command = ffmpeg(tempPath).outputOptions([
          '-map', '0:v:0',
          '-map', '0:a?',
          ...(videoCodec === 'h264' && quality?.codec !== 'h265' && quality?.codec !== 'av1'
            ? ['-c:v', 'copy']
            : ['-c:v', quality?.codec === 'h265'
                ? (quality?.encoder === 'gpu' ? 'hevc_nvenc' : 'libx265')
                : quality?.codec === 'av1'
                  ? (quality?.encoder === 'gpu' ? 'av1_nvenc' : 'libaom-av1')
                  : (quality?.encoder === 'gpu' ? 'h264_nvenc' : 'libx264'),
              '-preset', 'ultrafast',
              '-r', String(quality?.fps || 30),
              '-b:v', `${quality?.bitrateKbps || 12000}k`]),
          '-c:a', 'aac',
          '-b:a', '128k',
          '-movflags', '+faststart'
        ]).output(mp4Path)
          .on('end', () => resolve())
          .on('start', () => {
            activeLiveFfmpeg = (command as any).ffmpegProc || null;
          })
          .on('error', (err: Error) => reject(new Error(`Live recording conversion failed: ${err.message}`)));
        command.run();
      });

      const entry = {
        id,
        title: String(title || 'Live Gameplay'),
        filePath: mp4Path,
        durationSec: Math.max(1, Math.round(durationSec)),
        createdAt: new Date().toISOString(),
        publishedUrl: null,
        favorite: false,
        source: 'live'
      };
      const library = getLibrary();
      library.unshift(entry);
      saveLibrary(library);
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      if (tempPath === liveRecordingTempPath) liveRecordingTempPath = null;
      return entry;
    } catch (err: any) {
      throw new Error(err?.message || 'Could not save live recording.');
    } finally {
      activeLiveFfmpeg = null;
    }
  });

  ipcMain.handle('save-video', async (_, { buffer, fileName, duration }) => {
    const buf = Buffer.from(buffer);
    const hasWebMHeader = buf.length >= 4
      && buf[0] === 0x1a
      && buf[1] === 0x45
      && buf[2] === 0xdf
      && buf[3] === 0xa3;
    if (buf.length < 10240 || !hasWebMHeader) {
      throw new Error('Capture was too short or interrupted — please record for at least 2 seconds.');
    }
    const filePath = join(os.tmpdir(), 'raw_' + Date.now() + '.webm');
    fs.writeFileSync(filePath, buf);
    return { filePath, duration };
  });

  ipcMain.handle('compress-video', async (_, { inputPath, outputPath, duration, quality }) => {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(inputPath, (err, metadata) => {
        const durationSeconds = (err || !metadata || !metadata.format.duration) ? duration : metadata.format.duration;
        const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0.5 ? durationSeconds : 10;
        const defaultBitrate = Math.max(300, Math.min(4000, Math.floor(((9.1 * 8192) / safeDuration) - 128)));
        const targetBitrate = Math.max(300, Number(quality?.bitrateKbps) || defaultBitrate);
        const height = Math.max(360, Number(quality?.height) || 720);
        const fps = Math.max(24, Number(quality?.fps) || 30);
        const codec = quality?.codec === 'h265'
          ? (quality?.encoder === 'gpu' ? 'hevc_nvenc' : 'libx265')
          : quality?.codec === 'av1'
            ? (quality?.encoder === 'gpu' ? 'av1_nvenc' : 'libaom-av1')
            : (quality?.encoder === 'gpu' ? 'h264_nvenc' : 'libx264');
        
        ffmpeg(inputPath)
          .outputOptions([
            '-vf', `scale=-2:${height}`,
            '-r', String(fps),
            '-c:v', codec,
            '-preset', 'veryfast',
            '-pix_fmt', 'yuv420p',
            '-b:v', `${targetBitrate}k`,
            '-maxrate', `${targetBitrate}k`,
            '-bufsize', `${targetBitrate * 2}k`,
            '-c:a', 'aac',
            '-b:a', '128k',
            '-movflags', '+faststart'
          ])
          .output(outputPath)
          .on('end', () => {
            if (fs.existsSync(outputPath)) resolve({ path: outputPath, size: fs.statSync(outputPath).size });
            else reject(new Error('Compression failed'));
          })
          .on('error', (err, _stdout, stderr) => reject(new Error(`FFmpeg error: ${err.message}. Stderr: ${stderr}`)))
          .run();
      });
    });
  });

  ipcMain.handle('publish-clip', async (_, { filePath, title, discordHandle, region, mode, category, webhookUrl, clipId, userId }) => {
    const fileBuffer = fs.readFileSync(filePath);
    const fileName = `desktop/${Date.now()}.mp4`;

    const { error: uploadError, data: uploadData } = await supabase.storage
      .from('clips')
      .upload(fileName, fileBuffer, { contentType: 'video/mp4', upsert: true });

    if (uploadError) throw new Error(uploadError.message);

    const { data: publicUrlData } = supabase.storage.from('clips').getPublicUrl(fileName);
    const publicUrl = publicUrlData.publicUrl;

    const { error: insertError } = await supabase.from('clips').insert({
      title,
      user_id: typeof userId === 'string' ? userId : null,
      discord_handle: discordHandle,
      creator_handle: discordHandle || '@Anonymous',
      heist_tag: `${region} · ${mode} · ${category}`,
      region,
      mode,
      category,
      video_url: publicUrl,
      upvotes: 0
    });

    if (insertError) throw new Error(insertError.message);

    if (clipId) {
      const library = getLibrary();
      const clip = library.find((c: any) => c.id === clipId);
      if (clip) {
        clip.publishedUrl = publicUrl;
        saveLibrary(library);
      }
    }

    if (webhookUrl) {
      const formData = new FormData();
      formData.append('file', fileBuffer, 'clip.mp4');
      formData.append('payload_json', JSON.stringify({
        embeds: [{
          title: title,
          description: `New clip by ${discordHandle}\nRegion: ${region}\nMode: ${mode}\nCategory: ${category}`,
          url: publicUrl
        }]
      }));

      try {
        await axios.post(webhookUrl, formData, {
          headers: formData.getHeaders()
        });
      } catch (err: any) {
        console.error('Webhook failed:', err.message);
      }
    }

    return { success: true, publicUrl };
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

  ipcMain.handle('library:save-clip', async (_, { filePath, title, durationSec, source }) => {
    const id = Date.now().toString();
    const destPath = join(getClipsDir(), `${id}.mp4`);
    fs.copyFileSync(filePath, destPath);
    const entry = {
      id,
      title,
      filePath: destPath,
      durationSec,
      createdAt: new Date().toISOString(),
      publishedUrl: null,
      favorite: false,
      source // 'capture' | 'replay' | 'import'
    };
    const library = getLibrary();
    library.push(entry);
    saveLibrary(library);
    return entry;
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

  ipcMain.handle('library:delete', async (_, id) => {
    const library = getLibrary();
    const index = library.findIndex((c: any) => c.id === id);
    if (index !== -1) {
      const clip = library[index];
      if (fs.existsSync(clip.filePath)) fs.unlinkSync(clip.filePath);
      library.splice(index, 1);
      saveLibrary(library);
    }
    return getLibrary();
  });

  ipcMain.handle('library:import-dialog', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      filters: [{ name: 'Videos', extensions: ['mp4', 'webm', 'mov'] }],
      properties: ['openFile']
    });
    if (canceled || filePaths.length === 0) return null;
    
    const inputPath = filePaths[0];
    const id = Date.now().toString();
    const destPath = join(getClipsDir(), `${id}.mp4`);
    fs.copyFileSync(inputPath, destPath);
    
    const entry = {
      id,
      title: basename(inputPath),
      filePath: destPath,
      durationSec: 0,
      createdAt: new Date().toISOString(),
      publishedUrl: null,
      favorite: false,
      source: 'import'
    };

    try {
      const duration: number = await new Promise((resolve) => {
        ffmpeg.ffprobe(destPath, (err, metadata) => {
          if (err) resolve(0);
          else resolve(Math.round(metadata.format.duration || 0));
        });
      });
      entry.durationSec = duration;
    } catch (e) {}

    const library = getLibrary();
    library.push(entry);
    saveLibrary(library);
    return entry;
  });
}
