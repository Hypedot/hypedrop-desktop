import React from 'react';

type Props = {
  variant: 'top' | 'sidebar';
  onRemoveAds: () => void;
};

export default function AdSlot({ variant, onRemoveAds }: Props) {
  return (
    <div className={`rounded-2xl bg-panel px-5 py-4 text-sm ${variant === 'top' ? 'flex items-center justify-between gap-4' : ''}`}>
      <p className="text-soft"><span className="mr-2 text-dim">Sponsored</span>{variant === 'top' ? 'Record in 4K and hold up to five minutes with Bragbolt Pro.' : 'Stream without ads with Bragbolt Pro.'}</p>
      <button onClick={onRemoveAds} className={`font-medium text-amber-300 hover:text-amber-200 ${variant === 'top' ? 'whitespace-nowrap' : 'mt-2'}`}>Remove ads</button>
    </div>
  );
}
