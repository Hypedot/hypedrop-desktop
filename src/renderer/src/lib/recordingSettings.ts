export type RecordingPreset = 'low' | 'standard' | 'high' | 'custom';
export type AudioMixerLevels = {
  game: number;
  microphone: number;
  clipSound: number;
  discord: number;
  [key: string]: number;
};

export type AudioSettings = {
  processMode: 'all' | 'specific';
  separateTracks: boolean;
  microphoneDeviceId: string;
  noiseSuppression: boolean;
  noiseThreshold: number;
  pushToTalk: boolean;
  pushToTalkKey: string;
  monoInput: boolean;
  enabledSources: Record<string, boolean>;
  levels: AudioMixerLevels;
};

export type RecordingQualitySettings = {
  preset: RecordingPreset;
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  encoder: 'gpu' | 'cpu';
  gpu: string;
  codec: 'h264' | 'h265' | 'av1';
};

export const defaultAudioSettings: AudioSettings = {
  processMode: 'all',
  separateTracks: false,
  microphoneDeviceId: 'default',
  noiseSuppression: true,
  noiseThreshold: 8,
  pushToTalk: false,
  pushToTalkKey: '',
  monoInput: false,
  enabledSources: { game: true, microphone: true, clipSound: true, discord: true },
  levels: { game: 100, microphone: 50, clipSound: 100, discord: 100 }
};

export const defaultQualitySettings: RecordingQualitySettings = {
  preset: 'high',
  width: 1920,
  height: 1080,
  fps: 60,
  bitrateKbps: 12000,
  encoder: 'gpu',
  gpu: 'Auto',
  codec: 'h264'
};

export function loadAudioSettings(): AudioSettings {
  try {
    const saved = JSON.parse(localStorage.getItem('hd_audio_settings') || '{}');
    return {
      ...defaultAudioSettings,
      ...saved,
      enabledSources: { ...defaultAudioSettings.enabledSources, ...saved.enabledSources },
      levels: { ...defaultAudioSettings.levels, ...saved.levels }
    };
  } catch {
    return defaultAudioSettings;
  }
}

export function loadQualitySettings(): RecordingQualitySettings {
  try {
    return { ...defaultQualitySettings, ...JSON.parse(localStorage.getItem('hd_recording_quality') || '{}') };
  } catch {
    return defaultQualitySettings;
  }
}

export function applyRecordingPreset(settings: RecordingQualitySettings, preset: RecordingPreset): RecordingQualitySettings {
  if (preset === 'low') return { ...settings, preset, width: 640, height: 360, fps: 24, bitrateKbps: 2500 };
  if (preset === 'standard') return { ...settings, preset, width: 1280, height: 720, fps: 60, bitrateKbps: 6500 };
  if (preset === 'high') return { ...settings, preset, width: 1920, height: 1080, fps: 60, bitrateKbps: 12000 };
  return { ...settings, preset };
}

export function persistAudioSettings(settings: AudioSettings) {
  localStorage.setItem('hd_audio_settings', JSON.stringify(settings));
}

export function persistQualitySettings(settings: RecordingQualitySettings) {
  localStorage.setItem('hd_recording_quality', JSON.stringify(settings));
}
