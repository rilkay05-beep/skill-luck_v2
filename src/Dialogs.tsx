import React, { useState } from 'react';
import { DEFAULT_PENALTY, ListMode, WordList } from './engine/dictionary';
import { parseShare, parseWordText, Parsed } from './engine/ingest';
import { Row } from './engine/analyze';
import { Modal, btn, primary, field } from './ui';

function TextSource({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input type="file" accept=".txt,.csv,.tsv,.json,text/plain" className="text-sm"
        onChange={e => { const f = e.target.files?.[0]; if (f) f.text().then(onChange); }} />
      <textarea id={id} rows={5} className={`${field} font-mono`} value={value} onChange={e => onChange(e.target.value)} placeholder="Upload a file or paste text" />
    </div>
  );
}

export function DictionaryManager({ lists, activeId, onUse, onAdd, onDelete, onClose }: {
  lists: WordList[]; activeId: string; onUse: (id: string) => void; onAdd: (l: WordList) => void;
  onDelete: (id: string) => void; onClose: () => void;
}) {
  const [schema, setSchema] = useState<'auto' | 'twotier'>('auto');
  const [name, setName] = useState('');
  const [a, setA] = useState(''), [b, setB] = useState('');
  const [msg, setMsg] = useState('');

  const save = () => {
    try {
      const p: Parsed = parseWordText(a);
      const q = schema === 'twotier' ? parseWordText(b) : null;
      if (!p.words.length) return setMsg('No valid 5-letter words found. Use one word per line, "WORD,weight" rows, or JSON.');
      const extended = (q ? q.words : p.extended)?.filter(w => !p.words.includes(w));
      const mode: ListMode = extended ? 'twotier' : p.weights ? 'weighted' : 'heuristic';
      onAdd({ id: `u${Date.now()}`, name: name.trim() || `My list ${lists.length}`, mode, words: p.words,
        weights: mode === 'weighted' ? p.weights : undefined, extended });
      setA(''); setB(''); setName('');
      setMsg(`Added ${p.words.length} words${extended ? ` plus ${extended.length} extended` : ''} (${
        mode === 'twotier' ? 'two-tier' : mode === 'weighted' ? 'weighted' : 'plain list'}). Skipped ${p.rejected + (q?.rejected ?? 0)} invalid and ${p.duplicates} duplicate entries.`);
    } catch (e) { setMsg(`Could not read that input: ${(e as Error).message}`); }
  };

  return (
    <Modal title="Custom dictionaries" onClose={onClose}>
      <ul className="flex flex-col gap-1">
        {lists.map(l => (
          <li key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 break-words"><b>{l.name}</b> <span className="tabular-nums">{(l.words.length + (l.extended?.length ?? 0)).toLocaleString()} words</span></span>
            <button className={l.id === activeId ? primary : btn} onClick={() => onUse(l.id)}>{l.id === activeId ? 'In use' : 'Use'}</button>
            {l.id !== 'builtin' && <button className={btn} onClick={() => onDelete(l.id)}>Delete</button>}
          </li>
        ))}
      </ul>
      <hr className="border-[var(--line)]" />
      <input id="list-name" className={field} placeholder="List name" value={name} onChange={e => setName(e.target.value)} />
      <select id="schema" className={field} value={schema} onChange={e => setSchema(e.target.value as any)}>
        <option value="auto">One input: plain words, WORD,weight rows, or JSON</option>
        <option value="twotier">Two tiers: likely answers + extra valid guesses</option>
      </select>
      <TextSource id="core" label={schema === 'twotier' ? 'Likely answers' : 'Words'} value={a} onChange={setA} />
      {schema === 'twotier' && <TextSource id="ext" label={`Extra valid guesses (default weight ${DEFAULT_PENALTY.twotier})`} value={b} onChange={setB} />}
      <button className={primary} disabled={!a.trim()} onClick={save}>Add and use list</button>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </Modal>
  );
}

export function ShareImport({ onImport, onClose }: { onImport: (r: Row[]) => void; onClose: () => void }) {
  const [share, setShare] = useState(''), [guesses, setGuesses] = useState(''), [err, setErr] = useState('');
  return (
    <Modal title="Paste Wordle share" onClose={onClose}>
      <label htmlFor="share" className="text-sm font-semibold">Emoji grid</label>
      <textarea id="share" rows={7} className={field} value={share} onChange={e => setShare(e.target.value)} placeholder={'⬛🟨⬛⬛🟩\n🟩🟩🟩🟩🟩'} />
      <label htmlFor="guesses" className="text-sm font-semibold">Your guesses, in order</label>
      <textarea id="guesses" rows={3} className={`${field} uppercase`} value={guesses} onChange={e => setGuesses(e.target.value)} placeholder="One word per row" />
      {err && <p role="alert" className="text-sm font-semibold text-[var(--bad)]">{err}</p>}
      <button className={primary} onClick={() => { const r = parseShare(share, guesses); if (r.error) setErr(r.error); else onImport(r.rows); }}>Fill the board</button>
    </Modal>
  );
}
