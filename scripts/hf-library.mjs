#!/usr/bin/env node
// The pre-solved libraries live in the Hugging Face dataset named in js/libpath.js,
// laid out the way the app reads them:
//   index.json                     manifest: { format, scenarios:[{id,name,path,count}], multiway:[...] }
//   <id>/index.json                heads-up: index entries with file "flops/CODE.zbin"
//   <id>/flops/CODE.zbin           flop file in transport form (libformat.js), deflate-raw;
//                                  restores the solver's .bin byte for byte
//   <id>/index.json, flops/CODE.mw multiway (format "mw3"): files as written by build-library3.mjs
// This script works on a local copy (DIR) of part of that tree; scripts/hf_library.py
// moves it to and from Hugging Face.
//
//   node scripts/hf-library.mjs add DIR SCENARIO SRC
//       Add the flops in SRC (pairs CODE.bin + CODE.json from build-library-ts.mjs, or
//       CODE.mw + CODE.json from build-library3.mjs) to DIR/<id>/, replacing entries with
//       the same code, and update DIR/<id>/index.json and the manifest DIR/index.json
//       (both read first if present). Prints the changed paths, one per line, to stdout.
//   node scripts/hf-library.mjs export DIR [LIBRARY]
//       Write the whole tree for a local library folder (default library/, the layout
//       built by merge-library.mjs / merge-library3.mjs).
//   node scripts/hf-library.mjs verify DIR [LIBRARY]
//       Check a downloaded tree against a local library: every flop restores to the same
//       bytes and every index entry matches. Exits with 1 on any difference.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { flopToTransport, flopFromTransport } from '../js/libformat.js';
import { getScenario, scenarioCfg, SCENARIOS, sortScenarios } from '../js/scenarios.js';
import { getScenario3, SCENARIOS3 } from '../js/scenarios3.js';
import { allFlops, orderedFlops, texture } from '../js/flops.js';
import { cfgToJSON } from '../js/storage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const pack = (raw) => zlib.deflateRawSync(flopToTransport(new Uint8Array(raw)), { level: 9 });
const unpack = (z) => Buffer.from(flopFromTransport(new Uint8Array(zlib.inflateRawSync(z))));
const isMulti = (id) => SCENARIOS3.some((s) => s.id === id);
const groupKey = (t) => `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;

function groups() {
  const g = {};
  for (const f of allFlops()) { const k = groupKey(texture(f.cards)); g[k] = (g[k] || 0) + f.weight; }
  return g;
}

/** Index of a scenario with the given entries (same fields as merge-library*.mjs). */
function buildIndex(id, old, flops) {
  flops = flops.slice().sort((a, b) => a.rank - b.rank);
  if (isMulti(id)) {
    const { sample, ...rest } = getScenario3(id);
    return { format: 'mw3', scenario: { ...rest, sample }, totalFlops: orderedFlops().length, totalWeight: 22100, groups: old?.groups || groups(), flops };
  }
  const sc = getScenario(id);
  const idx = old ? { ...old } : { format: 1, scenario: null, totalFlops: orderedFlops().length, totalWeight: 22100, groups: groups(), flops: [] };
  idx.scenario = { ...sc, cfg: cfgToJSON(scenarioCfg(sc, [])) };
  idx.flops = flops;
  const solved = flops.filter((f) => f.solver && f.solver !== 'built-in');
  if (solved.length) {
    const kinds = new Set(solved.map((f) => f.solver));
    idx.settings = { solver: solved.length === flops.length && kinds.size === 1 ? [...kinds][0] : 'mixed', target: Math.max(...solved.map((f) => f.expl)) };
  }
  return idx;
}

function updateManifest(dir, id, idx) {
  const file = path.join(dir, 'index.json');
  const man = readJSON(file) || { format: 1, scenarios: [], multiway: [] };
  const key = isMulti(id) ? 'multiway' : 'scenarios';
  const name = isMulti(id) ? getScenario3(id).name : getScenario(id).name;
  man[key] = (man[key] || []).filter((s) => s.id !== id);
  man[key].push({ id, name, path: `${id}/index.json`, count: idx.flops.length });
  if (key === 'scenarios') man.scenarios = sortScenarios(man.scenarios);
  writeJSON(file, man);
}

function add(dir, id, src) {
  const multi = isMulti(id);
  const ext = multi ? 'mw' : 'bin';
  const idxFile = path.join(dir, id, 'index.json');
  const old = readJSON(idxFile);
  const byCode = new Map((old?.flops || []).map((e) => [e.code, e]));
  const changed = [];
  let n = 0;
  for (const name of fs.readdirSync(src).sort()) {
    if (!name.endsWith('.json')) continue;
    const code = name.slice(0, -5);
    const data = path.join(src, `${code}.${ext}`);
    if (!fs.existsSync(data)) continue;
    const e = JSON.parse(fs.readFileSync(path.join(src, name), 'utf8'));
    if (e.code !== code) throw new Error(`${name}: code ${e.code}`);
    const rel = multi ? `flops/${code}.mw` : `flops/${code}.zbin`;
    const out = path.join(dir, id, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, multi ? fs.readFileSync(data) : pack(fs.readFileSync(data)));
    byCode.set(code, { ...e, file: rel });
    changed.push(`${id}/${rel}`);
    n++;
  }
  const idx = buildIndex(id, old, [...byCode.values()]);
  writeJSON(idxFile, idx);
  updateManifest(dir, id, idx);
  changed.push(`${id}/index.json`, 'index.json');
  console.log(changed.join('\n'));
  console.error(`${id}: +${n} flop → ${idx.flops.length} flop`);
}

function localScenarios(lib) {
  const man = readJSON(path.join(lib, 'index.json'));
  if (!man) throw new Error(`Không thấy ${lib}/index.json`);
  return [...man.scenarios.map((s) => ({ ...s, multi: false })), ...(man.multiway || []).map((s) => ({ ...s, multi: true }))];
}

function exportAll(dir, lib) {
  const man = readJSON(path.join(lib, 'index.json'));
  let n = 0;
  for (const s of localScenarios(lib)) {
    const sdir = path.join(lib, path.dirname(s.path));
    const idx = readJSON(path.join(lib, s.path));
    for (const f of idx.flops) {
      const raw = fs.readFileSync(path.join(sdir, f.file));
      const rel = s.multi ? f.file : `flops/${f.code}.zbin`;
      const out = path.join(dir, s.id, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, s.multi ? raw : pack(raw));
      f.file = rel;
      n++;
    }
    writeJSON(path.join(dir, s.id, 'index.json'), idx);
  }
  writeJSON(path.join(dir, 'index.json'), { format: man.format || 1, scenarios: man.scenarios, multiway: man.multiway || [] });
  console.log(`${n} flop → ${dir}`);
}

function verify(dir, lib) {
  const bad = [];
  let n = 0, bytes = 0;
  const man = readJSON(path.join(dir, 'index.json'));
  if (!man) throw new Error(`Không thấy ${dir}/index.json`);
  const remote = new Map([...man.scenarios, ...(man.multiway || [])].map((s) => [s.id, s]));
  for (const s of localScenarios(lib)) {
    const r = remote.get(s.id);
    if (!r) { bad.push(`${s.id}: không có trong manifest`); continue; }
    if (r.count !== s.count || r.path !== s.path) bad.push(`${s.id}: manifest ${JSON.stringify(r)} ≠ ${JSON.stringify(s)}`);
    const li = readJSON(path.join(lib, s.path));
    const ri = readJSON(path.join(dir, s.id, 'index.json'));
    if (!ri) { bad.push(`${s.id}: thiếu index.json`); continue; }
    const strip = (o) => { const { flops, ...rest } = o; return JSON.stringify(rest); };
    if (strip(li) !== strip(ri)) bad.push(`${s.id}: phần đầu index.json khác`);
    if (li.flops.length !== ri.flops.length) bad.push(`${s.id}: ${li.flops.length} ≠ ${ri.flops.length} flop`);
    const rmap = new Map(ri.flops.map((e) => [e.code, e]));
    for (const e of li.flops) {
      const q = rmap.get(e.code);
      if (!q) { bad.push(`${s.id}/${e.code}: thiếu`); continue; }
      const { file: f1, ...a } = e; const { file: f2, ...b } = q;
      if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${s.id}/${e.code}: mục index khác`);
      const raw = fs.readFileSync(path.join(lib, path.dirname(s.path), f1));
      let got;
      try {
        const z = fs.readFileSync(path.join(dir, s.id, f2));
        got = s.multi ? z : unpack(z);
      } catch (err) { bad.push(`${s.id}/${e.code}: ${err.message}`); continue; }
      if (!raw.equals(got)) bad.push(`${s.id}/${e.code}: nội dung khác`);
      n++; bytes += raw.length;
    }
  }
  console.log(`đã so ${n} flop (${(bytes / 1e9).toFixed(2)} GB gốc) · ${bad.length} khác biệt`);
  if (bad.length) { console.log(bad.slice(0, 50).join('\n')); process.exit(1); }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'add') add(path.resolve(rest[0]), rest[1], path.resolve(rest[2]));
else if (cmd === 'export') exportAll(path.resolve(rest[0]), path.resolve(rest[1] || path.join(ROOT, 'library')));
else if (cmd === 'verify') verify(path.resolve(rest[0]), path.resolve(rest[1] || path.join(ROOT, 'library')));
else { console.error('dùng: add DIR SCENARIO SRC | export DIR [LIBRARY] | verify DIR [LIBRARY]'); process.exit(2); }
