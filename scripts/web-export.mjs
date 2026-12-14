#!/usr/bin/env node
// Copy the web app and the pre-solved libraries into dist/ for static hosts that
// only serve text: every flop file is stored base64 in its compressed transport
// form (libformat.js flopToTransport + deflate-raw, about 40% of the .bin size) and
// the library indexes point at the .txt files. The app reads every form.
// Flops are bundled into text packs (one "CODE base64" line each, in solve order so
// that packs already published stay unchanged when a library grows) and index entries
// read "flops/zpack-007.txt#CODE". The pack size per scenario is the largest of
// 14/28/56/112 flops that keeps a pack near 1.5 MB, judged on the first 28 flops in
// solve order (so it does not change as the library grows). --pack-size N forces N;
// --pack-size 1 writes one file per flop.
// --binary (for hosts that serve any file, such as GitHub Pages) writes each flop as
// its own compressed binary flops/CODE.zbin instead, with no base64 and no packs.
//
// Scenarios listed in library/remote.json are hosted elsewhere (a Hugging Face dataset)
// to keep the site under the GitHub Pages size limit: with --remote-out DIR (needs
// --binary) their files are written to DIR/<id>/ for upload, and their manifest entries
// get the absolute `url` of their index.json; without it they are left out of the site.
//
//   node scripts/web-export.mjs [--out dist] [--pack-size 14 | --binary] [--remote-out DIR]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { flopToTransport } from '../js/libformat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const OUT = path.resolve(outArg > 0 ? process.argv[outArg + 1] : path.join(ROOT, 'dist'));
const packArg = process.argv.indexOf('--pack-size');
const PACK_ARG = packArg > 0 ? Math.max(1, parseInt(process.argv[packArg + 1], 10)) : 0;
const PACK_TARGET = 1.5e6;
const BINARY = process.argv.includes('--binary');
const remoteArg = process.argv.indexOf('--remote-out');
const REMOTE_OUT = remoteArg > 0 ? path.resolve(process.argv[remoteArg + 1]) : null;
if (REMOTE_OUT && !BINARY) throw new Error('--remote-out cần --binary');

fs.rmSync(OUT, { recursive: true, force: true });
const copy = (rel) => {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), path.join(OUT, rel));
};
copy('index.html');
copy('multiway.html');
copy('css/style.css');
for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (f.endsWith('.js')) copy(`js/${f}`);

const libRoot = path.join(ROOT, 'library');
if (!fs.existsSync(path.join(libRoot, 'index.json'))) {
  // The libraries are served from Hugging Face (js/libpath.js): the site is the app only.
  console.log(`dist: chỉ có ứng dụng (không có library/) → ${OUT}`);
  process.exit(0);
}
const man = JSON.parse(fs.readFileSync(path.join(libRoot, 'index.json'), 'utf8'));
let remote = { base: '', scenarios: [] };
try { remote = JSON.parse(fs.readFileSync(path.join(libRoot, 'remote.json'), 'utf8')); } catch { /* none */ }
const isRemote = (id) => remote.scenarios.includes(id);
if (REMOTE_OUT) fs.rmSync(REMOTE_OUT, { recursive: true, force: true });
man.scenarios = man.scenarios.filter((sc) => !isRemote(sc.id) || REMOTE_OUT);
fs.mkdirSync(path.join(OUT, 'library'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'library', 'index.json'), JSON.stringify(man, null, 1));
let n = 0;
for (const sc of man.scenarios) {
  const idxRel = `library/${sc.path}`;
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, idxRel), 'utf8'));
  const dir = path.dirname(idxRel);
  if (isRemote(sc.id)) {
    // Same layout as the site, under REMOTE_OUT/<id>/, served from remote.base.
    const rdir = path.join(REMOTE_OUT, sc.id);
    fs.mkdirSync(path.join(rdir, 'flops'), { recursive: true });
    for (const f of idx.flops) {
      const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, dir, f.file)));
      const rel = `flops/${f.code}.zbin`;
      fs.writeFileSync(path.join(rdir, rel), zlib.deflateRawSync(flopToTransport(raw), { level: 9 }));
      f.file = rel;
      n++;
    }
    fs.writeFileSync(path.join(rdir, 'index.json'), JSON.stringify(idx));
    sc.url = `${remote.base}${sc.id}/index.json`;
    continue;
  }
  const packed = (f) => {
    const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, dir, f.file)));
    return zlib.deflateRawSync(flopToTransport(raw), { level: 9 });
  };
  const b64 = (f) => packed(f).toString('base64');
  fs.mkdirSync(path.join(OUT, dir, 'flops'), { recursive: true });
  if (BINARY) {
    for (const f of idx.flops) {
      const rel = `flops/${f.code}.zbin`;
      fs.writeFileSync(path.join(OUT, dir, rel), packed(f));
      f.file = rel;
      n++;
    }
    fs.writeFileSync(path.join(OUT, idxRel), JSON.stringify(idx));
    continue;
  }
  const byRank = idx.flops.slice().sort((a, b) => a.rank - b.rank);
  const encoded = new Map(byRank.map((f) => [f.code, b64(f)]));
  let PACK = PACK_ARG;
  if (!PACK) {
    const first = byRank.slice(0, 28);
    const avg = first.reduce((s, f) => s + encoded.get(f.code).length, 0) / Math.max(1, first.length);
    PACK = [112, 56, 28, 14].find((k) => k * avg <= PACK_TARGET) || 14;
  }
  if (PACK === 1) {
    for (const f of idx.flops) {
      const txt = f.file.replace(/\.bin$/, '.b64.txt');
      fs.writeFileSync(path.join(OUT, dir, txt), encoded.get(f.code));
      f.file = txt;
      n++;
    }
  } else {
    const sorted = byRank;
    for (let k = 0; k * PACK < sorted.length; k++) {
      const part = sorted.slice(k * PACK, (k + 1) * PACK);
      const rel = `flops/zpack-${String(k).padStart(3, '0')}.txt`;
      fs.writeFileSync(path.join(OUT, dir, rel), part.map((f) => `${f.code} ${encoded.get(f.code)}\n`).join(''));
      for (const f of part) { f.file = `${rel}#${f.code}`; n++; }
    }
  }
  fs.writeFileSync(path.join(OUT, idxRel), JSON.stringify(idx));
}
// Multiway (three-handed) libraries: index.json and flops/*.mw are already compressed; copy as is.
for (const sc of man.multiway || []) {
  const dir = path.dirname(`library/${sc.path}`);
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, `library/${sc.path}`), 'utf8'));
  fs.mkdirSync(path.join(OUT, dir, 'flops'), { recursive: true });
  for (const f of idx.flops) { copy(`${dir}/${f.file}`); n++; }
  fs.writeFileSync(path.join(OUT, `library/${sc.path}`), JSON.stringify(idx));
}
// Rewrite the manifest now that remote entries carry their url.
fs.writeFileSync(path.join(OUT, 'library', 'index.json'), JSON.stringify(man, null, 1));
console.log(`dist: ${n} flop → ${OUT}${REMOTE_OUT ? ` (+ ${remote.scenarios.length} tình huống ngoài → ${REMOTE_OUT})` : ''}`);
