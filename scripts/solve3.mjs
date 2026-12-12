// Solve three-handed flops (js/solver3.js) and print timing, convergence and the main
// strategy frequencies; with --out, also write a JSON summary per flop.
//   node scripts/solve3.mjs --scenario mw-btn-sb-bb-100 --flops Ks9d4c,AhAd7c --iters 300
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Solver3 } from '../js/solver3.js';
import { parseBoard, cardToString } from '../js/cards.js';
import { getScenario3, scenarioCfg3 } from '../js/scenarios3.js';
import { actionLabel } from '../js/tree.js';
import { classifyHand, MADE } from '../js/handclass.js';

const args = { scenario: 'mw-btn-sb-bb-100', flops: 'Ks9d4c', iters: 300, every: 50, target: 0, out: null };
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i].replace(/^--/, ''), v = process.argv[i + 1];
  args[k] = ['iters', 'every', 'target'].includes(k) ? parseFloat(v) : v;
}

const sc = getScenario3(args.scenario);
const toBoard = (code) => parseBoard(code.match(/../g).join(' '));
const mb = (x) => (x / 2 ** 20).toFixed(0);

for (const code of args.flops.split(',')) {
  const board = toBoard(code);
  const t0 = performance.now();
  const s = new Solver3(scenarioCfg3(sc, board));
  const st = s.stats;
  console.log(`\n${sc.id} · ${code}: ${st.action} nút hành động, ${st.chance} nút chia bài, ${st.terminal} nút kết thúc · `
    + `range ${s.n.join('/')} combo · bộ nhớ ~${mb(s.memoryBytes())} MB · dựng cây ${((performance.now() - t0) / 1000).toFixed(1)}s`);
  const t1 = performance.now();
  let ex = null;
  for (let it = 1; it <= args.iters; it++) {
    s.iterate();
    if (it % args.every === 0 || it === args.iters) {
      ex = s.exploitability();
      console.log(`  vòng ${it}: exploitability ${ex.pct.toFixed(2)}% pot · ${((performance.now() - t1) / 1000).toFixed(0)}s · heap ${mb(process.memoryUsage().heapUsed + process.memoryUsage().arrayBuffers)} MB`);
      if (args.target && ex.pct <= args.target) break;
    }
  }
  const names = sc.players.map((p) => p.label);
  console.log(`  EV (bb, tính từ đầu flop, pot ${sc.pot}): ${ex.ev.map((v, p) => `${names[p]} ${v.toFixed(2)}`).join(' · ')}`);
  const show = (path, label) => {
    const { node, reach } = s.walkPath(path);
    if (node.t !== 0) return;
    const f = s.frequencies(node, reach);
    console.log(`  ${label} — ${names[node.player]}: ${node.actions.map((a, k) => `${actionLabel(a)} ${(f[k] * 100).toFixed(0)}%`).join(', ')}`);
    // By made-hand class: share of the range there, and how often it does not check / fold
    // (action 0 is check or fold).
    const p = node.player, n = s.n[p], h = s.hands[p], avg = Solver3.average(node.sum, node.actions.length, n);
    const w = new Array(MADE.length).fill(0), agg = new Array(MADE.length).fill(0);
    let tot = 0;
    for (let i = 0; i < n; i++) {
      const c = classifyHand(h.c1[i], h.c2[i], s.board).made, r = reach[p][i];
      w[c] += r; agg[c] += r * (1 - avg[i]); tot += r;
    }
    const verb = node.actions[0].kind === 'fold' ? 'không fold' : 'cược';
    console.log('      ' + MADE.map((m, c) => (w[c] / tot >= 0.02 ? `${m.label} ${(w[c] / tot * 100).toFixed(0)}% (${verb} ${(agg[c] / w[c] * 100).toFixed(0)}%)` : null)).filter(Boolean).join(' · '));
  };
  show([], 'Đầu flop');
  show([0], 'Sau check');
  show([0, 0], 'Sau check, check');
  show([1], 'SB cược nhỏ');
  show([1, 0], 'SB cược nhỏ, BB fold');
  if (args.out) {
    fs.mkdirSync(args.out, { recursive: true });
    fs.writeFileSync(`${args.out}/${code}.json`, JSON.stringify({ flop: board.map(cardToString).join(''), iterations: s.iteration, exploitability: ex.pct, ev: ex.ev }));
  }
}
