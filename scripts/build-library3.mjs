#!/usr/bin/env node
// Solve three-handed flops (js/solver3par.js, all CPU threads) into a multiway library:
// library/<scenario>/flops/CODE.mw (deflate-raw, js/mwformat.js) + CODE.json (index entry).
// Same flop order and sharding as build-library-ts.mjs; flops already solved are skipped.
// Run merge-library3.mjs afterwards to rebuild index.json.
//
//   node scripts/build-library3.mjs --scenario mw-btn-sb-bb-100 --count 400 --shard 2/9 --time-limit 300
//   node scripts/build-library3.mjs --flops Ks9d4c,8h7h5c
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ParallelSolver3 } from '../js/solver3par.js';
import { extractFlop3 } from '../js/mwbuild.js';
import { getScenario3, scenarioCfg3, SCENARIOS3 } from '../js/scenarios3.js';
import { orderedFlops, texture, canonicalFlop, flopCode } from '../js/flops.js';
import { parseBoard } from '../js/cards.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const a = {
  scenario: SCENARIOS3[0].id, count: 50, shard: null, threads: cpus().length, target: 0.5,
  minIters: 60, maxIters: 300, check: 15, timeLimit: 0, flops: null, out: null,
};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, ''), v = argv[++i];
  if (k === 'scenario') a.scenario = v;
  else if (k === 'count') a.count = v === 'all' ? Infinity : parseInt(v, 10);
  else if (k === 'shard') { const [x, y] = v.split('/').map(Number); a.shard = { k: x, n: y }; }
  else if (k === 'threads') a.threads = parseInt(v, 10);
  else if (k === 'target') a.target = parseFloat(v);
  else if (k === 'min-iters') a.minIters = parseInt(v, 10);
  else if (k === 'max-iters') a.maxIters = parseInt(v, 10);
  else if (k === 'check') a.check = parseInt(v, 10);
  else if (k === 'time-limit') a.timeLimit = parseFloat(v);
  else if (k === 'flops') a.flops = v.split(',');
  else if (k === 'out') a.out = v;
  else if (k === 'skip') a.skip = new Set(fs.readFileSync(v, 'utf8').split(/\s+/).filter(Boolean));
  else if (k === 'skip-now') a.skipNow = new Set(fs.readFileSync(v, 'utf8').split(/\s+/).filter(Boolean));
  else throw new Error(`Tuỳ chọn không hợp lệ: --${k}`);
}

const sc = getScenario3(a.scenario);
const outDir = a.out ? path.resolve(a.out) : path.join(ROOT, 'library', sc.id);
const flopDir = path.join(outDir, 'flops');
fs.mkdirSync(flopDir, { recursive: true });
const groupKey = (t) => `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;
const order = orderedFlops();
const rank = new Map(order.map((f, i) => [f.code, i]));
let wanted;
if (a.flops) {
  wanted = a.flops.map((code) => {
    const canon = flopCode(canonicalFlop(parseBoard(code.match(/../g).join(' '))));
    const f = order.find((x) => x.code === canon);
    if (!f) throw new Error(`Flop không hợp lệ hoặc không ở dạng chuẩn: ${code}`);
    return f;
  });
} else {
  wanted = order.slice(0, Math.min(order.length, a.count));
}
const done = (code) => a.skip?.has(code) || fs.existsSync(path.join(flopDir, `${code}.json`)) && fs.existsSync(path.join(flopDir, `${code}.mw`));
// Shard the flops still to solve, so a re-run with few flops left spreads them over every job.
// Every shard of a run splits the same list (--skip, read once when the run starts); flops
// finished since then (--skip-now) are dropped after the split, so shards never overlap.
const todo = wanted.filter((f) => !done(f.code)).filter((_, j) => !a.shard || j % a.shard.n === a.shard.k - 1)
  .filter((f) => !a.skipNow?.has(f.code));
console.log(`${sc.id}: cần giải ${todo.length}/${wanted.length}${a.shard ? ` · phần ${a.shard.k}/${a.shard.n}` : ''} · ${a.threads} luồng · mục tiêu ${a.target}% pot`);

const t0 = Date.now();
const deadline = a.timeLimit ? t0 + a.timeLimit * 60000 : Infinity;
let secsPerFlop = 0, nDone = 0;
for (const f of todo) {
  // Do not start a flop that would not finish before the deadline.
  if (Date.now() + secsPerFlop * 1000 * 1.2 > deadline) { console.log('Hết thời gian.'); break; }
  const t1 = Date.now();
  const ps = await ParallelSolver3.create(scenarioCfg3(sc, f.cards), a.threads);
  let ex = null;
  for (let it = 1; it <= a.maxIters; it++) {
    await ps.iterate();
    if (it === a.maxIters || (it >= a.minIters && it % a.check === 0)) {
      ex = await ps.exploitability();
      if (ex.pct <= a.target) break;
    }
  }
  const meta = { scenario: sc.id, code: f.code, iter: ps.iteration, expl: Math.round(ex.pct * 1000) / 1000, labels: sc.players.map((p) => p.label) };
  const { bytes, summary } = await extractFlop3(ps.s, (p) => ps._rootValue(p, 2), meta);
  await ps.close();
  const z = zlib.deflateRawSync(bytes, { level: 9 });
  const file = `flops/${f.code}.mw`;
  fs.writeFileSync(path.join(outDir, file), z);
  const secs = Math.round((Date.now() - t1) / 1000);
  const entry = {
    code: f.code, cards: f.cards, weight: f.weight, rank: rank.get(f.code), group: groupKey(texture(f.cards)),
    file, bytes: z.length, iter: meta.iter, expl: meta.expl, secs, ...summary,
  };
  fs.writeFileSync(path.join(flopDir, `${f.code}.json`), JSON.stringify(entry));
  nDone++;
  secsPerFlop = (Date.now() - t0) / 1000 / nDone;
  console.log(`${f.code}: ${meta.iter} vòng · ${meta.expl}% pot · ${secs}s · ${(z.length / 1024).toFixed(1)} KB (chưa nén ${(bytes.length / 1024).toFixed(1)} KB)`);
}
console.log(`Xong ${nDone} flop trong ${((Date.now() - t0) / 60000).toFixed(1)} phút.`);
