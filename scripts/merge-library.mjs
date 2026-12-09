#!/usr/bin/env node
// Gather a pre-solved library after sharded builds: every flops/CODE.bin that has a
// sidecar flops/CODE.json (written by build-library.mjs) is added to index.json, and
// entries already in index.json get a sidecar if they lack one. Then the manifest
// library/index.json is refreshed.
//
//   node scripts/merge-library.mjs [--scenario 3bet-bb-btn-100] [--out DIR]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getScenario, scenarioCfg, SCENARIOS, sortScenarios } from '../js/scenarios.js';
import { orderedFlops, allFlops, texture } from '../js/flops.js';
import { cfgToJSON } from '../js/storage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = { scenario: SCENARIOS[0].id, out: null };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  if (k === 'scenario') args.scenario = argv[++i];
  else if (k === 'out') args.out = argv[++i];
}

const writeJSON = (file, obj) => {
  fs.writeFileSync(file + '.tmp', JSON.stringify(obj, null, 1));
  fs.renameSync(file + '.tmp', file);
};
const groupKey = (t) => `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;

const sc = getScenario(args.scenario);
const outDir = args.out ? path.resolve(args.out) : path.join(ROOT, 'library', sc.id);
const flopDir = path.join(outDir, 'flops');
const indexFile = path.join(outDir, 'index.json');
const order = orderedFlops();

let index = null;
try { index = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { /* new */ }
if (!index) {
  const groups = {};
  for (const f of allFlops()) {
    const g = groupKey(texture(f.cards));
    groups[g] = (groups[g] || 0) + f.weight;
  }
  index = { format: 1, scenario: null, totalFlops: order.length, totalWeight: 22100, groups, flops: [] };
}
index.scenario = { ...sc, cfg: cfgToJSON(scenarioCfg(sc, [])) };

const byCode = new Map();
let fromIndex = 0, fromSidecar = 0, wroteSidecar = 0, missingBin = 0;
// The sidecar is the authoritative record of a flop (a later run may have replaced
// the .bin, e.g. a TexasSolver re-solve); index entries only fill in missing ones.
for (const e of index.flops) {
  if (!fs.existsSync(path.join(outDir, e.file))) { missingBin++; continue; }
  const side = path.join(flopDir, `${e.code}.json`);
  if (fs.existsSync(side)) continue;
  byCode.set(e.code, e);
  fromIndex++;
  writeJSON(side, e); wroteSidecar++;
}
for (const name of fs.readdirSync(flopDir)) {
  if (!name.endsWith('.json')) continue;
  const code = name.slice(0, -5);
  if (byCode.has(code)) continue;
  if (!fs.existsSync(path.join(flopDir, `${code}.bin`))) { missingBin++; continue; }
  byCode.set(code, JSON.parse(fs.readFileSync(path.join(flopDir, name), 'utf8')));
  fromSidecar++;
}

index.flops = Array.from(byCode.values()).sort((a, b) => a.rank - b.rank);
writeJSON(indexFile, index);

const manFile = path.join(path.dirname(outDir), 'index.json');
let man = { format: 1, scenarios: [] };
try { man = JSON.parse(fs.readFileSync(manFile, 'utf8')); } catch { /* new */ }
man.scenarios = man.scenarios.filter((s) => s.id !== sc.id);
man.scenarios.push({ id: sc.id, name: sc.name, path: `${sc.id}/index.json`, count: index.flops.length });
man.scenarios = sortScenarios(man.scenarios);
writeJSON(manFile, man);

const weight = index.flops.reduce((s, f) => s + f.weight, 0);
const bySolver = {};
for (const f of index.flops) bySolver[f.solver || 'built-in'] = (bySolver[f.solver || 'built-in'] || 0) + 1;
console.log(`${index.flops.length}/${order.length} flop (${(weight / 221).toFixed(1)}% số flop thực tế) · `
  + `${fromIndex} từ index.json, ${fromSidecar} từ file kèm theo, viết thêm ${wroteSidecar} file kèm theo`
  + (missingBin ? `, bỏ qua ${missingBin} mục thiếu file .bin` : '')
  + ` · theo solver: ${JSON.stringify(bySolver)}`);
const ts = index.flops.filter((f) => f.solver === 'texassolver');
if (ts.length) {
  index.settings = { solver: ts.length === index.flops.length ? 'texassolver' : 'mixed', target: Math.max(...ts.map((f) => f.expl)) };
  writeJSON(indexFile, index);
}
