import React, { useEffect } from 'react';
import { TIER_NAMES } from './engine/dictionary';

export const FILL = ['bg-[#787c7e]', 'bg-[#c9b458]', 'bg-[#6aaa64]'];
export const COLOR_NAMES = ['gray', 'yellow', 'green'];
export const btn = 'rounded border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-sm font-medium hover:border-[var(--ink)] disabled:opacity-40';
export const primary = 'rounded bg-[var(--ink)] px-3 py-1.5 text-sm font-semibold text-[var(--bg)] disabled:opacity-40';
export const field = 'w-full rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-sm';
export const panel = 'rounded-md border border-[var(--line)] bg-[var(--panel)] p-4 min-w-0';

export function Tiles({ word, colors }: { word: string; colors: number[] }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={[...word].map((c, i) => `${c} ${COLOR_NAMES[colors[i]]}`).join(', ')}>
      {[...word].map((c, i) => <span key={i} aria-hidden className={`${FILL[colors[i]]} grid h-6 w-6 place-items-center text-xs font-bold text-white`}>{c}</span>)}
    </span>
  );
}

export function Badge({ tier }: { tier: number }) {
  const style = ['border-[#6aaa64]', 'border-[#c9b458]', 'border-dashed border-[#787c7e]'][tier];
  return <span className={`whitespace-nowrap rounded-full border-2 px-1.5 text-[10px] font-semibold leading-4 ${style}`}>{TIER_NAMES[tier]}</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/60 p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="my-6 w-full max-w-xl rounded-md border border-[var(--line)] bg-[var(--panel)] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className={btn} onClick={onClose}>Close</button>
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </div>
    </div>
  );
}
