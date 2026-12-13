export const ALL_GREEN = 242;
const POW = [1, 3, 9, 27, 81];

/** Base-3 pattern (c0 + 3c1 + 9c2 + 27c3 + 81c4); 0 gray, 1 yellow, 2 green. Pure and deterministic. */
export function evaluateGuess(guess: string, target: string): number {
  const g = guess.toUpperCase(), t = target.toUpperCase();
  const left: Record<string, number> = {};
  const c = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5; i++) left[t[i]] = (left[t[i]] ?? 0) + 1;
  for (let i = 0; i < 5; i++) if (g[i] === t[i]) { c[i] = 2; left[t[i]]--; }
  for (let i = 0; i < 5; i++) if (c[i] !== 2 && (left[g[i]] ?? 0) > 0) { c[i] = 1; left[g[i]]--; }
  return c.reduce((s, v, i) => s + v * POW[i], 0);
}

const scratch = new Int8Array(26);
/** Same rules as evaluateGuess, on pre-encoded words (offsets into a Uint8Array), allocation-free. */
export function patternAt(codes: Uint8Array, g: number, t: number): number {
  let p = 0, green = 0;
  for (let i = 0; i < 5; i++) scratch[codes[t + i]] = 0;
  for (let i = 0; i < 5; i++) scratch[codes[g + i]] = 0;
  for (let i = 0; i < 5; i++) {
    if (codes[g + i] === codes[t + i]) { p += 2 * POW[i]; green |= 1 << i; }
    else scratch[codes[t + i]]++;
  }
  for (let i = 0; i < 5; i++) {
    if (green & (1 << i)) continue;
    const ch = codes[g + i];
    if (scratch[ch] > 0) { p += POW[i]; scratch[ch]--; }
  }
  return p;
}

export const colorsToPattern = (c: number[]) => c.reduce((s, v, i) => s + v * POW[i], 0);
export const patternToColors = (p: number) => POW.map(w => Math.floor(p / w) % 3);

export function runAssertions(): string[] {
  const cases: [string, string, number[]][] = [
    ['SPEED', 'EERIE', [0, 0, 1, 1, 0]],
    ['ABBEY', 'BABES', [1, 1, 2, 2, 0]],
    ['EERIE', 'SPEED', [1, 1, 0, 0, 0]],
    ['LLAMA', 'HELLO', [1, 1, 0, 0, 0]],
    ['SASSY', 'CLASS', [1, 1, 0, 2, 0]],
    ['CRANE', 'CRANE', [2, 2, 2, 2, 2]],
  ];
  const codes = (a: string, b: string) => Uint8Array.from(a + b, ch => ch.charCodeAt(0) - 65);
  return cases.flatMap(([g, t, want]) => {
    const w = colorsToPattern(want);
    return evaluateGuess(g, t) === w && patternAt(codes(g, t), 0, 5) === w ? [] : [`${g} vs ${t}`];
  });
}
