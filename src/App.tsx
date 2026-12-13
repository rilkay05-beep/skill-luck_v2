import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN, DEFAULT_PENALTY, PriorSettings, WordList, buildDictionary } from './engine/dictionary';
import { Analysis, Row, patternToColors } from './engine/analyze';
import { evaluateGuess, runAssertions } from './engine/pattern';
import { run, Job } from './engine/worker';
import { createWorker } from './createWorker';
import { useStored } from './storage';
import { useInstallPrompt } from './install';
import { Draft, Grid, emptyBoard } from './Grid';
import { DictionaryManager, ShareImport } from './Dialogs';
import { Results, averages } from './Results';
import { Badge, Tiles, btn, field, panel, primary } from './ui';

interface Saved { id: number; name: string; rows: Row[]; skill: number; luck: number; guesses: number; solved: boolean; dict: string; answer?: string }

const toBoard = (rows: Row[]): Draft[] => emptyBoard().map((e, i) => rows[i] ? { letters: [...rows[i].word], colors: [...rows[i].colors] } : e);
const score = (word: string, answer: string) => patternToColors(evaluateGuess(word, answer));
const SAMPLES = [
  { label: 'Sample: common answer', answer: 'CHOIR', guesses: ['SLATE', 'CRONY', 'CHOIR'] },
  { label: 'Sample: rare answer', answer: 'KUDZU', guesses: ['CRANE', 'MOIST', 'BUDDY', 'KUDZU'] },
];
const assertionFailures = runAssertions();

export default function App() {
  const [storageFailed, setStorageFailed] = useState(false);
  const fail = () => setStorageFailed(true);
  const [custom, setCustom] = useStored<WordList[]>('lists', [], fail);
  const [activeId, setActive] = useStored('active', 'builtin');
  const [uniform, setUniform] = useStored('uniform', false);
  const [penalties, setPenalties] = useStored<Record<string, number>>('penalties', {});
  const [games, setGames] = useStored<Saved[]>('games', [], fail);
  const [board, setBoard] = useStored<Draft[]>('board', toBoard(SAMPLES[0].guesses.map(w => ({ word: w, colors: score(w, SAMPLES[0].answer) }))));
  const [manual, setManual] = useStored('manual', false);
  const [answer, setAnswer] = useStored('answer', SAMPLES[0].answer);
  const [extra, setExtra] = useState<string[]>([]);
  const [modal, setModal] = useState<'dict' | 'share' | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const list = custom.find(l => l.id === activeId) ?? BUILTIN;
  const penalty = penalties[list.id] ?? DEFAULT_PENALTY[list.mode];
  const [livePenalty, setLivePenalty] = useState(penalty);
  useEffect(() => setLivePenalty(penalty), [penalty, list.id]);
  useEffect(() => {
    const t = setTimeout(() => livePenalty !== penalty && setPenalties(p => ({ ...p, [list.id]: livePenalty })), 150);
    return () => clearTimeout(t);
  }, [livePenalty]);

  const settings: PriorSettings = useMemo(() => ({ uniform, penalty }), [uniform, penalty]);
  const dict = useMemo(() => buildDictionary(list, settings, extra), [list, settings, extra]);

  const auto = !manual;
  const answerOk = answer.length === 5 && dict.index.has(answer);
  // With a known answer, tile colors are derived from it; otherwise they are the ones the player set.
  const shownBoard: Draft[] = !auto ? board : board.map(r => ({
    letters: r.letters,
    colors: answer.length === 5 && r.letters.every(Boolean) ? score(r.letters.join(''), answer) : [0, 0, 0, 0, 0],
  }));

  // Complete rows from the top, stopping at the first unfinished or unknown one.
  const typed = board.map(r => r.letters.join(''));
  const missing = [...new Set([...typed.filter((w, i) => w.length === 5 && board[i].letters.every(Boolean) && !dict.index.has(w)),
    ...(auto && answer.length === 5 && !answerOk ? [answer] : [])])];
  const rows: Row[] = [];
  for (let i = 0; i < 6 && (!auto || answerOk); i++) {
    if (!board[i].letters.every(Boolean) || !dict.index.has(typed[i])) break;
    rows.push({ word: typed[i], colors: shownBoard[i].colors });
    if (auto && typed[i] === answer) break;               // the game is over once solved
  }
  const incomplete = board.map((r, i) => ({ i, n: r.letters.filter(Boolean).length })).filter(x => x.n > 0 && x.n < 5);
  const gap = board.slice(rows.length + 1).some(r => r.letters.every(Boolean));
  const known = auto && answerOk ? answer : undefined;
  const rowsKey = JSON.stringify(rows);

  const worker = useRef<Worker | null | undefined>(undefined);
  const jobId = useRef(0);
  useEffect(() => {
    const id = ++jobId.current;
    if (!rows.length) { setAnalysis(null); setBusy(false); return; }
    setBusy(true); setError('');
    const job: Job = { id, list, settings, extra, rows, answer: known };
    const done = (result: Analysis) => { if (id === jobId.current) { setAnalysis(result); setBusy(false); } };
    const onMain = () => setTimeout(() => {
      if (id !== jobId.current) return;
      try { done(run(job)); } catch (e) { setError(String(e)); setBusy(false); }
    }, 30);
    const t = setTimeout(() => {
      if (worker.current === undefined) { try { worker.current = createWorker(); } catch { worker.current = null; } }
      const w = worker.current;
      if (!w) return void onMain();
      w.onmessage = e => {
        if (e.data.id !== jobId.current) return;
        if (e.data.error) { setError(e.data.error); setBusy(false); } else done(e.data.result);
      };
      w.onerror = () => { worker.current = null; onMain(); };
      w.postMessage(job);
    }, 120);
    return () => clearTimeout(t);
  }, [rowsKey, known, list, settings, extra]);

  const load = (r: Row[], known?: string) => { setBoard(toBoard(r)); setManual(!known); setAnswer(known ?? ''); setModal(null); };
  const loadSample = (s: typeof SAMPLES[number]) => load(s.guesses.map(w => ({ word: w, colors: score(w, s.answer) })), s.answer);
  const save = () => {
    if (!analysis) return;
    const s = averages(analysis);
    const g: Saved = { id: Date.now(), name: `${rows.map(r => r.word).join(' ')}`, rows, skill: s.skill, luck: s.luck, guesses: s.n, solved: s.solved, dict: list.name, answer: known };
    setGames(list_ => [g, ...list_.filter(x => JSON.stringify(x.rows) !== JSON.stringify(rows))]);
  };
  const turnsTotal = games.reduce((s, g) => s + g.guesses, 0);
  const life = (f: (g: Saved) => number) => (turnsTotal ? Math.round(games.reduce((s, g) => s + f(g) * g.guesses, 0) / turnsTotal) : 0);
  const isSaved = games.some(g => JSON.stringify(g.rows) === rowsKey);

  const install = useInstallPrompt();

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 py-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[var(--ink)] pb-3">
        <h1 className="font-display text-2xl font-bold">Wordle Skill &amp; Luck Calculator</h1>
        <div className="flex flex-wrap gap-2">
          {install && <button className={primary} onClick={install}>Install app</button>}
          <button className={btn} onClick={() => setModal('dict')}>Dictionaries</button>
          <button className={btn} onClick={() => setModal('share')}>Paste Wordle share</button>
          {SAMPLES.map(s => <button key={s.label} className={btn} onClick={() => loadSample(s)}>{s.label}</button>)}
        </div>
      </header>
      {assertionFailures.length > 0 && <p role="alert" className="font-bold text-[var(--bad)]">Pattern self-test failed: {assertionFailures.join(', ')}. Scores are unreliable.</p>}
      {storageFailed && <p role="alert" className="text-sm text-[var(--bad)]">This browser would not save your data (storage blocked or full). It will be lost when you close the page.</p>}

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className={panel}>
            {auto ? (
              <div className="mb-4">
                <label htmlFor="answer" className="mb-1 block text-sm font-semibold">Answer</label>
                <input id="answer" value={answer} maxLength={5} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="The secret word"
                  className={`${field} text-center text-xl font-bold uppercase tracking-[0.4em]`}
                  onChange={e => setAnswer(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))}
                  onKeyDown={e => { if (e.key === 'Enter') document.getElementById('tile-0')?.focus(); }} />
                <p className="mb-1 mt-3 text-sm font-semibold">Your guesses</p>
              </div>
            ) : <p className="mb-3 text-sm font-semibold">Your guesses and their colors</p>}
            <Grid board={shownBoard} auto={auto} onChange={b => setBoard(b)} />
            <p className="mt-2 text-center text-xs text-[var(--muted)]">{auto ? 'Colors fill in from the answer.' : 'Type letters. Click a tile, or press 1, 2, 3, to color it.'}</p>
            <button className="mx-auto mt-1 block text-xs underline" onClick={() => { if (!manual) setBoard(shownBoard); setManual(!manual); }}>
              {auto ? "Don't know the answer? Set colors yourself" : 'Enter the answer instead'}
            </button>
            <div className="mt-3 flex justify-center gap-2">
              <button className={primary} disabled={!analysis || !rows.length || busy || isSaved || !!analysis.turns.find(t => t.error)} onClick={save}>{isSaved ? 'Saved' : 'Save game'}</button>
              <button className={btn} onClick={() => { setBoard(emptyBoard()); setAnswer(''); document.getElementById(auto ? 'answer' : 'tile-0')?.focus(); }}>Clear board</button>
            </div>
            <div className="mt-3 flex flex-col gap-1 text-sm">
              {typed.map((w, i) => dict.index.has(w) ? <div key={i} className="flex items-center gap-2"><span className="w-12 text-[var(--muted)]">Row {i + 1}</span><b>{w}</b><Badge tier={dict.tiers[dict.index.get(w)!]} /></div> : null)}
              {missing.map(w => <div key={w} role="alert" className="flex flex-wrap items-center gap-2"><span><b>{w}</b> is not in this word list.</span><button className={btn} onClick={() => setExtra(e => [...e, w])}>Add {w} for now</button></div>)}
              {incomplete.map(x => <p key={x.i} className="text-[var(--muted)]">Row {x.i + 1} needs 5 letters ({x.n} so far).</p>)}
              {gap && !missing.length && <p className="text-[var(--muted)]">Rows after an unfinished row are not scored.</p>}
            </div>
          </section>
          <section className={panel}>
            <h2 className="mb-1 text-lg font-bold">Answer priors</h2>
            <p className="mb-2 text-sm">{list.name}: <span className="tabular-nums">{dict.words.length.toLocaleString()}</span> words</p>
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Prior mode">
              <button className={!uniform ? primary : btn} aria-pressed={!uniform} onClick={() => setUniform(false)}>Weighted priors</button>
              <button className={uniform ? primary : btn} aria-pressed={uniform} onClick={() => setUniform(true)}>Uniform priors</button>
            </div>
            <label htmlFor="penalty" className="text-sm">Unlikely answer weight: <b className="tabular-nums">{livePenalty.toPrecision(2)}</b></label>
            <input id="penalty" type="range" min={-6} max={0} step={0.1} disabled={uniform} className="w-full accent-[#6aaa64]"
              value={Math.log10(livePenalty)} onChange={e => setLivePenalty(10 ** +e.target.value)} />
            <p className="text-xs text-[var(--muted)]">Lower means a harsher penalty.{list.mode === 'weighted' ? ' For weighted lists this only sets the floor for zero-weight words, relative to the largest weight.' : ''}</p>
          </section>
        </div>

        <main className="flex min-w-0 flex-col gap-4" aria-busy={busy}>
          <p role="status" className="text-sm text-[var(--muted)] tabular-nums">
            {busy ? 'Calculating…' : analysis ? `Scored in ${analysis.ms < 1 ? 'under 1' : analysis.ms.toFixed(0)} ms.` : auto && !answerOk ? 'Enter the 5-letter answer to score your guesses.' : 'Enter a 5-letter guess, or load a sample.'}
          </p>
          {error && <p role="alert" className="text-[var(--bad)]">Calculation failed: {error}</p>}
          {analysis && <div className={`flex flex-col gap-4 ${busy ? 'opacity-60' : ''}`}><Results a={analysis} /></div>}
          <section className={panel}>
            <h2 className="mb-2 text-lg font-bold">Saved games</h2>
            {!games.length ? <p className="text-sm text-[var(--muted)]">Save a game to start tracking lifetime skill and luck.</p> : (
              <>
                <p className="mb-2 text-sm tabular-nums">{games.length} saved · {games.filter(g => g.solved).length} solved · lifetime skill <b>{life(g => g.skill)}</b> · lifetime luck <b>{life(g => g.luck)}</b> (per guess)</p>
                <ul className="flex flex-col">
                  {games.map(g => (
                    <li key={g.id} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] py-2 text-sm tabular-nums">
                      <Tiles word={g.rows[g.rows.length - 1].word} colors={g.rows[g.rows.length - 1].colors} />
                      <span className="min-w-0 flex-1">{new Date(g.id).toLocaleDateString()} · {g.guesses} guesses · skill {g.skill} · luck {g.luck} · {g.dict}</span>
                      <button className={btn} onClick={() => load(g.rows, g.answer)}>Open</button>
                      <button className={btn} onClick={() => setGames(x => x.filter(y => y.id !== g.id))}>Delete</button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </main>
      </div>

      {modal === 'dict' && <DictionaryManager lists={[BUILTIN, ...custom]} activeId={list.id} onClose={() => setModal(null)}
        onUse={id => { setActive(id); setExtra([]); }}
        onAdd={l => { setCustom(c => [...c, l]); setActive(l.id); setExtra([]); }}
        onDelete={id => { setCustom(c => c.filter(l => l.id !== id)); if (id === activeId) setActive('builtin'); }} />}
      {modal === 'share' && <ShareImport onImport={r => load(r)} onClose={() => setModal(null)} />}
    </div>
  );
}
