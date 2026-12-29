import React, { useState } from 'react';
import { Switch } from './Controls';

const OPTIONS = [
  { key: 'hd_countdown', label: 'Countdown before recording', text: 'Three seconds to get ready. Turn it off to record at once.' },
  { key: 'hd_effects', label: 'Light and motion', text: 'Waves, page changes and button effects. They stop by themselves while you are in a game.' },
  { key: 'hd_interface_sounds', label: 'Interface sounds', text: 'Taps and rewards. Always silent while you record, stream or keep a replay.' }
];

export default function EffectSettings() {
  const [values, setValues] = useState(() => OPTIONS.map(option => localStorage.getItem(option.key) !== 'false'));
  return (
    <>
      {OPTIONS.map((option, index) => (
        <div key={option.key} className="flex items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-white">{option.label}</p>
            <p className="text-2xs text-dim">{option.text}</p>
          </div>
          <Switch
            label={option.label}
            checked={values[index]}
            onChange={on => {
              localStorage.setItem(option.key, String(on));
              setValues(values.map((value, position) => (position === index ? on : value)));
            }}
          />
        </div>
      ))}
    </>
  );
}
