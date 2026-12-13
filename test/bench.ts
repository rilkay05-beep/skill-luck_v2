import { buildDictionary } from '../src/engine/dictionary';
import { analyzeGame, patternToColors } from '../src/engine/analyze';
import { evaluateGuess } from '../src/engine/pattern';
let x = 1; const r = () => (x = (x * 48271) % 2147483647);
const F = 'EEEEAAARRIIOOTTNNSSLLCUDPMHGBFYWKVXZJQ';
const set = new Set<string>(); while (set.size < 12000) set.add(Array.from({ length: 5 }, () => F[r() % F.length]).join(''));
const words = [...set];
for (const uniform of [true, false]) {
  const d = buildDictionary({ id: 'b', name: 'b', mode: 'weighted', words, weights: words.map((_, i) => 1 / (i + 1)) }, { uniform, penalty: 1e-4 });
  const rows: any[] = [];
  for (const g of [words[1], words[2], words[3]]) {
    rows.push({ word: g, colors: patternToColors(evaluateGuess(g, words[77])) });
    const a = analyzeGame(d, rows);
    console.log(uniform ? 'uniform' : 'weighted', 'turns', rows.length, a.ms.toFixed(0), 'ms (earlier turns cached)', a.turns.at(-1)!.beforeCount);
  }
}
