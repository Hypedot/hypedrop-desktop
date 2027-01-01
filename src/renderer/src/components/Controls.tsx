import React from 'react';

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`slant relative h-7 w-[52px] flex-shrink-0 transition-colors ${checked ? 'bg-[#5F80FF]' : 'bg-lift'}`}
    >
      <span className={`absolute left-1 top-1 h-5 w-6 -skew-x-[20deg] transition-transform ${checked ? 'translate-x-5 bg-white' : 'translate-x-0.5 bg-chalk'}`} />
    </button>
  );
}

type Option<T> = { value: T; label: string; pro?: boolean };

/** One choice out of a few. `pro` marks what the free plan does not include. */
export function Segmented<T extends string | number>({ options, value, onChange, label, isPro }: {
  options: readonly Option<T>[]; value: T | null; onChange: (value: T) => void; label: string; isPro: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-well p-1">
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          title={option.pro && !isPro ? 'Included in Bragbolt Pro' : undefined}
          onClick={() => onChange(option.value)}
          className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
            value === option.value ? 'bg-iris text-white' : option.pro && !isPro ? 'text-amber-300 hover:bg-surface' : 'text-soft hover:bg-surface hover:text-chalk'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
