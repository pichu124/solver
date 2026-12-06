#!/usr/bin/env node
// Copy the web app and the pre-solved libraries into dist/ for static hosts that
// only serve text: every flops/CODE.bin becomes flops/CODE.b64.txt (base64) and
// the library indexes point at the .txt files. The app reads both forms.
//
//   node scripts/web-export.mjs [--out dist]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const OUT = path.resolve(outArg > 0 ? process.argv[outArg + 1] : path.join(ROOT, 'dist'));

fs.rmSync(OUT, { recursive: true, force: true });
const copy = (rel) => {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), path.join(OUT, rel));
};
copy('index.html');
copy('css/style.css');
for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (f.endsWith('.js')) copy(`js/${f}`);

const libRoot = path.join(ROOT, 'library');
const man = JSON.parse(fs.readFileSync(path.join(libRoot, 'index.json'), 'utf8'));
copy('library/index.json');
let n = 0;
for (const sc of man.scenarios) {
  const idxRel = `library/${sc.path}`;
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, idxRel), 'utf8'));
  const dir = path.dirname(idxRel);
  for (const f of idx.flops) {
    const txt = f.file.replace(/\.bin$/, '.b64.txt');
    fs.mkdirSync(path.dirname(path.join(OUT, dir, txt)), { recursive: true });
    fs.writeFileSync(path.join(OUT, dir, txt), fs.readFileSync(path.join(ROOT, dir, f.file)).toString('base64'));
    f.file = txt;
    n++;
  }
  fs.writeFileSync(path.join(OUT, idxRel), JSON.stringify(idx));
}
console.log(`dist: ${n} flop → ${OUT}`);
