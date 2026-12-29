import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Mic, Music2, Volume2 } from 'lucide-react';
import { requestMicrophone } from '../lib/liveAudio';
import { defaultAudioSettings, persistAudioSettings, type AudioSettings } from '../lib/recordingSettings';

type Props = {
  settings: AudioSettings;
  onChange: (settings: AudioSettings) => void;
};

const rows = [
  { id: 'game', label: 'PC Audio (game, Discord, music)', icon: Volume2 },
  { id: 'microphone', label: 'Microphone', icon: Mic },
  { id: 'clipSound', label: 'HypeDrop Clip Sound', icon: Music2 }
];

export default function AudioSettingsPanel({ settings, onChange }: Props) {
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

  return (
    <div className="space-y-5">
      <section className="glass p-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="display text-2xl">Volume mixer</h3>
          </div>
          <Headphones className="text-cyan-300" size={22} />
        </div>
        <div className="mt-4 space-y-2">
          {rows.map(row => (
            <div key={row.id} className="grid grid-cols-[22px_230px_1fr_42px] items-center gap-3 rounded-xl bg-well p-3">
              <input type="checkbox" checked={settings.enabledSources[row.id] !== false} onChange={e => setEnabled(row.id, e.target.checked)} className="accent-[#7F97FF]" />
              <span className="flex items-center gap-2 text-xs font-semibold"><row.icon size={15} className="text-cyan-300" />{row.label}</span>
              <input type="range" min="0" max="100" value={settings.levels[row.id] ?? 100} onChange={e => update({ ...settings, levels: { ...settings.levels, [row.id]: Number(e.target.value) } })} className="accent-[#7F97FF]" />
              <span className="text-right text-2xs text-soft">{settings.levels[row.id] ?? 100}%</span>
            </div>
          ))}
        </div>
      </section>

      <section className="glass p-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="display text-2xl">Input and voice controls</h3>
          </div>
          <Mic className="text-amber-300" size={22} />
        </div>
        <label className="mt-4 block text-xs text-soft">
          Microphone
          <select value={settings.microphoneDeviceId} onChange={e => update({ ...settings, microphoneDeviceId: e.target.value })} className="mt-2 w-full rounded-lg bg-well px-3 py-2 text-xs">
            <option value="default">Windows Default</option>
            {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
          </select>
        </label>
        <div className="mt-4 rounded-xl bg-well p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold">Mic Test</p>
              <p className="text-xs text-soft">Local monitoring is active only while testing.</p>
            </div>
            <button onClick={() => testing ? stopTest() : void startTest()} className={`rounded-lg px-3 py-2 text-xs font-bold ${testing ? 'bg-signal' : 'bg-ice text-ink'}`}>
              {testing ? 'Stop Test' : 'Start Test'}
            </button>
          </div>
          <div className="mt-4 flex h-14 items-end gap-1" aria-label={`Microphone level ${Math.round(level * 100)} percent`}>
            {Array.from({ length: 24 }).map((_, index) => (
              <span key={index} className={`h-full flex-1 rounded-sm transition-colors ${index / 24 <= level ? (index > 18 ? 'bg-red-400' : index > 13 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-raised'}`} />
            ))}
          </div>
        </div>
        <Toggle label="Noise Suppression" description="Enable browser noise suppression and the WebAudio threshold gate." value={settings.noiseSuppression} onChange={value => update({ ...settings, noiseSuppression: value })} />
        <label className="mt-3 block text-xs text-soft">
          Noise Threshold <span className="float-right text-cyan-300">{settings.noiseThreshold}%</span>
          <input type="range" min="0" max="100" value={settings.noiseThreshold} onChange={e => update({ ...settings, noiseThreshold: Number(e.target.value) })} className="mt-2 w-full accent-[#7F97FF]" />
        </label>
        <Toggle label="Push To Talk" description="Mute the microphone until the key is held. Works only while the HypeDrop window is focused." value={settings.pushToTalk} onChange={value => update({ ...settings, pushToTalk: value })} />
        <input
          value={settings.pushToTalkKey}
          onKeyDown={e => {
            e.preventDefault();
            update({ ...settings, pushToTalkKey: e.code });
          }}
          onFocus={e => e.currentTarget.select()}
          readOnly
          placeholder="Add Hotkey"
          className="mt-2 w-full rounded-lg bg-well px-3 py-2 text-xs"
        />
        <Toggle label="Mono Audio Input" description="Downmix single-channel microphones for both ears." value={settings.monoInput} onChange={value => update({ ...settings, monoInput: value })} />
      </section>
    </div>
  );
}

function Toggle({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-4 border-t border-line pt-4">
      <div><p className="text-xs font-bold">{label}</p><p className="text-xs text-soft">{description}</p></div>
      <button onClick={() => onChange(!value)} className={`rounded-full px-3 py-1.5 text-2xs font-bold ${value ? 'bg-iris text-white ' : 'bg-raised text-soft'}`}>{value ? 'ON' : 'OFF'}</button>
    </div>
  );
}
