// Compare discounting schedules on one three-handed flop: exploitability every --every iterations.
//   node scripts/bench-dcfr3.mjs --flop Ks9h4d --iters 150 --every 15 --threads 4 --variants default,hs,hs200,reset4
import { performance } from 'node:perf_hooks';
import { ParallelSolver3 } from '../js/solver3par.js';
import { parseBoard } from '../js/cards.js';
import { getScenario3, scenarioCfg3 } from '../js/scenarios3.js';

const a = { scenario: 'mw-btn-sb-bb-100', flop: 'Ks9h4d', iters: 150, every: 15, threads: 4, variants: 'default,hs,hs200,reset4' };
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const VAR = {
  default: {},
  hs: { schedule: 'hs', n: 1000 },
  hs200: { schedule: 'hs', n: 200 },
  hs200g15: { schedule: 'hs', n: 200, gamma0: 15 },
  reset4: { reset4: true },
  g5: { gamma: 5 },
};
const sc = getScenario3(a.scenario);
const board = parseBoard(a.flop.match(/../g).join(' '));
for (const v of a.variants.split(',')) {
  const cfg = { ...scenarioCfg3(sc, board), dcfr: VAR[v] };
  const ps = await ParallelSolver3.create(cfg, +a.threads);
  const t0 = performance.now();
  let solve = 0;
  const out = [];
  for (let it = 1; it <= +a.iters; it++) {
    const t1 = performance.now();
    await ps.iterate();
    solve += performance.now() - t1;
    if (it % +a.every === 0) out.push(`${it}:${(await ps.exploitability()).pct.toFixed(3)}`);
  }
  console.log(`${v.padEnd(9)} solve ${(solve / 1000).toFixed(0)}s total ${((performance.now() - t0) / 1000).toFixed(0)}s | ${out.join(' ')}`);
  await ps.close();
}
