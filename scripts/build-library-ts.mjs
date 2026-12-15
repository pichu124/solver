#!/usr/bin/env node
// Build (or upgrade) a pre-solved flop library with TexasSolver, or with GTOpen
// (--solver gtopen, tools/gtopen; about twice as fast, same game and same output),
// instead of the built-in solver. Same selection, sharding and output layout as build-library.mjs;
// flops already solved by TexasSolver or GTOpen (sidecar "solver") are skipped,
// flops from the built-in solver are re-solved and replaced.
//
//   bash tools/texassolver/setup.sh        # once: fetch + patch + build TexasSolver
//   node scripts/build-library-ts.mjs --count all --procs 4 --accuracy 0.5
//   node scripts/build-library-ts.mjs --from 0 --shard 2/6 --time-limit 45 --no-index
//   node scripts/merge-library.mjs

import { spawn } from 'node:child_process';
import { cpus, tmpdir } from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Solver } from '../js/solver.js';
import { getScenario, scenarioCfg, SCENARIOS } from '../js/scenarios.js';
import { orderedFlops, allFlops, texture } from '../js/flops.js';
import { CLASS_COMBOS, className } from '../js/cards.js';
import { parseRange } from '../js/range.js';
import { convertTsFlop, tsConfig, tsRange, tsProgress, gtConfig } from '../js/tsimport.js';
import { cfgToJSON } from '../js/storage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TS_DIR = path.join(ROOT, 'tools', 'texassolver', 'src');

function parseArgs(argv) {
  const a = {
    scenario: SCENARIOS[0].id, count: null, from: 0, shard: null, procs: Math.max(1, cpus().length),
    threads: 1, accuracy: 0.5, maxIter: 500, timeLimit: null, noIndex: false, out: null, flops: null,
    bin: path.join(TS_DIR, 'build', 'console_solver'),
    solver: 'texassolver', gtoBin: path.join(ROOT, 'tools', 'gtopen', 'target', 'release', 'gto-dump'),
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    const v = argv[i + 1];
    if (k === 'scenario') { a.scenario = v; i++; }
    else if (k === 'count') { a.count = v === 'all' ? Infinity : parseInt(v, 10); i++; }
    else if (k === 'from') { a.from = parseInt(v, 10); i++; }
    else if (k === 'shard') {
      const [kk, nn] = v.split('/').map((x) => parseInt(x, 10));
      if (!(nn >= 1 && kk >= 1 && kk <= nn)) throw new Error(`--shard phải có dạng k/N (nhận: ${v})`);
      a.shard = { k: kk, n: nn }; i++;
    }
    else if (k === 'procs') { a.procs = parseInt(v, 10); i++; }
    else if (k === 'threads') { a.threads = parseInt(v, 10); i++; }
    else if (k === 'accuracy') { a.accuracy = parseFloat(v); i++; }
    else if (k === 'max-iter') { a.maxIter = parseInt(v, 10); i++; }
    else if (k === 'time-limit') { a.timeLimit = parseFloat(v); i++; }
    else if (k === 'no-index') { a.noIndex = true; }
    else if (k === 'out') { a.out = v; i++; }
    else if (k === 'flops') { a.flops = v.split(','); i++; }
    else if (k === 'bin') { a.bin = path.resolve(v); i++; }
    else if (k === 'solver') { a.solver = v; i++; }
    else if (k === 'gto-bin') { a.gtoBin = path.resolve(v); i++; }
    else if (k === 'skip') { a.skip = new Set(fs.readFileSync(v, 'utf8').split(/\s+/).filter(Boolean)); i++; }
    else if (k === 'skip-now') { a.skipNow = new Set(fs.readFileSync(v, 'utf8').split(/\s+/).filter(Boolean)); i++; }
    else if (k === 'help' || k === 'h') {
      console.log('Tuỳ chọn: --scenario ID --count N|all --from I --shard k/N --procs P --threads T\n'
        + '          --accuracy PCT --max-iter N --time-limit PHÚT --no-index [--flops AsKs9h,...] [--out DIR] [--bin PATH]\n'
        + '          [--solver texassolver|gtopen] [--gto-bin PATH] [--skip FILE (mã flop đã có, mỗi dòng một mã)]\n'
        + '          [--skip-now FILE (mã flop xong sau khi chia phần, bỏ qua sau khi chia)]');
      process.exit(0);
    }
  }
  return a;
}

const groupKey = (t) => `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;
function writeJSON(file, obj) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(obj, null, 1));
  fs.renameSync(file + '.tmp', file);
}
function updateManifest(libRoot, sc, count) {
  const file = path.join(libRoot, 'index.json');
  let man = { format: 1, scenarios: [] };
  try { man = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  man.scenarios = man.scenarios.filter((s) => s.id !== sc.id);
  man.scenarios.push({ id: sc.id, name: sc.name, path: `${sc.id}/index.json`, count });
  writeJSON(file, man);
}

function runTs(bin, cfgFile) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ['-i', cfgFile], { cwd: path.resolve(path.dirname(bin), '..') });
    let log = '';
    child.stdout.on('data', (d) => { log += d; if (log.length > 200000) log = log.slice(-100000); });
    child.stderr.on('data', (d) => { log += d; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(log) : reject(new Error(`TexasSolver thoát với mã ${code}: ${log.slice(-500)}`))));
  });
}

function runGto(bin, cfgFile, outFile, { threads, maxIter, accuracy }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [cfgFile, outFile, String(maxIter), String(accuracy)], {
      env: { ...process.env, SOLVER_THREADS: String(threads), SOLVER_STORAGE: 'f32' },
    });
    let log = '';
    child.stdout.on('data', (d) => { log += d; });
    child.stderr.on('data', (d) => { log += d; if (log.length > 200000) log = log.slice(-100000); });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(log) : reject(new Error(`GTOpen thoát với mã ${code}: ${log.slice(-500)}`))));
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const GTO = args.solver === 'gtopen';
  if (!GTO && args.solver !== 'texassolver') throw new Error(`--solver phải là texassolver hoặc gtopen (nhận: ${args.solver})`);
  if (GTO && !fs.existsSync(args.gtoBin)) throw new Error(`Không thấy ${args.gtoBin} — chạy: (cd tools/gtopen && cargo build --release)`);
  if (!GTO && !fs.existsSync(args.bin)) throw new Error(`Không thấy ${args.bin} — chạy: bash tools/texassolver/setup.sh`);
  const sc = getScenario(args.scenario);
  const outDir = args.out ? path.resolve(args.out) : path.join(ROOT, 'library', sc.id);
  const flopDir = path.join(outDir, 'flops');
  fs.mkdirSync(flopDir, { recursive: true });
  const indexFile = path.join(outDir, 'index.json');
  const work = fs.mkdtempSync(path.join(tmpdir(), 'ts-lib-'));

  const order = orderedFlops();
  const rank = new Map(order.map((f, i) => [f.code, i]));
  const classRanges = [tsRange(parseRange(sc.oop.range), CLASS_COMBOS, className), tsRange(parseRange(sc.ip.range), CLASS_COMBOS, className)];

  let index = null;
  try { index = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { /* new */ }
  if (!index) {
    const groups = {};
    for (const f of allFlops()) { const g = groupKey(texture(f.cards)); groups[g] = (groups[g] || 0) + f.weight; }
    index = { format: 1, scenario: null, totalFlops: order.length, totalWeight: 22100, groups, flops: [] };
  }
  index.scenario = { ...sc, cfg: cfgToJSON(scenarioCfg(sc, [])) };
  index.settings = { solver: args.solver, target: args.accuracy, maxIter: args.maxIter };

  const doneTs = (code) => {
    if (args.skip?.has(code)) return true;
    try {
      const e = JSON.parse(fs.readFileSync(path.join(flopDir, `${code}.json`), 'utf8'));
      return (e.solver === 'texassolver' || e.solver === 'gtopen') && fs.existsSync(path.join(flopDir, `${code}.bin`));
    } catch { return false; }
  };

  let wanted;
  if (args.flops) {
    wanted = args.flops.map((code) => {
      const f = order.find((x) => x.code === code);
      if (!f) throw new Error(`Flop không hợp lệ hoặc không ở dạng chuẩn: ${code}`);
      return f;
    });
  } else {
    const end = Math.min(order.length, args.count ?? (args.shard ? Infinity : 50));
    wanted = [];
    for (let i = args.from; i < end; i++) wanted.push(order[i]);
  }
  // Shard the flops still to solve (not the whole range), so a re-run that only has a few
  // flops left spreads them over every job instead of piling them onto one shard.
  // --skip must be the same list in every shard of a run (read once when the run starts), or
  // a shard that starts late splits a shorter list and solves another shard's flops; flops
  // finished since then (--skip-now) are dropped after the split.
  const todo = wanted.filter((f) => !doneTs(f.code))
    .filter((f, j) => !args.shard || j % args.shard.n === args.shard.k - 1)
    .filter((f) => !args.skipNow?.has(f.code));
  const shardTxt = args.shard ? ` · phần ${args.shard.k}/${args.shard.n} từ #${args.from}` : '';
  console.log(`${GTO ? 'GTOpen' : 'TexasSolver'} · ${sc.id}: cần giải ${todo.length}/${wanted.length}${shardTxt} · ${args.procs} tiến trình × ${args.threads} luồng · mục tiêu ${args.accuracy}% pot`);

  const t0 = Date.now();
  const deadline = args.timeLimit ? t0 + args.timeLimit * 60000 : Infinity;
  let next = 0, finished = 0, failed = 0;

  const solveOne = async (f) => {
    const t1 = Date.now();
    const cfgFile = path.join(work, `${f.code}.${GTO ? 'gto.json' : 'txt'}`), outFile = path.join(work, `${f.code}.json`);
    let iter, expl, dump;
    if (GTO) {
      fs.writeFileSync(cfgFile, JSON.stringify(gtConfig(sc, f.cards, { classRanges })));
      await runGto(args.gtoBin, cfgFile, outFile, args);
      dump = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      iter = dump.iterations; expl = dump.exploitability;
    } else {
      fs.writeFileSync(cfgFile, tsConfig(sc, f.cards, {
        threads: args.threads, accuracy: args.accuracy, maxIter: args.maxIter, out: outFile, classRanges,
      }));
      ({ iter, expl } = tsProgress(await runTs(args.bin, cfgFile)));
      dump = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    }
    fs.rmSync(outFile, { force: true }); fs.rmSync(cfgFile, { force: true });
    const solver = new Solver(scenarioCfg(sc, f.cards));
    const { bytes, summary } = convertTsFlop(solver, dump, {
      meta: { scenario: sc.id, code: f.code, iter, expl, solver: args.solver },
    });
    const file = `flops/${f.code}.bin`;
    fs.writeFileSync(path.join(outDir, file), bytes);
    const entry = {
      code: f.code, cards: f.cards, weight: f.weight, rank: rank.get(f.code), group: groupKey(texture(f.cards)),
      file, bytes: bytes.length, iter, expl: Math.round(expl * 1000) / 1000, secs: Math.round((Date.now() - t1) / 1000),
      solver: args.solver, ...summary,
    };
    writeJSON(path.join(flopDir, `${f.code}.json`), entry);
    if (!args.noIndex) {
      index.flops = index.flops.filter((x) => x.code !== f.code);
      index.flops.push(entry);
      index.flops.sort((a, b) => a.rank - b.rank);
      writeJSON(indexFile, index);
      updateManifest(path.dirname(outDir), sc, index.flops.length);
    }
    return entry;
  };

  const worker = async () => {
    while (next < todo.length && Date.now() <= deadline) {
      const f = todo[next++];
      try {
        const e = await solveOne(f);
        finished++;
        const el = (Date.now() - t0) / 1000;
        const eta = (el / finished) * (todo.length - finished - failed) / 60;
        console.log(`[${finished}/${todo.length}] ${f.code}: ${e.iter} vòng, expl ${e.expl.toFixed(2)}%, ${e.secs}s · còn ~${eta.toFixed(0)} phút`);
      } catch (err) {
        failed++;
        console.error(`Lỗi ở ${f.code}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.procs, todo.length) }, worker));
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`Xong ${finished} flop (${failed} lỗi) trong ${((Date.now() - t0) / 60000).toFixed(1)} phút → ${outDir}`);
  console.log(`REMAINING ${todo.length - finished}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
