#!/usr/bin/env node
// Copy the web app and the pre-solved libraries into dist/ for static hosts that
// only serve text: every flops/CODE.bin becomes flops/CODE.b64.txt (base64) and
// the library indexes point at the .txt files. The app reads both forms.
// By default flops are bundled into text packs of --pack-size flops (one "CODE base64"
// line each, grouped by board texture) so that the host needs few files; index entries
// then read "flops/pack-007.txt#CODE". --pack-size 1 writes one file per flop.
//
//   node scripts/web-export.mjs [--out dist] [--pack-size 14]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const OUT = path.resolve(outArg > 0 ? process.argv[outArg + 1] : path.join(ROOT, 'dist'));
const packArg = process.argv.indexOf('--pack-size');
const PACK = packArg > 0 ? Math.max(1, parseInt(process.argv[packArg + 1], 10)) : 14;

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
  const b64 = (f) => fs.readFileSync(path.join(ROOT, dir, f.file)).toString('base64');
  fs.mkdirSync(path.join(OUT, dir, 'flops'), { recursive: true });
  if (PACK === 1) {
    for (const f of idx.flops) {
      const txt = f.file.replace(/\.bin$/, '.b64.txt');
      fs.writeFileSync(path.join(OUT, dir, txt), b64(f));
      f.file = txt;
      n++;
    }
  } else {
    const sorted = idx.flops.slice().sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : a.rank - b.rank));
    for (let k = 0; k * PACK < sorted.length; k++) {
      const part = sorted.slice(k * PACK, (k + 1) * PACK);
      const rel = `flops/pack-${String(k).padStart(3, '0')}.txt`;
      fs.writeFileSync(path.join(OUT, dir, rel), part.map((f) => `${f.code} ${b64(f)}\n`).join(''));
      for (const f of part) { f.file = `${rel}#${f.code}`; n++; }
    }
  }
  fs.writeFileSync(path.join(OUT, idxRel), JSON.stringify(idx));
}
console.log(`dist: ${n} flop → ${OUT}`);
