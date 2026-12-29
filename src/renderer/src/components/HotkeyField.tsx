import React, { useState } from 'react';

type Props = { label: string; value: string; onChange: (accelerator: string) => Promise<boolean> };

/** Turns a key press into the name Electron uses for it, or null if it cannot be a global hotkey. */
export function toAccelerator(event: Pick<React.KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey'>) {
  const { code } = event;
  const special: Record<string, string> = {
    Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown'
  };
  const functionKey = /^F([1-9]|1\d|2[0-4])$/.test(code);
  const key = functionKey ? code
    : /^Key[A-Z]$/.test(code) ? code.slice(3)
    : /^Digit\d$/.test(code) ? code.slice(5)
    : /^Numpad\d$/.test(code) ? `num${code.slice(6)}`
    : special[code];
  if (!key) return null;
  const modifiers = [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean);
  // A plain letter would stop working in every other program while HypeDrop runs.
  if (!modifiers.some(name => name !== 'Shift') && !functionKey && !special[code]) return null;
  return [...modifiers, key].join('+');
}

export default function HotkeyField({ label, value, onChange }: Props) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  return (
    <div className="rounded-lg border border-[#2D3039] bg-[#0D0E12] p-3">
      <p className="mb-2 text-xs text-[#A1A4B0]">{label}</p>
      <button
        type="button"
        onClick={() => { setListening(true); setError(''); }}
        onBlur={() => setListening(false)}
        onKeyDown={async event => {
          if (!listening || event.key === 'Tab') return;
          event.preventDefault();
          if (event.key === 'Escape') return setListening(false);
          if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
          const accelerator = toAccelerator(event);
          if (!accelerator) return setError('Use an F key, or combine a letter with Ctrl or Alt.');
          setListening(false);
          setError(await onChange(accelerator) ? '' : `${accelerator} is already in use.`);
        }}
        className={`w-full rounded border px-2 py-1.5 text-left text-xs text-white ${listening ? 'border-cyan-500 bg-cyan-500/10' : 'border-[#2D3039] bg-[#252832]'}`}
      >
        {listening ? 'Press a key…' : value}
      </button>
      {error && <p role="alert" className="mt-2 text-[11px] text-amber-300">{error}</p>}
    </div>
  );
}
