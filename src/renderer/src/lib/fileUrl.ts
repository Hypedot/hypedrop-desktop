/** Local playback is restricted by the main process to files in the clip library. */
export function fileUrl(filePath: string) {
  const url = new URL('bragbolt-media://library/');
  url.searchParams.set('path', filePath);
  return url.href;
}
