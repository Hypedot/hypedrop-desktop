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
  getSources: () => ipcRenderer.invoke('get-sources'),
  setCaptureSource: (sourceId: string) => ipcRenderer.send('capture:set-source', sourceId),
  getClipsLocation: () => ipcRenderer.invoke('clips:get-location'),
  chooseClipsLocation: () => ipcRenderer.invoke('clips:choose-location'),
  openClipsLocation: (location: string) => ipcRenderer.invoke('clips:open-location', location),
  getDiskSpace: () => ipcRenderer.invoke('get-disk-space'),
  setClippingActive: (active: boolean) => ipcRenderer.send('clipping:set-active', active),
  startLiveRecording: (title: string) => ipcRenderer.invoke('live-recording:start', { title }),
  writeLiveRecordingChunk: (bytes: number[]) => ipcRenderer.send('live-recording:chunk', bytes),
  stopLiveRecording: () => ipcRenderer.invoke('live-recording:stop'),
  saveLiveRecording: (data: any) => ipcRenderer.invoke('live-recording:save', data),
  discardLiveRecording: (tempPath: string) => ipcRenderer.invoke('live-recording:discard', tempPath),
  cancelLiveSave: (tempPath: string) => ipcRenderer.invoke('live-recording:cancel-save', tempPath),
  compressVideo: (data: any) => ipcRenderer.invoke('compress-video', data),
  saveVideo: (data: any) => ipcRenderer.invoke('save-video', data),
  onRecordingStatus: (callback: (isRecording: boolean) => void) => ipcRenderer.on('recording-status', (_, data) => callback(data)),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.send('updater:install'),
  onUpdaterStatus: (callback: (status: { state: 'idle' | 'available' | 'downloading' | 'downloaded'; version?: string; percent?: number; message?: string }) => void) => {
    const handler = (_: any, status: any) => callback(status);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  sendRecordingStarted: () => ipcRenderer.send('recording:started'),
  sendRecordingStopped: () => ipcRenderer.send('recording:stopped'),
  installUpdateNow: () => ipcRenderer.send('update:install-now'),
  publishClip: (data: any) => ipcRenderer.invoke('publish-clip', data),
  listLibrary: () => ipcRenderer.invoke('library:list'),
  saveClip: (data: any) => ipcRenderer.invoke('library:save-clip', data),
  toggleFavorite: (id: string) => ipcRenderer.invoke('library:toggle-favorite', id),
  deleteClip: (id: string) => ipcRenderer.invoke('library:delete', id),
  importClip: () => ipcRenderer.invoke('library:import-dialog'),
  onSaveReplayHotkey: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:save-replay', handler);
    return () => ipcRenderer.removeListener('hotkey:save-replay', handler);
  },
  notifyReplaySaved: (seconds: number) => ipcRenderer.send('replay:saved-toast', seconds),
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
});
