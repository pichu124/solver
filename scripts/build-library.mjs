#!/usr/bin/env node
// Build (or extend) a pre-solved flop library.
//
//   node scripts/build-library.mjs --scenario 3bet-bb-btn-100 --count 100 --workers 4
//
// Flops are solved in a representative priority order (js/flops.js), so the first
// N flops form a balanced subset. Already-solved flops are skipped: run again with a
// larger --count to extend the library. Results go to library/<scenario>/.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Solver } from '../js/solver.js';
import { getScenario, scenarioCfg, SCENARIOS } from '../js/scenarios.js';
import { orderedFlops, allFlops, texture } from '../js/flops.js';
import { extractFlop } from '../js/libbuild.js';
import { cfgToJSON } from '../js/storage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const a = { scenario: SCENARIOS[0].id, count: 50, workers: Math.max(1, Math.min(4, cpus().length)), target: 1.5, maxIter: 120, out: null, flops: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    const v = argv[i + 1];
    if (k === 'scenario') { a.scenario = v; i++; }
    else if (k === 'count') { a.count = parseInt(v, 10); i++; }
    else if (k === 'workers') { a.workers = parseInt(v, 10); i++; }
    else if (k === 'target') { a.target = parseFloat(v); i++; }
    else if (k === 'max-iter') { a.maxIter = parseInt(v, 10); i++; }
    else if (k === 'out') { a.out = v; i++; }
    else if (k === 'flops') { a.flops = v.split(','); i++; }
    else if (k === 'help' || k === 'h') {
      console.log('Tuỳ chọn: --scenario ID --count N --workers W --target PCT --max-iter N [--flops AsKs9h,...] [--out DIR]');
      process.exit(0);
    }
  }
  return a;
}

function groupKey(t) {
  return `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;
}

function writeJSON(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  fs.renameSync(tmp, file);
}

function updateManifest(libRoot, sc, count) {
  const file = path.join(libRoot, 'index.json');
  let man = { format: 1, scenarios: [] };
  try { man = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  man.scenarios = man.scenarios.filter((s) => s.id !== sc.id);
  man.scenarios.push({ id: sc.id, name: sc.name, path: `${sc.id}/index.json`, count });
  writeJSON(file, man);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sc = getScenario(args.scenario);
  const outDir = args.out ? path.resolve(args.out) : path.join(ROOT, 'library', sc.id);
  fs.mkdirSync(path.join(outDir, 'flops'), { recursive: true });
  const indexFile = path.join(outDir, 'index.json');

  const order = orderedFlops();
  const rank = new Map(order.map((f, i) => [f.code, i]));
  const groups = {};
  for (const f of allFlops()) {
    const g = groupKey(texture(f.cards));
    groups[g] = (groups[g] || 0) + f.weight;
  }

  let index;
  try {
    index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    if (index.scenario.id !== sc.id) throw new Error('scenario mismatch');
  } catch {
    index = null;
  }
  const scenarioInfo = { ...sc, cfg: cfgToJSON(scenarioCfg(sc, [])) };
  if (!index) {
    index = { format: 1, scenario: scenarioInfo, totalFlops: order.length, totalWeight: 22100, groups, flops: [] };
  }
  index.scenario = scenarioInfo;
  index.settings = { target: args.target, maxIter: args.maxIter };
  const done = new Set(index.flops.map((f) => f.code));

  let wanted;
  if (args.flops) {
    wanted = args.flops.map((code) => {
      const f = order.find((x) => x.code === code);
      if (!f) throw new Error(`Flop không hợp lệ hoặc không ở dạng chuẩn: ${code}`);
      return f;
    });
  } else {
    wanted = order.slice(0, args.count);
  }
  const todo = wanted.filter((f) => !done.has(f.code));
  console.log(`Scenario ${sc.id}: ${done.size} flop đã có, cần giải thêm ${todo.length} · ${args.workers} luồng · mục tiêu ${args.target}% pot, tối đa ${args.maxIter} vòng`);
  if (!todo.length) { updateManifest(path.dirname(outDir), sc, index.flops.length); return; }

  const t0 = Date.now();
  let next = 0, finished = 0;
  const save = () => {
    index.flops.sort((a, b) => a.rank - b.rank);
    writeJSON(indexFile, index);
    updateManifest(path.dirname(outDir), sc, index.flops.length);
  };

  await new Promise((resolve, reject) => {
    let active = 0;
    const startWorker = () => {
      if (next >= todo.length) { if (active === 0) resolve(); return; }
      active++;
      const w = new Worker(fileURLToPath(import.meta.url), {
        workerData: { scenario: sc.id, target: args.target, maxIter: args.maxIter },
        resourceLimits: { maxOldGenerationSizeMb: 4096 },
      });
      const give = () => {
        if (next >= todo.length) { w.terminate(); return false; }
        const f = todo[next++];
        w.postMessage({ code: f.code, cards: f.cards });
        return true;
      };
      w.on('message', (m) => {
        if (m.type === 'result') {
          const f = order[rank.get(m.code)];
          const file = `flops/${m.code}.bin`;
          fs.writeFileSync(path.join(outDir, file), Buffer.from(m.bytes));
          index.flops = index.flops.filter((x) => x.code !== m.code);
          index.flops.push({
            code: m.code, cards: f.cards, weight: f.weight, rank: rank.get(m.code),
            group: groupKey(texture(f.cards)), file, bytes: m.bytes.byteLength,
            iter: m.iter, expl: Math.round(m.expl * 1000) / 1000, secs: Math.round(m.secs),
            ...m.summary,
          });
          finished++;
          save();
          const el = (Date.now() - t0) / 1000;
          const eta = (el / finished) * (todo.length - finished);
          console.log(`[${finished}/${todo.length}] ${m.code}: ${m.iter} vòng, expl ${m.expl.toFixed(2)}%, ${m.secs.toFixed(0)}s · còn ~${(eta / 60).toFixed(0)} phút`);
          give();
        } else if (m.type === 'error') {
          console.error(`Lỗi ở ${m.code}: ${m.message}`);
          give();
        }
      });
      w.on('error', reject);
      w.on('exit', () => {
        active--;
        if (next >= todo.length && active === 0) resolve();
      });
      give();
    };
    for (let i = 0; i < Math.min(args.workers, todo.length); i++) startWorker();
  });
  console.log(`Xong ${finished} flop trong ${((Date.now() - t0) / 60000).toFixed(1)} phút → ${outDir}`);
}

function workerLoop() {
  const { scenario, target, maxIter } = workerData;
  const sc = getScenario(scenario);
  parentPort.on('message', ({ code, cards }) => {
    const t0 = Date.now();
    try {
      let s = new Solver(scenarioCfg(sc, cards));
      s.allocate();
      let expl = Infinity;
      while (s.iteration < maxIter) {
        s.iterate();
        if (s.iteration >= 20 && s.iteration % 10 === 0) {
          expl = s.exploitability().pct;
          if (expl <= target) break;
        }
      }
      if (!Number.isFinite(expl)) expl = s.exploitability().pct;
      const iter = s.iteration;
      const { bytes, summary } = extractFlop(s, { scenario: sc.id, code, iter, expl });
      s = null;
      parentPort.postMessage({
        type: 'result', code, bytes, summary, iter, expl, secs: (Date.now() - t0) / 1000,
      }, [bytes.buffer]);
    } catch (err) {
      parentPort.postMessage({ type: 'error', code, message: err.stack || String(err) });
    }
  });
}

if (isMainThread) {
  main().catch((err) => { console.error(err); process.exit(1); });
} else {
  workerLoop();
}
