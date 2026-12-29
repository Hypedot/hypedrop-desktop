import React from 'react';
import { Cpu, Gauge } from 'lucide-react';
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
      <section className="rounded-2xl border border-[#30343F] bg-[#0B0D12] p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black tracking-[0.2em] text-cyan-400">RECORDING QUALITY</p>
            <h3 className="mt-1 text-sm font-bold">Capture performance and output</h3>
          </div>
          <Gauge className="text-cyan-300" size={22} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {presets.map(preset => (
            <button key={preset.id} onClick={() => update(applyRecordingPreset(settings, preset.id))} className={`relative rounded-xl border p-4 text-left transition-colors ${settings.preset === preset.id ? 'border-cyan-500 bg-cyan-500/10' : 'border-[#2D3039] bg-[#12141C]'}`}>
              {settings.preset === preset.id && <span className="absolute right-3 top-3 text-cyan-300">✓</span>}
              <p className="text-xs font-black">{preset.title}</p>
              <p className="mt-1 text-[11px] text-cyan-300">{preset.detail}</p>
              <p className="mt-2 text-[10px] text-[#5E626F]">{preset.description}</p>
            </button>
          ))}
        </div>
        {settings.preset === 'custom' && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#2D3039] bg-[#12141C] p-4">
            <select value={`${settings.width}x${settings.height}`} onChange={e => { const [width, height] = e.target.value.split('x').map(Number); update({ ...settings, width, height }); }} className="rounded-lg border border-[#2D3039] bg-[#0B0D12] px-3 py-2 text-xs">
              <option value="640x360">360p</option><option value="1280x720">720p</option><option value="1920x1080">1080p</option><option value="2560x1440">1440p</option><option value="3840x2160">4K</option>
            </select>
            <select value={settings.fps} onChange={e => update({ ...settings, fps: Number(e.target.value) })} className="rounded-lg border border-[#2D3039] bg-[#0B0D12] px-3 py-2 text-xs">
              {[30, 60, 120, 144].map(fps => <option key={fps} value={fps}>{fps} FPS</option>)}
            </select>
            <label className="col-span-2 text-xs text-[#A1A4B0]">Bitrate <span className="float-right text-cyan-300">{settings.bitrateKbps} kbps</span>
              <input type="range" min="1000" max="50000" step="500" value={settings.bitrateKbps} onChange={e => update({ ...settings, bitrateKbps: Number(e.target.value) })} className="mt-2 w-full accent-cyan-500" />
            </label>
          </div>
        )}
      </section>
      <section className="rounded-2xl border border-[#30343F] bg-[#0B0D12] p-5">
        <div className="flex items-center gap-2"><Cpu size={18} className="text-amber-300" /><h3 className="text-sm font-bold">Hardware Encoding</h3></div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <label className="text-[10px] text-[#A1A4B0]">Video Encoder
            <select value={settings.encoder} onChange={e => update({ ...settings, encoder: e.target.value as 'gpu' | 'cpu' })} className="mt-1 block w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-2 py-2 text-xs"><option value="gpu">GPU</option><option value="cpu">CPU</option></select>
          </label>
          <label className="text-[10px] text-[#A1A4B0]">Selected GPU
            <select value={settings.gpu} disabled={settings.encoder === 'cpu'} onChange={e => update({ ...settings, gpu: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-2 py-2 text-xs disabled:opacity-50"><option>Auto</option>{gpus.map(gpu => <option key={gpu}>{gpu}</option>)}</select>
          </label>
          <label className="text-[10px] text-[#A1A4B0]">Codec
            <select value={settings.codec} onChange={e => update({ ...settings, codec: e.target.value as 'h264' | 'h265' | 'av1' })} className="mt-1 block w-full rounded-lg border border-[#2D3039] bg-[#12141C] px-2 py-2 text-xs"><option value="h264">H264</option><option value="h265">H265</option><option value="av1">AV1</option></select>
          </label>
        </div>
      </section>
    </div>
  );
}

