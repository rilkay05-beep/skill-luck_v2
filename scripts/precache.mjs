// Post-build: list every built file in sw.js so the whole app (incl. the worker) is available offline after the first visit.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const dist = new URL('../dist/', import.meta.url).pathname;
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(dist).map(p => './' + relative(dist, p)).filter(f => f !== './sw.js').sort();
const hash = files.map(f => f + statSync(join(dist, f)).size).join('|');
let h = 0; for (const c of hash) h = (h * 31 + c.charCodeAt(0)) | 0;
let sw = readFileSync(join(dist, 'sw.js'), 'utf8');
sw = sw.replace(/const CACHE = '[^']*';/, `const CACHE = 'wsl-${(h >>> 0).toString(36)}';`)
       .replace("c.addAll(['./'])", `c.addAll(${JSON.stringify(['./', ...files])})`);
writeFileSync(join(dist, 'sw.js'), sw);
console.log(`precache: ${files.length} files`);
