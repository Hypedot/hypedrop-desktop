import React from 'react';
import { Copy, Scissors, UploadCloud, X } from 'lucide-react';
import { fileUrl } from '../lib/fileUrl';
import BetaBadge from './BetaBadge';

type Form = { title: string; discordHandle: string; region: string; mode: string; category: string; webhookUrl: string };

type Props = {
  video: { path: string; size?: number; libraryId?: string; publishedUrl?: string | null };
  form: Form;
  onChange: (patch: Partial<Form>) => void;
  publishing: boolean;
  onPublish: () => void;
  onTrim: () => void;
  onCopyLink: (url: string) => void;
  onClose: () => void;
  betaTester?: boolean;
};

const field = 'w-full rounded-lg border border-line bg-well p-2 text-sm text-white';

export default function ClipPublisher({ video, form, onChange, publishing, onPublish, onTrim, onCopyLink, onClose, betaTester }: Props) {
  const select = (label: string, key: 'region' | 'mode', options: string[]) => (
    <label className="text-xs text-soft">
      {label}
      <select value={form[key]} onChange={e => onChange({ [key]: e.target.value })} className={`mt-1 ${field}`}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  );

  return (
    <section className="glass mb-14 p-7">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="display text-2xl flex items-center gap-2">{video.publishedUrl ? 'Published' : 'Publish your clip'}{betaTester && <BetaBadge />}</h1>
        <button onClick={onClose} aria-label="Close preview" className="rounded-lg p-1.5 text-soft hover:bg-surface hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)]">
        <video src={fileUrl(video.path)} controls className="aspect-video w-full rounded-2xl bg-black object-contain" />
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); onPublish(); }}>
          <label className="block text-xs text-soft">
            Title
            <input value={form.title} maxLength={100} onChange={e => onChange({ title: e.target.value })} className={`mt-1 ${field}`} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            {select('Region', 'region', ['EU', 'NA', 'APAC'])}
            {select('Mode', 'mode', ['Veterans', 'Standard', 'Hardcore'])}
          </div>
          <label className="block text-xs text-soft">
            Category
            <input value={form.category} maxLength={40} onChange={e => onChange({ category: e.target.value })} className={`mt-1 ${field}`} />
          </label>
          <label className="block text-xs text-soft">
            Discord name
            <input value={form.discordHandle} maxLength={40} onChange={e => onChange({ discordHandle: e.target.value })} className={`mt-1 ${field}`} />
          </label>
          <p className="text-2xs text-soft">
            {form.webhookUrl ? 'Also posts to your Discord channel.' : 'Add a Discord webhook in Settings to post there too.'}
            {video.size ? ` · ${(video.size / 1024 / 1024).toFixed(1)} MB` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            {video.publishedUrl ? (
              <button type="button" onClick={() => onCopyLink(video.publishedUrl!)} className="flex items-center gap-2 rounded-lg bg-ice text-ink px-4 py-2 text-xs font-bold hover:bg-white">
                <Copy size={14} /> Copy link
              </button>
            ) : (
              <button type="submit" disabled={publishing} className="flex items-center gap-2 rounded-lg bg-ice text-ink px-4 py-2 text-xs font-bold hover:bg-white disabled:opacity-50">
                <UploadCloud size={14} /> {publishing ? 'Publishing…' : 'Publish'}
              </button>
            )}
            <button type="button" onClick={onTrim} className="flex items-center gap-2 rounded-lg bg-raised px-4 py-2 text-xs font-bold hover:bg-lift">
              <Scissors size={14} /> Trim
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
