import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.send('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  updateDiscordPresence: (data: any) => ipcRenderer.send('discord-rpc:update', data),
  getClipThumbnail: (filePath: string) => ipcRenderer.invoke('clip:thumbnail', filePath),
  detectGame: () => ipcRenderer.invoke('game:detect'),
  trimClip: (data: { inputPath: string; startSec: number; endSec: number }) => ipcRenderer.invoke('clip:trim', data),
  exportHypereel: (data: { inputPath: string; startSec?: number; endSec?: number; mode?: 'center' | 'blur'; caption?: string; focusX?: number; focusY?: number }) => ipcRenderer.invoke('clip:hypereel', data),
  resolveAutoClip: (id: string, keep: boolean) => ipcRenderer.invoke('library:resolve-auto', { id, keep }),
  getSources: () => ipcRenderer.invoke('get-sources'),
  setCaptureSource: (sourceId: string) => ipcRenderer.send('capture:set-source', sourceId),
  getClipsLocation: () => ipcRenderer.invoke('clips:get-location'),
  chooseClipsLocation: () => ipcRenderer.invoke('clips:choose-location'),
  openClipsLocation: (location: string) => ipcRenderer.invoke('clips:open-location', location),
  getDiskSpace: () => ipcRenderer.invoke('get-disk-space'),
  setClippingActive: (active: boolean) => ipcRenderer.send('clipping:set-active', active),
  startLiveRecording: (title: string) => ipcRenderer.invoke('live-recording:start', { title }),
  writeLiveRecordingChunk: (bytes: Uint8Array) => ipcRenderer.send('live-recording:chunk', bytes),
  stopLiveRecording: () => ipcRenderer.invoke('live-recording:stop'),
  saveLiveRecording: (data: any) => ipcRenderer.invoke('live-recording:save', data),
  discardLiveRecording: (tempPath: string) => ipcRenderer.invoke('live-recording:discard', tempPath),
  cancelLiveSave: (tempPath: string) => ipcRenderer.invoke('live-recording:cancel-save', tempPath),
  compressVideo: (data: any) => ipcRenderer.invoke('compress-video', data),
  openCaptureFile: () => ipcRenderer.invoke('capture-file:open'),
  writeCaptureFile: (id: string, bytes: Uint8Array) => ipcRenderer.invoke('capture-file:write', { id, bytes }),
  closeCaptureFile: (id: string, discard = false) => ipcRenderer.invoke('capture-file:close', { id, discard }),
  setLiveActive: (active: boolean) => ipcRenderer.send('live:set-active', active),
  getHotkeys: () => ipcRenderer.invoke('hotkeys:get'),
  setHotkey: (action: 'record' | 'replay' | 'marker', accelerator: string) => ipcRenderer.invoke('hotkeys:set', { action, accelerator }),
  onBeforeQuit: (callback: () => Promise<void>) => {
    const handler = () => { void callback().catch(() => {}).then(() => ipcRenderer.send('app:quit-ready')); };
    ipcRenderer.on('app:before-quit', handler);
    return () => ipcRenderer.removeListener('app:before-quit', handler);
  },
  saveVideo: (data: any) => ipcRenderer.invoke('save-video', data),
  onRecordingStatus: (callback: (isRecording: boolean) => void) => {
    const handler = (_: any, data: boolean) => callback(data);
    ipcRenderer.on('recording-status', handler);
    return () => ipcRenderer.removeListener('recording-status', handler);
  },
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.send('updater:install'),
  setUpdateActivity: (busy: boolean) => ipcRenderer.send('updater:activity', busy),
  getUpdateStatus: () => ipcRenderer.invoke('updater:status'),
  onUpdaterStatus: (callback: (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }) => void) => {
    const handler = (_: any, status: any) => callback(status);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  sendRecordingStarted: () => ipcRenderer.send('recording:started'),
  sendRecordingCountdown: () => ipcRenderer.send('recording:countdown'),
  sendRecordingStopped: () => ipcRenderer.send('recording:stopped'),
  installUpdateNow: () => ipcRenderer.send('update:install-now'),
  publishClip: (data: any) => ipcRenderer.invoke('publish-clip', data),
  listLibrary: () => ipcRenderer.invoke('library:list'),
  saveClip: (data: any) => ipcRenderer.invoke('library:save-clip', data),
  toggleFavorite: (id: string) => ipcRenderer.invoke('library:toggle-favorite', id),
  markUnpublished: (id: string) => ipcRenderer.invoke('library:unpublished', id),
  deleteClip: (id: string) => ipcRenderer.invoke('library:delete', id),
  importClip: () => ipcRenderer.invoke('library:import-dialog'),
  onSaveReplayHotkey: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:save-replay', handler);
    return () => ipcRenderer.removeListener('hotkey:save-replay', handler);
  },
  /** Called when the marker key is pressed. With a key name, when another program already owns that key. */
  onMarkMoment: (callback: (takenKey?: string) => void) => {
    const handler = (_event: unknown, takenKey?: string) => callback(takenKey);
    ipcRenderer.on('hotkey:mark-moment', handler);
    return () => ipcRenderer.removeListener('hotkey:mark-moment', handler);
  },
  markMoment: (seconds: number) => ipcRenderer.invoke('live-recording:mark', seconds),
  notifyReplaySaved: (seconds: number) => ipcRenderer.send('replay:saved-toast', seconds),
  showReadyToClip: (data: { game?: string; thumbnail?: string; icon?: string; bufferSeconds?: number }) => ipcRenderer.send('overlay:ready-to-clip', data),
  startOAuth: (url: string) => ipcRenderer.invoke('auth:start-oauth', url),
  quitApp: () => ipcRenderer.send('app:quit'),
  uninstallApp: () => ipcRenderer.invoke('app:uninstall'),
  onAuthCallback: (callback: (url: string) => void) => {
    const handler = (_: any, url: string) => callback(url);
    ipcRenderer.on('auth:callback', handler);
    return () => ipcRenderer.removeListener('auth:callback', handler);
  },
  openExternal: (url: string) => ipcRenderer.send('shell:open-external', url),
  getVideoGpus: () => ipcRenderer.invoke('video:get-gpus'),
  mirrorBugReport: (url: string, payload: unknown) => ipcRenderer.invoke('bug-report:mirror', { url, payload }),
});
