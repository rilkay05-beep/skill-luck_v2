import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const esbuild = require('/opt/npm-tools/node_modules/esbuild');
const base = { bundle: true, minify: true, write: false, jsx: 'automatic', nodePaths: ['/opt/npm-tools/node_modules'], define: { 'process.env.NODE_ENV': '"production"' }, charset: 'utf8' };
const worker = (await esbuild.build({ ...base, entryPoints: ['src/engine/worker.ts'], format: 'iife' })).outputFiles[0].text;
const inline = { name: 'inline-worker', setup(b) {
  b.onResolve({ filter: /createWorker$/ }, () => ({ path: 'cw', namespace: 'cw' }));
  b.onLoad({ filter: /.*/, namespace: 'cw' }, () => ({ contents: `export const createWorker=()=>new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'})))` }));
} };
const app = (await esbuild.build({ ...base, entryPoints: ['src/main.tsx'], format: 'iife', plugins: [inline] })).outputFiles[0].text;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/wordle-skill-luck.html', `<title>Wordle Skill and Luck</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Zilla+Slab:wght@700&display=swap">
<script src="https://cdn.tailwindcss.com/3.4.17"></script>
<style>${fs.readFileSync('src/theme.css', 'utf8')}</style>
<div id="root">Loading calculator…</div>
<script>${app.replace(/<\/script/gi, '<\\/script')}</script>`);
console.log(fs.statSync('dist/wordle-skill-luck.html').size);

// Compile Tailwind ahead of time so the page needs no runtime compiler.
const tw = '/opt/npm-tools/node_modules/tailwindcss';
const { compile } = require(tw + '/dist/lib.js');
const compiler = await compile('@import "tailwindcss";', { loadStylesheet: async () => ({ base: tw, content: fs.readFileSync(tw + '/index.css', 'utf8') }) });
const sources = fs.readdirSync('src').filter(f => f.endsWith('.tsx')).map(f => fs.readFileSync('src/' + f, 'utf8')).join('\n');
const css = compiler.build([...new Set(sources.split(/[\s"'`{}<>;]+/))]);
const out = 'dist/wordle-skill-luck.html';
fs.writeFileSync(out, fs.readFileSync(out, 'utf8').replace('<script src="https://cdn.tailwindcss.com/3.4.17"></script>\n<style>', () => `<style>${css}</style>\n<style>`));
console.log(fs.statSync(out).size, css.length);
