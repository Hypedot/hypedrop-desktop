/**
 * Writes a recording to disk while it runs. Keeping it in memory and sending it as one array
 * failed for anything above about 134 MB, which is roughly 90 seconds at 12 Mbps.
 */
export async function openCaptureFile() {
  const api = window.electronAPI!;
  const id = await api.openCaptureFile();
  let queue: Promise<void> = Promise.resolve();
  let failure: unknown = null;

  return {
    write(blob: Blob) {
      queue = queue.then(async () => {
        if (failure) return;
        try {
          await api.writeCaptureFile(id, new Uint8Array(await blob.arrayBuffer()));
        } catch (err) {
          failure = err;
          console.error('Recording could not be written to disk:', err);
        }
      });
    },
    /** Everything written before a disk error is still returned. */
    async finish() {
      await queue;
      const file = await api.closeCaptureFile(id);
      return { filePath: file!.filePath, incomplete: !!failure };
    },
    async discard() {
      await queue;
      await api.closeCaptureFile(id, true).catch(() => {});
    }
  };
}
