import React, { useRef, useState } from 'react';
import { COLOR_NAMES, FILL } from './ui';

export interface Draft { letters: string[]; colors: number[] }
export const emptyBoard = (): Draft[] => Array.from({ length: 6 }, () => ({ letters: ['', '', '', '', ''], colors: [0, 0, 0, 0, 0] }));

export function Grid({ board, onChange, auto }: { board: Draft[]; onChange: (b: Draft[]) => void; auto: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [focus, setFocus] = useState(0);
  /** Index of the first empty tile: nothing beyond it can be reached, so rows are filled in order with no gaps. */
  const firstEmpty = (b: Draft[]) => { const k = b.flatMap(r => r.letters).findIndex(ch => !ch); return k < 0 ? 29 : k; };
  const moving = useRef(false);   // focus moves made by go() are already clamped; the board in this render may be stale
  const go = (i: number, b: Draft[] = board) => {
    moving.current = true;
    try { refs.current[Math.max(0, Math.min(firstEmpty(b), i))]?.focus(); } finally { moving.current = false; }
  };
  const reachable = (i: number) => i <= firstEmpty(board);
  const edit = (i: number, fn: (r: Draft, c: number) => void) => {
    const next = board.map(r => ({ letters: [...r.letters], colors: [...r.colors] }));
    fn(next[Math.floor(i / 5)], i % 5);
    onChange(next);
  };
  const filled = (i: number) => !!board[Math.floor(i / 5)].letters[i % 5];
  /** The tile a color command applies to: the focused one, or the letter just typed before it. */
  const target = (i: number) => (filled(i) ? i : i > 0 && filled(i - 1) ? i - 1 : -1);
  const paint = (i: number, color: number) => { if (auto) return; const t = target(i); if (t >= 0) edit(t, (r, c) => { r.colors[c] = color; }); };

  const type = (i: number, text: string) => {
    const letters = text.toUpperCase().replace(/[^A-Z]/g, '');
    if (!letters) return;
    const next = board.map(r => ({ letters: [...r.letters], colors: [...r.colors] }));
    let p = i;
    for (const ch of letters) { if (p > 29) break; next[Math.floor(p / 5)].letters[p % 5] = ch; p++; }
    onChange(next);
    go(p, next);
  };
  const key = (e: React.KeyboardEvent, i: number) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); type(i, e.key); }
    else if ('123'.includes(e.key) && e.key.length === 1) { e.preventDefault(); paint(i, +e.key - 1); }
    else if (e.key === 'Backspace') {
      e.preventDefault();
      const t = filled(i) ? i : i - 1;
      if (t >= 0) {
        edit(t, (r, c) => { r.letters.splice(c, 1); r.colors.splice(c, 1); r.letters.push(''); r.colors.push(0); });
        go(t);
      }
    } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); go(i - 5); }
    else if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); go(i + 5); }
    else if (e.key.length === 1) e.preventDefault();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="grid w-full max-w-[19rem] grid-cols-5 gap-1.5">
        {board.flatMap((row, r) => row.letters.map((ch, c) => {
          const i = r * 5 + c;
          return (
            <input key={i} id={`tile-${i}`} ref={el => { refs.current[i] = el; }} value={ch}
              aria-label={`Row ${r + 1} letter ${c + 1}${ch ? `, ${ch}, ${COLOR_NAMES[row.colors[c]]}` : ''}`}
              autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-disabled={!reachable(i)}
              onFocus={() => { if (!moving.current && !reachable(i)) go(i); else setFocus(i); }} onKeyDown={e => key(e, i)}
              onChange={e => {
                const v = e.target.value;
                if (!v) edit(i, (rr, cc) => { rr.letters.splice(cc, 1); rr.colors.splice(cc, 1); rr.letters.push(''); rr.colors.push(0); });
                else if (/[123]$/.test(v)) paint(i, +v.slice(-1) - 1);
                else type(i, ch && v.length === 2 ? v.replace(ch, '') || ch : v);
              }}
              onClick={() => !auto && ch && reachable(i) && edit(i, (rr, cc) => { rr.colors[cc] = (rr.colors[cc] + 1) % 3; })}
              className={`aspect-square w-full min-w-0 ${auto ? '' : 'cursor-pointer'} border-2 text-center text-2xl font-bold uppercase caret-transparent ${
                ch ? `${FILL[row.colors[c]]} border-transparent text-white` : 'border-[var(--line)] bg-transparent'}`} />
          );
        }))}
      </div>
      {!auto && <div className="flex flex-wrap justify-center gap-2" aria-label="Color the selected tile">
        {['Gray', 'Yellow', 'Green'].map((n, k) => (
          <button key={n} onMouseDown={e => e.preventDefault()} onClick={() => paint(focus, k)}
            className={`${FILL[k]} rounded px-3 py-1 text-sm font-semibold text-white`}>{k + 1} {n}</button>
        ))}
      </div>}
    </div>
  );
}
