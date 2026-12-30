export type UpdateInstallContext = {
  automatic: boolean;
  userSessionStarted: boolean;
  recording: boolean;
  live: boolean;
  rendererBusy: boolean;
  activeEncoder: boolean;
  installing: boolean;
  downloaded: boolean;
  packaged: boolean;
};

export function canInstallUpdate(context: UpdateInstallContext): boolean {
  return context.packaged && context.downloaded && !context.installing &&
    !context.recording && !context.live && !context.rendererBusy && !context.activeEncoder &&
    (!context.automatic || !context.userSessionStarted);
}
