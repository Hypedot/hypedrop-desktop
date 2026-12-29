import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Mic, MessageSquare, Music2, Volume2 } from 'lucide-react';
import { requestMicrophone } from '../lib/liveAudio';
import { defaultAudioSettings, persistAudioSettings, type AudioSettings } from '../lib/recordingSettings';

type Props = {
  settings: AudioSettings;
  onChange: (settings: AudioSettings) => void;
  detectedApps?: string[];
};

const rows = [
  { id: 'game', label: 'Game Audio', icon: Volume2 },
  { id: 'microphone', label: 'Microphone', icon: Mic },
  { id: 'clipSound', label: 'HypeDrop Clip Sound', icon: Music2 },
  { id: 'discord', label: 'Discord', icon: MessageSquare }
];

export default function AudioSettingsPanel({ settings, onChange, detectedApps = [] }: Props) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const testRef = useRef<{ stream: MediaStream; context: AudioContext; frame: number } | null>(null);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    void navigator.mediaDevices.enumerateDevices().then(items => setDevices(items.filter(item => item.kind === 'audioinput')));
  }, []);

  useEffect(() => () => {
    if (testRef.current) {
      cancelAnimationFrame(testRef.current.frame);
      testRef.current.stream.getTracks().forEach(track => track.stop());
      void testRef.current.context.close();
    }
  }, []);

  const update = (next: AudioSettings) => {
    persistAudioSettings(next);
    onChange(next);
  };

  const stopTest = () => {
    if (testRef.current) {
      cancelAnimationFrame(testRef.current.frame);
      testRef.current.stream.getTracks().forEach(track => track.stop());
      void testRef.current.context.close();
      testRef.current = null;
    }
    setTesting(false);
    setLevel(0);
  };

  const startTest = async () => {
    stopTest();
    const stream = await requestMicrophone(settings);
    if (!stream) return;
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const gate = context.createGain();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    source.connect(gate).connect(analyser).connect(context.destination);
    await context.resume();
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const sample = () => {
      analyser.getByteTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, value) => {
        const normalized = (value - 128) / 128;
        return sum + normalized * normalized;
      }, 0) / samples.length);
      setLevel(Math.min(1, rms * 3.5));
      const threshold = Math.max(0, settings.noiseThreshold) / 100;
      gate.gain.setTargetAtTime(rms >= threshold ? 0.8 : 0, context.currentTime, 0.02);
      if (testRef.current) testRef.current.frame = requestAnimationFrame(sample);
    };
    testRef.current = { stream, context, frame: requestAnimationFrame(sample) };
    setTesting(true);
  };

  const setEnabled = (key: string, enabled: boolean) => update({
    ...settings,
    enabledSources: { ...settings.enabledSources, [key]: enabled }
  });
  const mixerRows = [
    ...rows,
    ...detectedApps.filter(Boolean).filter((app, index, apps) => apps.indexOf(app) === index).map(app => ({
      id: `app:${app}`,
      label: app,
      icon: Headphones
    }))
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#30343F] bg-[#0B0D12] p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black tracking-[0.2em] text-cyan-400">RECORDING AUDIO</p>
            <h3 className="mt-1 text-sm font-bold">Per-source audio mixer</h3>
          </div>
          <Headphones className="text-cyan-300" size={22} />
        </div>
        <label className="mt-4 block text-xs text-[#A1A4B0]">
          Audio Processes
          <select value={settings.processMode} onChange={e => update({ ...settings, processMode: e.target.value as 'all' | 'specific' })} className="mt-2 w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-3 py-2 text-xs">
            <option value="all">All PC Audio</option>
            <option value="specific">Specific apps</option>
          </select>
        </label>
        <div className="mt-4 space-y-2">
          {mixerRows.map(row => (
            <div key={row.id} className="grid grid-cols-[22px_145px_1fr_42px] items-center gap-3 rounded-xl border border-[#252832] bg-[#12141C] p-3">
              <input type="checkbox" checked={settings.enabledSources[row.id] !== false} onChange={e => setEnabled(row.id, e.target.checked)} className="accent-cyan-500" />
              <span className="flex items-center gap-2 text-xs font-semibold"><row.icon size={15} className="text-cyan-300" />{row.label}</span>
              <input type="range" min="0" max="100" value={settings.levels[row.id] ?? 100} onChange={e => update({ ...settings, levels: { ...settings.levels, [row.id]: Number(e.target.value) } })} className="accent-cyan-500" />
              <span className="text-right text-[11px] text-[#A1A4B0]">{settings.levels[row.id] ?? 100}%</span>
            </div>
          ))}
        </div>
        <Toggle label="Separate Audio Tracks" description="Record system audio and microphone as separate tracks." value={settings.separateTracks} onChange={value => update({ ...settings, separateTracks: value })} />
      </section>

      <section className="rounded-2xl border border-[#30343F] bg-[#0B0D12] p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black tracking-[0.2em] text-amber-400">MICROPHONE SETTINGS</p>
            <h3 className="mt-1 text-sm font-bold">Input and voice controls</h3>
          </div>
          <Mic className="text-amber-300" size={22} />
        </div>
        <label className="mt-4 block text-xs text-[#A1A4B0]">
          Microphone
          <select value={settings.microphoneDeviceId} onChange={e => update({ ...settings, microphoneDeviceId: e.target.value })} className="mt-2 w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-3 py-2 text-xs">
            <option value="default">Windows Default</option>
            {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
          </select>
        </label>
        <div className="mt-4 rounded-xl border border-[#252832] bg-[#12141C] p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold">Mic Test</p>
              <p className="text-[10px] text-[#5E626F]">Local monitoring is active only while testing.</p>
            </div>
            <button onClick={() => testing ? stopTest() : void startTest()} className={`rounded-lg px-3 py-2 text-xs font-bold ${testing ? 'bg-[#FF4655]' : 'bg-cyan-600'}`}>
              {testing ? 'Stop Test' : 'Start Test'}
            </button>
          </div>
          <div className="mt-4 flex h-14 items-end gap-1" aria-label={`Microphone level ${Math.round(level * 100)} percent`}>
            {Array.from({ length: 24 }).map((_, index) => (
              <span key={index} className={`h-full flex-1 rounded-sm transition-colors ${index / 24 <= level ? (index > 18 ? 'bg-red-400' : index > 13 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-[#252832]'}`} />
            ))}
          </div>
        </div>
        <Toggle label="Noise Suppression" description="Enable browser noise suppression and the WebAudio threshold gate." value={settings.noiseSuppression} onChange={value => update({ ...settings, noiseSuppression: value })} />
        <label className="mt-3 block text-xs text-[#A1A4B0]">
          Noise Threshold <span className="float-right text-cyan-300">{settings.noiseThreshold}%</span>
          <input type="range" min="0" max="100" value={settings.noiseThreshold} onChange={e => update({ ...settings, noiseThreshold: Number(e.target.value) })} className="mt-2 w-full accent-cyan-500" />
        </label>
        <Toggle label="Push To Talk" description="Mute the microphone until the bound key is held." value={settings.pushToTalk} onChange={value => update({ ...settings, pushToTalk: value })} />
        <input
          value={settings.pushToTalkKey}
          onKeyDown={e => {
            e.preventDefault();
            update({ ...settings, pushToTalkKey: e.code });
          }}
          onFocus={e => e.currentTarget.select()}
          readOnly
          placeholder="Add Hotkey"
          className="mt-2 w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-3 py-2 text-xs"
        />
        <Toggle label="Mono Audio Input" description="Downmix single-channel microphones for both ears." value={settings.monoInput} onChange={value => update({ ...settings, monoInput: value })} />
      </section>
    </div>
  );
}

function Toggle({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-4 border-t border-[#252832] pt-4">
      <div><p className="text-xs font-bold">{label}</p><p className="text-[10px] text-[#5E626F]">{description}</p></div>
      <button onClick={() => onChange(!value)} className={`rounded-full px-3 py-1.5 text-[10px] font-black ${value ? 'bg-cyan-600 text-white' : 'bg-[#252832] text-[#A1A4B0]'}`}>{value ? 'ON' : 'OFF'}</button>
    </div>
  );
}
