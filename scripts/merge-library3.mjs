#!/usr/bin/env node
// Rebuild library/<scenario>/index.json of a multiway library from the flops/CODE.json
// entries written by build-library3.mjs, and list it under "multiway" in library/index.json.
//   node scripts/merge-library3.mjs [--scenario mw-btn-sb-bb-100]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getScenario3, SCENARIOS3 } from '../js/scenarios3.js';
import { allFlops, orderedFlops, texture } from '../js/flops.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const si = process.argv.indexOf('--scenario');
const sc = getScenario3(si > 0 ? process.argv[si + 1] : SCENARIOS3[0].id);
const dir = path.join(ROOT, 'library', sc.id);
const flopDir = path.join(dir, 'flops');
const writeJSON = (file, obj) => { fs.writeFileSync(file + '.tmp', JSON.stringify(obj, null, 1)); fs.renameSync(file + '.tmp', file); };
const groupKey = (t) => `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;

const groups = {};
for (const f of allFlops()) { const g = groupKey(texture(f.cards)); groups[g] = (groups[g] || 0) + f.weight; }
const flops = [];
for (const name of fs.readdirSync(flopDir)) {
  if (!name.endsWith('.json')) continue;
  const e = JSON.parse(fs.readFileSync(path.join(flopDir, name), 'utf8'));
  if (fs.existsSync(path.join(dir, e.file))) flops.push(e);
}
flops.sort((x, y) => x.rank - y.rank);
const { sample, ...rest } = sc;
writeJSON(path.join(dir, 'index.json'), {
  format: 'mw3', scenario: { ...rest, sample }, totalFlops: orderedFlops().length, totalWeight: 22100, groups, flops,
});
const manFile = path.join(ROOT, 'library', 'index.json');
const man = JSON.parse(fs.readFileSync(manFile, 'utf8'));
man.multiway = (man.multiway || []).filter((s) => s.id !== sc.id);
man.multiway.push({ id: sc.id, name: sc.name, path: `${sc.id}/index.json`, count: flops.length });
writeJSON(manFile, man);
const w = flops.reduce((s, f) => s + f.weight, 0);
const kb = flops.reduce((s, f) => s + f.bytes, 0) / 1024;
console.log(`${sc.id}: ${flops.length} flop (${(w / 221).toFixed(1)}% số flop thực tế) · ${(kb / 1024).toFixed(1)} MB · trung bình ${(kb / Math.max(1, flops.length)).toFixed(1)} KB/flop`);
