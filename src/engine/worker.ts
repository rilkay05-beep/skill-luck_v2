import { buildDictionary, Dictionary, PriorSettings, WordList } from './dictionary';
import { analyzeGame, Row } from './analyze';

export interface Job { id: number; list: WordList; settings: PriorSettings; extra: string[]; rows: Row[]; answer?: string }
let key = '', dict: Dictionary;
export function run(job: Job) {
  const k = JSON.stringify([job.list.id, job.settings, job.extra]);
  if (k !== key) { dict = buildDictionary(job.list, job.settings, job.extra); key = k; }
  return analyzeGame(dict, job.rows, job.answer);
}
if (typeof document === 'undefined') {
  self.onmessage = (e: MessageEvent<Job>) => {
    try { (self as any).postMessage({ id: e.data.id, result: run(e.data) }); }
    catch (err) { (self as any).postMessage({ id: e.data.id, error: String(err) }); }
  };
}
