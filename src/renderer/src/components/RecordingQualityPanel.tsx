import React, { useState } from 'react';
import { Cpu, Gauge } from 'lucide-react';
import { hardwareTestEnabled, probeHardwareH264, setHardwareTest } from '../lib/recorderCodec';
import { applyRecordingPreset, persistQualitySettings, type RecordingPreset, type RecordingQualitySettings } from '../lib/recordingSettings';

type Props = {
  settings: RecordingQualitySettings;
  onChange: (settings: RecordingQualitySettings) => void;
  gpus: string[];
};

const presets: { id: RecordingPreset; title: string; detail: string; description: string }[] = [
  { id: 'low', title: 'Low Quality', detail: '360p 24 FPS', description: 'Lower end PCs & faster uploads' },
  { id: 'standard', title: 'Standard', detail: '720p 60 FPS', description: 'Performance & fast sharing' },
  { id: 'high', title: 'High Quality', detail: '1080p 60 FPS', description: 'Higher quality & slower uploads' },
  { id: 'custom', title: 'Custom', detail: 'Customize your own settings', description: 'Resolution, frame rate and bitrate' }
];

export default function RecordingQualityPanel({ settings, onChange, gpus }: Props) {
  const update = (next: RecordingQualitySettings) => {
    persistQualitySettings(next);
    onChange(next);
  };
  return (
    <div className="space-y-5">
      <section className="glass p-7">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="display text-2xl">Recording quality</h3>
          </div>
          <Gauge className="text-cyan-300" size={22} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {presets.map(preset => (
            <button key={preset.id} onClick={() => update(applyRecordingPreset(settings, preset.id))} className={`relative rounded-xl border p-4 text-left transition-colors ${settings.preset === preset.id ? 'border-ice bg-raised' : 'border-transparent bg-well'}`}>
              {settings.preset === preset.id && <span className="absolute right-3 top-3 text-cyan-300">✓</span>}
              <p className="text-xs font-bold">{preset.title}</p>
              <p className="mt-1 text-2xs text-cyan-300">{preset.detail}</p>
              <p className="mt-2 text-xs text-soft">{preset.description}</p>
            </button>
          ))}
        </div>
        {settings.preset === 'custom' && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-well p-4">
            <select value={`${settings.width}x${settings.height}`} onChange={e => { const [width, height] = e.target.value.split('x').map(Number); update({ ...settings, width, height }); }} className="rounded-lg bg-well px-3 py-2 text-xs">
              <option value="640x360">360p</option><option value="1280x720">720p</option><option value="1920x1080">1080p</option><option value="2560x1440">1440p</option><option value="3840x2160">4K</option>
            </select>
            <select value={settings.fps} onChange={e => update({ ...settings, fps: Number(e.target.value) })} className="rounded-lg bg-well px-3 py-2 text-xs">
              {[30, 60, 120, 144].map(fps => <option key={fps} value={fps}>{fps} FPS</option>)}
            </select>
            <label className="col-span-2 text-xs text-soft">Bitrate <span className="float-right text-cyan-300">{settings.bitrateKbps} kbps</span>
              <input type="range" min="1000" max="50000" step="500" value={settings.bitrateKbps} onChange={e => update({ ...settings, bitrateKbps: Number(e.target.value) })} className="mt-2 w-full accent-[#5C78F0]" />
            </label>
          </div>
        )}
      </section>
      <section className="glass p-7">
        <div className="flex items-center gap-2"><Cpu size={18} className="text-amber-300" /><h3 className="text-lg font-semibold">Hardware encoding</h3></div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <label className="text-2xs text-soft">Video Encoder
            <select value={settings.encoder} onChange={e => update({ ...settings, encoder: e.target.value as 'gpu' | 'cpu' })} className="mt-1 block w-full rounded-lg bg-well px-2 py-2 text-xs"><option value="gpu">GPU</option><option value="cpu">CPU</option></select>
          </label>
          <label className="text-2xs text-soft">Selected GPU
            <select value={settings.gpu} disabled={settings.encoder === 'cpu'} onChange={e => update({ ...settings, gpu: e.target.value })} className="mt-1 block w-full rounded-lg bg-well px-2 py-2 text-xs disabled:opacity-50"><option>Auto</option>{gpus.map(gpu => <option key={gpu}>{gpu}</option>)}</select>
          </label>
          <label className="text-2xs text-soft">Codec
            <select value={settings.codec} onChange={e => update({ ...settings, codec: e.target.value as 'h264' | 'h265' | 'av1' })} className="mt-1 block w-full rounded-lg bg-well px-2 py-2 text-xs"><option value="h264">H264</option><option value="h265">H265</option><option value="av1">AV1</option></select>
          </label>
        </div>
        <HardwareTest settings={settings} />
      </section>
    </div>
  );
}

/** Off for everyone until the numbers from real PCs are in. See docs/recorder-h264-experiment.md. */
function HardwareTest({ settings }: { settings: RecordingQualitySettings }) {
  const [on, setOn] = useState(hardwareTestEnabled);
  const [result, setResult] = useState('');
  const change = async (next: boolean) => {
    setHardwareTest(next);
    setOn(next);
    setResult('');
    if (!next) return;
    setResult('Testing your graphics card…');
    const probe = await probeHardwareH264({ width: settings.width, height: settings.height, bitrateKbps: settings.bitrateKbps });
    setResult(probe.ok
      ? 'Your graphics card passed. New recordings use it. Turn instant replay off and on to use it there too.'
      : `Not possible here, so recording stays as it was. ${probe.why}.`);
  };
  return (
    <div className="mt-4 border-t border-line pt-4">
      <label className="flex items-start gap-3 text-xs">
        <input type="checkbox" checked={on} onChange={event => void change(event.target.checked)} className="mt-0.5" />
        <span><span className="font-semibold">Test: let the graphics card encode while you play</span>
          <span className="mt-0.5 block text-2xs text-soft">Can cost fewer FPS. If it does not work on your PC, recording continues the normal way.</span></span>
      </label>
      {on && result && <p role="status" className="mt-2 text-2xs text-soft">{result}</p>}
    </div>
  );
}
