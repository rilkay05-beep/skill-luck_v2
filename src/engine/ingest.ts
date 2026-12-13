export interface Parsed { words: string[]; weights?: number[]; extended?: string[]; rejected: number; duplicates: number }

const norm = (s: unknown) => String(s ?? '').trim().replace(/^["']|["']$/g, '').trim().toUpperCase();
const valid = (s: string) => /^[A-Z]{5}$/.test(s);

function collect(pairs: [unknown, number | null][]): Parsed {
  const map = new Map<string, number | null>();
  let rejected = 0, duplicates = 0;
  for (const [raw, wt] of pairs) {
    const w = norm(raw);
    if (!valid(w) || (wt !== null && (!Number.isFinite(wt) || wt < 0))) { rejected++; continue; }
    if (map.has(w)) duplicates++;
    else map.set(w, wt);
  }
  const words = [...map.keys()];
  const weighted = [...map.values()].some(v => v !== null);
  return { words, weights: weighted ? words.map(w => map.get(w) ?? 0) : undefined, rejected, duplicates };
}

function fromJson(data: any): Parsed {
  if (Array.isArray(data)) {
    return collect(data.map((x: any): [unknown, number | null] => {
      if (typeof x === 'string') return [x, null];
      if (Array.isArray(x)) return [x[0], x.length > 1 ? Number(x[1]) : null];
      const wt = x?.weight ?? x?.frequency;
      return [x?.word, wt === undefined ? null : Number(wt)];
    }));
  }
  const core = data?.solutions ?? data?.likely ?? data?.answers;
  if (core) {
    const a = fromJson(core), b = fromJson(data.guesses ?? data.valid ?? data.unlikely ?? []);
    return { ...a, extended: b.words, rejected: a.rejected + b.rejected };
  }
  return collect(Object.entries(data ?? {}).map(([k, v]): [unknown, number | null] => [k, Number(v)]));
}

/** Accepts JSON, "WORD,weight" CSV/TSV, or plain words (one per line or separated by spaces/commas). */
export function parseWordText(text: string): Parsed {
  const t = text.replace(/^﻿/, '').trim();
  if (/^[[{]/.test(t)) return fromJson(JSON.parse(t));
  const lines = t.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const row = /^["']?([A-Za-z]+)["']?\s*[,;\t ]\s*["']?([0-9]*\.?[0-9]+(?:[eE][+-]?\d+)?)["']?$/;
  const weighted = lines.filter(l => row.test(l)).length > lines.length / 2;
  if (weighted) {
    if (/^["']?word/i.test(lines[0])) lines.shift();
    return collect(lines.map((l): [unknown, number | null] => {
      const m = l.match(row);
      return m ? [m[1], Number(m[2])] : [l, null];
    }));
  }
  const tokens = lines.flatMap(l => l.split(/[\s,;]+/)).filter(Boolean);
  if (/^["']?words?["']?$/i.test(tokens[0] ?? '')) tokens.shift();
  return collect(tokens.map((w): [unknown, number | null] => [w, null]));
}

export interface ShareResult { rows: { word: string; colors: number[] }[]; error?: string }

/** Combines an emoji share grid with the guessed words (from the guess box, or typed on the same lines). */
export function parseShare(share: string, guesses: string): ShareResult {
  const color: Record<string, number> = { '⬛': 0, '⬜': 0, '🟨': 1, '🟦': 1, '🟩': 2, '🟧': 2 };
  const patterns: number[][] = [], inline: string[] = [];
  for (const line of share.replace(/️/g, '').split(/\r?\n/)) {
    const sq = [...line].filter(ch => ch in color);
    if (!sq.length) continue;
    if (sq.length !== 5) return { rows: [], error: `A row has ${sq.length} squares instead of 5: "${line.trim()}"` };
    patterns.push(sq.map(ch => color[ch]));
    const m = line.match(/\b[A-Za-z]{5}\b/);
    if (m) inline.push(m[0]);
  }
  const typed = guesses.split(/[\s,]+/).filter(Boolean);
  const words = (typed.length ? typed : inline).map(w => w.toUpperCase());
  if (!patterns.length) return { rows: [], error: 'No emoji rows found.' };
  if (patterns.length > 6) return { rows: [], error: 'Found more than 6 emoji rows. Paste one game at a time.' };
  if (words.length !== patterns.length) return { rows: [], error: `${patterns.length} emoji rows but ${words.length} guesses. Enter one guess per row.` };
  const bad = words.find(w => !valid(w));
  if (bad) return { rows: [], error: `"${bad}" is not a 5-letter word.` };
  return { rows: words.map((word, i) => ({ word, colors: patterns[i] })) };
}
