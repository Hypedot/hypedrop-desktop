import { protocol } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { parseByteRange } from './byteRange';

// Register before Electron becomes ready. This scheme grants access only to library entries.
export function registerLocalMediaScheme() {
  protocol.registerSchemesAsPrivileged([{
    scheme: 'bragbolt-media',
    privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true }
  }]);
}

export function handleLocalMedia(getLibrary: () => { filePath?: string }[]) {
  protocol.handle('bragbolt-media', async request => {
    try {
      const url = new URL(request.url);
      const requested = url.searchParams.get('path');
      if (url.hostname !== 'library' || !requested || !path.isAbsolute(requested) || !['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, { status: 400 });
      }
      const normalize = (value: string) => process.platform === 'win32' ? value.toLowerCase() : value;
      const allowed = getLibrary().some(entry => typeof entry.filePath === 'string'
        && normalize(path.resolve(entry.filePath)) === normalize(path.resolve(requested)));
      if (!allowed) return new Response(null, { status: 403 });
      const real = await fs.promises.realpath(requested);
      const stat = await fs.promises.stat(real);
      if (!stat.isFile()) return new Response(null, { status: 404 });
      // Older imports used .mp4 for every format, including WebM.
      const handle = await fs.promises.open(real, 'r');
      const head = Buffer.alloc(4);
      try { await handle.read(head, 0, 4, 0); } finally { await handle.close(); }
      const isWebm = head.equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
      const range = parseByteRange(request.headers.get('range'), stat.size);
      if (range === false) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
      const headers = new Headers({
        'Accept-Ranges': 'bytes',
        'Content-Type': isWebm ? 'video/webm' : ({ '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska' } as Record<string, string>)[path.extname(real).toLowerCase()] || 'application/octet-stream',
        'Content-Length': String(range ? range.end - range.start + 1 : stat.size)
      });
      if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${stat.size}`);
      const body = request.method === 'HEAD' ? null : Readable.toWeb(fs.createReadStream(real, range || undefined));
      return new Response(body as ReadableStream | null, { status: range ? 206 : 200, headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
