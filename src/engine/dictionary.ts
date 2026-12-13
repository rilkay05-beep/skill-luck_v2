import { COMMON, SOLUTIONS } from '../data/words';
import { ANSWERS, DEFAULT_LIST } from '../data/list';

export type ListMode = 'heuristic' | 'weighted' | 'twotier';
export interface WordList {
  id: string; name: string; mode: ListMode;
  words: string[];
  weights?: number[];   // weighted mode, aligned with words
  extended?: string[];  // two-tier mode: guess-only words
}
export interface PriorSettings { uniform: boolean; penalty: number }
export const LIKELY = 0, UNCOMMON = 1, VERY_UNLIKELY = 2;
export const TIER_NAMES = ['Likely', 'Uncommon', 'Very Unlikely'];
export const DEFAULT_PENALTY: Record<ListMode, number> = { heuristic: 1e-4, weighted: 1e-6, twotier: 1e-3 };
export const BUILTIN: WordList = { id: 'builtin', name: 'Default list with past answers', mode: 'heuristic', words: DEFAULT_LIST };

export interface Dictionary {
  words: string[]; codes: Uint8Array; weights: Float64Array; tiers: Uint8Array;
  index: Map<string, number>; hash: string;
}

let stemSet: Set<string> | null = null;
/** Prior class for a word with no user-supplied weight. */
export function heuristicPrior(w: string, eps: number): { tier: number; weight: number } {
  if (ANSWERS.has(w)) return { tier: LIKELY, weight: 1 };           // on the supplied answer list
  if (COMMON.has(w)) return { tier: UNCOMMON, weight: Math.max(0.2, eps) };
  const rare = { tier: VERY_UNLIKELY, weight: eps };
  stemSet ??= new Set(SOLUTIONS);
  if (!stemSet.has(w)) return rare;                                 // inflection or unknown word
  if ((w.endsWith('S') && !w.endsWith('SS')) || w.endsWith('ED')) return rare;
  const odd = /[JQXZ]/.test(w);
  const vowels = (w.match(/[AEIOUY]/g) ?? []).length;
  if (odd || vowels === 0 || vowels >= 4) return rare;
  return { tier: UNCOMMON, weight: Math.max(0.02, eps) };
}
export const heuristicTier = (w: string) => heuristicPrior(w, 1e-4).tier;

export function buildDictionary(list: WordList, s: PriorSettings, extra: string[] = []): Dictionary {
  const words: string[] = [], w: number[] = [], t: number[] = [];
  const index = new Map<string, number>();
  const add = (word: string, weight: number, tier: number) => {
    if (index.has(word)) return;
    index.set(word, words.length); words.push(word); w.push(weight); t.push(tier);
  };
  const eps = s.penalty;
  if (list.mode === 'weighted') {
    const pos = (list.weights ?? []).filter(x => x > 0).sort((a, b) => a - b);
    const max = pos[pos.length - 1] ?? 1, median = pos[pos.length >> 1] ?? 1;
    list.words.forEach((word, i) => {
      const raw = list.weights?.[i] ?? 0;
      const v = raw > 0 ? raw : max * eps;
      add(word, v, v >= 0.5 * median ? LIKELY : v >= 0.05 * median ? UNCOMMON : VERY_UNLIKELY);
    });
    extra.forEach(word => add(word, max * eps, VERY_UNLIKELY));
  } else if (list.mode === 'twotier') {
    list.words.forEach(word => add(word, 1, LIKELY));
    (list.extended ?? []).forEach(word => add(word, eps, VERY_UNLIKELY));
    extra.forEach(word => add(word, eps, VERY_UNLIKELY));
  } else {
    list.words.forEach(word => { const p = heuristicPrior(word, eps); add(word, p.weight, p.tier); });
    extra.forEach(word => add(word, eps, VERY_UNLIKELY));
  }
  const codes = new Uint8Array(words.length * 5);
  words.forEach((word, i) => { for (let k = 0; k < 5; k++) codes[i * 5 + k] = word.charCodeAt(k) - 65; });
  const weights = Float64Array.from(s.uniform ? w.map(() => 1) : w);
  let h = 2166136261;
  for (let i = 0; i < words.length; i++) {
    for (let k = 0; k < 5; k++) h = Math.imul(h ^ codes[i * 5 + k], 16777619);
    for (const ch of String(weights[i])) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  }
  for (const k of t) h = Math.imul(h ^ k, 16777619);
  return { words, codes, weights, tiers: Uint8Array.from(t), index, hash: `${words.length}-${h >>> 0}` };
}
