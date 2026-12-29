/** A path such as `C:\Clips\100% win #1.mp4` breaks a plain `file://` link, so each part is encoded. */
export function fileUrl(filePath: string) {
  const encoded = filePath.replace(/\\/g, '/').split('/')
    .map((part, index) => (index === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)))
    .join('/');
  // Network folders (\\server\share) already begin with two slashes.
  return encoded.startsWith('//') ? `file:${encoded}` : `file:///${encoded.replace(/^\//, '')}`;
}
