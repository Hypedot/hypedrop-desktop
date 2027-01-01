import type { AudioSettings } from './recordingSettings';

const WORKED = 'hd_microphone_worked';
export const MICROPHONE_LOST = 'Your microphone was disconnected, so your voice is no longer recorded.';

/** Remembers that this PC has a microphone, so that losing it later is worth a warning. */
export const rememberMicrophone = () => localStorage.setItem(WORKED, 'true');
export const microphoneWorkedBefore = () => localStorage.getItem(WORKED) === 'true';

/** What to tell the player when the microphone did not open, or null when they do not expect one. */
export function microphoneProblem(
  settings: Pick<AudioSettings, 'enabledSources' | 'microphoneDeviceId'>, error: unknown, workedBefore: boolean
): string | null {
  if (settings.enabledSources?.microphone === false) return null;
  const chosen = !!settings.microphoneDeviceId && settings.microphoneDeviceId !== 'default';
  const name = (error as { name?: string } | null)?.name;
  const fix = 'Check Settings → Audio.';
  if (name === 'NotAllowedError') return `Windows is blocking the microphone, so your voice is not recorded. ${fix}`;
  if (name === 'NotReadableError') return `The microphone is in use by another program, so your voice is not recorded. ${fix}`;
  // A PC that never had a microphone should not be warned about it every time.
  if (!chosen && !workedBefore) return null;
  return `${chosen ? 'The microphone you chose' : 'No microphone'} was ${chosen ? 'not found' : 'found'}, so your voice is not recorded. ${fix}`;
}
