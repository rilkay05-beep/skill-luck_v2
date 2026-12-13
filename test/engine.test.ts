import assert from 'node:assert/strict';
import { evaluateGuess, patternAt, runAssertions, colorsToPattern } from '../src/engine/pattern';
import { BUILTIN, buildDictionary } from '../src/engine/dictionary';
import { analyzeGame, searchTop, Row, patternToColors } from '../src/engine/analyze';
import { parseWordText, parseShare } from '../src/engine/ingest';

assert.deepEqual(runAssertions(), []);
const d = buildDictionary(BUILTIN, { uniform: false, penalty: 1e-4 });

// fast encoder agrees with the string version, including repeated letters
let x = 7; const rnd = () => (x = (Math.imul(x, 48271) >>> 0) % 2147483647);
for (let n = 0; n < 200000; n++) {
  const a = rnd() % d.words.length, b = rnd() % d.words.length;
  assert.equal(patternAt(d.codes, a * 5, b * 5), evaluateGuess(d.words[a], d.words[b]));
}

// pruned search equals brute force
function brute(S: Int32Array) {
  const tot = S.reduce((s, i) => s + d.weights[i], 0);
  return d.words.map((w, g) => {
    const m = new Float64Array(243);
    for (const t of S) m[patternAt(d.codes, g * 5, t * 5)] += d.weights[t] / tot;
    let H = 0; for (const p of m) if (p > 0) H -= p * Math.log2(p);
    return H + (S.includes(g) ? d.weights[g] / tot : 0);
  }).sort((a, b) => b - a).slice(0, 3);
}
const all = Int32Array.from(d.words.keys());
for (const S of [all, all.filter(i => d.words[i][0] === 'S'), all.filter(i => d.words[i].endsWith('ATCH')), all.filter((_, i) => i % 97 === 0)]) {
  const want = brute(S), got = searchTop(d, S);
  got.forEach((s, i) => assert.ok(Math.abs(s.V - want[i]) < 1e-9, `size ${S.length}: ${s.V} vs ${want[i]}`));
}

const game = (answer: string, guesses: string[]): Row[] => guesses.map(word => ({ word, colors: patternToColors(evaluateGuess(word, answer)) }));
for (const [ans, gs] of [['CHOIR', ['SLATE', 'CRONY', 'CHOIR']], ['KUDZU', ['CRANE', 'MOIST', 'BUDDY', 'KUDZU']]] as const) {
  const rows = game(ans, [...gs]);
  const a = analyzeGame(d, rows);
  console.log(ans, d.tiers[d.index.get(ans)!], `${a.ms.toFixed(0)}ms cold`, 'bot', a.bot?.join(' '));
  for (const t of a.turns) console.log(' ', t.word, t.skill, t.luck, t.H.toFixed(2), t.bits.toFixed(2), t.beforeCount, '->', t.afterCount, t.massPct.toFixed(2), t.top.map(s => s.word).join(','), t.violations.join('|'), t.lostBits.toFixed(2));
  console.log(` ${analyzeGame(d, rows).ms.toFixed(0)}ms warm`);
}
// contradiction halts without NaN
const bad = analyzeGame(d, [{ word: 'CRANE', colors: [2, 2, 2, 2, 2] }, { word: 'SLOTH', colors: [2, 2, 2, 2, 2] }]);
assert.ok(bad.turns[0].luck >= 0);
const c = analyzeGame(d, [{ word: 'CRANE', colors: [2, 2, 2, 2, 0] }, { word: 'CRANE', colors: [0, 0, 0, 0, 0] }]);
assert.ok(c.turns[c.turns.length - 1].error);
// single candidate edge case
const one = analyzeGame(d, [...game('CHOIR', ['SLATE', 'CRONY', 'CHOIR', 'CHOIR'])].slice(0, 3));
assert.ok(one.turns.every(t => Number.isFinite(t.skill) && Number.isFinite(t.luck)));

// skill: a guess that gains nothing scores 0, even when rare words are still "possible"; the best guess scores 99
{
  const fj = analyzeGame(d, game('FJORD', ['SLATE', 'CRONY', 'RHOMB', 'FJORD']));
  assert.equal(fj.turns[1].afterLikely, 1);
  assert.ok(fj.turns[1].afterCount > 1);          // one answer-list word left, plus rarer ones
  assert.equal(fj.turns[2].skill, 0);              // RHOMB cannot be the answer
  assert.equal(fj.turns[3].skill, 99);
  const first = analyzeGame(d, game('CHOIR', [d.words[0], 'CHOIR']));
  const top = searchTop(d, Int32Array.from(d.words.keys()).filter(i => d.weights[i] === 1))[0].word;
  assert.equal(analyzeGame(d, game('CHOIR', [top])).turns[0].skill, 99);
  assert.ok(first.turns[0].skill < 99);
}
assert.deepEqual(parseWordText(' crane\nCRANE\nab\nslate ').words, ['CRANE', 'SLATE']);
assert.deepEqual(parseWordText('word,frequency\ncrane,10\nslate\t2.5').weights, [10, 2.5]);
assert.deepEqual(parseWordText('{"solutions":["crane"],"guesses":["xylyl"]}').extended, ['XYLYL']);
assert.deepEqual(parseShare('Wordle 1 2/6\n\n⬛⬜🟨🟩⬛\n🟩🟩🟩🟩🟩', 'crane slate').rows[0].colors, [0, 0, 1, 2, 0]);
assert.ok(parseShare('🟩🟩🟩🟩🟩', '').error);
assert.equal(colorsToPattern([2, 2, 2, 2, 2]), 242);
console.log('ALL TESTS PASSED', d.words.length, 'words');

import { ANSWERS } from '../src/data/list';
assert.ok([...ANSWERS].every(w => d.index.has(w) && d.weights[d.index.get(w)!] === 1));
assert.ok(d.weights[d.index.get('KUDZU')!] < 1);
console.log('answers weighted', ANSWERS.size);

// bot and suggestions stick to Likely words, and still finish rare answers
for (const ans of ['CHOIR', 'CRANE', 'FIZZY', 'KUDZU', 'AAHED', 'TARSE', 'ZYMIC']) {
  if (!d.index.has(ans)) continue;
  const a = analyzeGame(d, game(ans, ['SLATE']), ans);
  assert.equal(a.bot![a.bot!.length - 1], ans, `bot failed on ${ans}: ${a.bot}`);
  if (ANSWERS.has(ans)) assert.ok(a.bot!.every(w => ANSWERS.has(w)), `${ans}: ${a.bot}`);
  assert.ok(a.turns[0].top.every(t => ANSWERS.has(t.word)));
  console.log('bot', ans, a.bot!.join(' '));
}
