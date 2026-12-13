import React, { useState } from 'react';
import { Analysis, Turn } from './engine/analyze';
import { ALL_GREEN, colorsToPattern } from './engine/pattern';
import { LIKELY } from './engine/dictionary';
import { Badge, Modal, Tiles, btn, panel } from './ui';

export const averages = (a: Analysis) => {
  const t = a.turns.filter(x => !x.error);
  const avg = (f: (x: Turn) => number) => (t.length ? Math.round(t.reduce((s, x) => s + f(x), 0) / t.length) : 0);
  return { n: t.length, skill: avg(x => x.skill), luck: avg(x => x.luck), solved: t.some(x => colorsToPattern(x.colors) === ALL_GREEN) };
};
const num = (x: number) => x.toLocaleString();
const pct = (x: number) => (x >= 10 ? x.toFixed(0) : x >= 0.1 ? x.toFixed(1) : x > 0 ? x.toPrecision(2) : '0') + '%';

function takeaway(a: Analysis): string {
  const t = a.turns.filter(x => !x.error);
  if (!t.length) return '';
  const f = t[0];
  const out = [`${f.word} narrowed ${num(f.beforeCount)} words down to ${num(f.afterLikely)} likely and ${num(f.afterCount - f.afterLikely)} less likely answers.`];
  const win = t.findIndex(x => colorsToPattern(x.colors) === ALL_GREEN);
  if (win >= 0) {
    const w = t[win];
    const kind = w.tier === LIKELY ? '' : w.tier === 1 ? ', an uncommon answer,' : ', a very unlikely answer,';
    out.push(w.beforeCount === 1 ? `Turn ${win + 1} solved ${w.word}${kind} once it was the only word left.` : `Turn ${win + 1} hit ${w.word}${kind} when it held ${pct(w.winProb * 100)} of the remaining probability.`);
  } else out.push(`${num(t[t.length - 1].afterCount)} candidates remain; the leader is ${t[t.length - 1].remaining[0]?.word} at ${pct(t[t.length - 1].remaining[0]?.q * 100)}.`);
  const worst = t.reduce((m, x, i) => (x.skill < t[m].skill ? i : m), 0);
  if (t[worst].skill < 85) out.push(`The biggest slip was turn ${worst + 1}: ${t[worst].top[0].word} was worth ${t[worst].top[0].V.toFixed(2)} against ${t[worst].V.toFixed(2)} for ${t[worst].word}.`);
  return out.join(' ');
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div><div className="font-display text-3xl font-bold tabular-nums">{value}</div></div>;
}
function Meter({ value, color }: { value: number; color: string }) {
  return <div className="mt-1 h-1.5 w-14 bg-[var(--line)]"><div className={`h-full ${color}`} style={{ width: `${(value / 99) * 100}%` }} /></div>;
}

export function Results({ a }: { a: Analysis }) {
  const [open, setOpen] = useState<number | null>(null);
  const s = averages(a);
  const shown = open !== null ? a.turns[open] : undefined;
  return (
    <>
      {s.n > 0 && (
        <section className={panel} aria-label="Game summary">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Average skill" value={s.skill} />
            <Stat label="Average luck" value={s.luck} />
            <Stat label="Your guesses" value={s.solved ? s.n : `${s.n} so far`} />
            <Stat label="Bot guesses" value={a.bot ? a.bot.length : '–'} />
          </div>
          <p className="mt-3 max-w-prose">{takeaway(a)}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">{a.bot ? `Bot line: ${a.bot.join(' → ')}` : 'The bot line appears once the answer is known.'}</p>
        </section>
      )}
      <section className={panel}>
        <h2 className="mb-2 text-lg font-bold">Turn by turn</h2>
        {a.turns.map((t, i) => t.error ? (
          <p key={i} role="alert" className="mt-2 rounded border-2 border-[var(--bad)] p-3 text-sm"><b>Turn {i + 1} cannot be scored.</b> {t.error} Later rows are not scored either.</p>
        ) : null)}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm tabular-nums">
            <thead className="text-left text-xs uppercase tracking-wide text-[var(--muted)]">
              <tr>{['Guess', 'Skill', 'Luck', 'Bits exp / got', 'Remaining', 'Top 3 (H bits · V)'].map(h => <th key={h} className="py-1 pr-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {a.turns.map((t, i) => t.error ? null : (
                <tr key={i} className="border-t border-[var(--line)] align-top">
                  <td className="py-2 pr-3">
                    <Tiles word={t.word} colors={t.colors} />
                    <div className="mt-1 flex flex-wrap gap-1"><Badge tier={t.tier} />
                      {t.violations.length > 0 && <span title={t.violations.join('. ')} className="rounded-full bg-[var(--bad)] px-2 text-[10px] font-semibold leading-5 text-white">Hard mode: {t.lostBits.toFixed(2)} bits lost</span>}
                    </div>
                    {t.violations.length > 0 && <div className="mt-1 max-w-[12rem] text-xs text-[var(--muted)]">{t.violations.join('. ')}</div>}
                  </td>
                  <td className="py-2 pr-3 text-xl font-bold">{t.skill}<Meter value={t.skill} color="bg-[#6aaa64]" /></td>
                  <td className="py-2 pr-3 text-xl font-bold">{t.luck}<Meter value={t.luck} color="bg-[#c9b458]" /></td>
                  <td className="py-2 pr-3">{t.H.toFixed(2)} / {t.bits.toFixed(2)}</td>
                  <td className="py-2 pr-3">
                    <button className={btn} onClick={() => setOpen(i)} aria-label={`Inspect ${t.afterCount} remaining words after turn ${i + 1}`}>{num(t.afterCount)} · {pct(t.massPct)}</button>
                  </td>
                  <td className="py-2">
                    <ol>{t.top.map(g => <li key={g.word} className="flex gap-2 whitespace-nowrap"><b className="w-14">{g.word}</b><span>{g.H.toFixed(2)} · {g.V.toFixed(2)}</span>{g.tier !== LIKELY && <Badge tier={g.tier} />}</li>)}</ol>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">Suggestions and the bot use Likely words only, unless none can still be the answer. Remaining shows the word count and the share of the previous turn's probability that survived. V = H + chance of winning immediately.</p>
      </section>
      {shown && (
        <Modal title={`Remaining after ${shown.word}`} onClose={() => setOpen(null)}>
          <p className="text-sm">{num(shown.afterCount)} words, sorted by posterior likelihood{shown.afterCount > shown.remaining.length ? ` (first ${shown.remaining.length} shown)` : ''}.</p>
          <ul className="max-h-[60vh] overflow-y-auto tabular-nums">
            {shown.remaining.map(c => <li key={c.word} className="flex items-center gap-3 border-t border-[var(--line)] py-1"><b className="w-16">{c.word}</b><span className="w-16 text-right text-sm">{pct(c.q * 100)}</span><Badge tier={c.tier} /></li>)}
          </ul>
        </Modal>
      )}
    </>
  );
}
