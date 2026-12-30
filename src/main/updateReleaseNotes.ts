import { releaseNotes } from '../renderer/src/data/releaseNotes';

export type UpdateReleaseSummary = { title: string; highlights: string[] };

// Only public highlights belong on the startup screen. Staff notes stay in Settings.
export function getUpdateReleaseSummary(
  version: string,
  releaseName?: string | null,
  remoteNotes?: string | Array<{ version: string; note: string | null }> | null
): UpdateReleaseSummary | undefined {
  const normalize = (value: string) => value.trim().replace(/^v/i, '');
  const local = releaseNotes.find(note => normalize(note.version) === normalize(version));
  if (local) return { title: local.title, highlights: local.highlights };

  const body = typeof remoteNotes === 'string'
    ? remoteNotes
    : remoteNotes?.find(note => normalize(note.version) === normalize(version))?.note;
  if (!body) return undefined;
  // Release metadata may contain Markdown or HTML. Render it as plain text in the splash.
  const highlights = body.slice(0, 8000).split(/\r?\n/)
    .map(line => line.replace(/<[^>]*>/g, '').replace(/^\s*(?:#{1,6}\s*|[-*+]\s+|\d+\.\s+)/, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__/g, '').trim())
    .filter(Boolean).slice(0, 30);
  return highlights.length ? { title: releaseName?.trim().slice(0, 160) || 'Release notes', highlights } : undefined;
}
