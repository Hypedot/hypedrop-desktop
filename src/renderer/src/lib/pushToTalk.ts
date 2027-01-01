/**
 * Opens the microphone while the key is held. Returns a function that stops listening.
 * The window gets no key-up once another program is in front, so leaving it also closes the microphone.
 */
export function bindPushToTalk(target: EventTarget, key: string, setPressed: (pressed: boolean) => void) {
  const down = (event: Event) => { if ((event as KeyboardEvent).code === key) setPressed(true); };
  const up = (event: Event) => { if ((event as KeyboardEvent).code === key) setPressed(false); };
  const left = () => setPressed(false);
  setPressed(false);
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', left);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', left);
  };
}
