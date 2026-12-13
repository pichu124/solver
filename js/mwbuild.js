// Build a multiway library file (js/mwformat.js) from a solved three-handed flop.
import { ACTION, FOLD, CHANCE, NP } from './tree3.js';
import { Solver3 } from './solver3.js';
import { encodeMw, REACH_MIN } from './mwformat.js';

const r4 = (x) => Math.round(x * 10000) / 10000;
const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * s: a Solver3 (the main thread's, for ParallelSolver3), solved.
 * valueWalk(p): runs the average-strategy value walk for player p (kind 2) on the whole
 * tree, e.g. p => s._rootValue(p, 2), or p => ps._rootValue(p, 2) for a ParallelSolver3.
 * Returns { bytes, summary }.
 */
export async function extractFlop3(s, valueWalk, meta = {}) {
  // Counterfactual values and opponents' pair weights at every first-street node.
  const rec = new Map();
  s.record = (node, p, out, R) => {
    const a = s.oa[p], b = s.ob[p];
    const pw = s._pairAll(p, R[a], R[b], new Float64Array(s.n[p]));
    if (!rec.has(node)) rec.set(node, []);
    rec.get(node)[p] = { cfv: Float64Array.from(out.subarray(0, s.n[p])), pw };
  };
  for (let p = 0; p < NP; p++) await valueWalk(p);
  s.record = null;

  const w = s.hands.map((h) => h.w);
  const nodes = [], data = [];
  const queue = [{ node: s.root, path: [], reach: w.map((x) => Float64Array.from(x)) }];
  for (let qi = 0; qi < queue.length; qi++) {
    const { node, path, reach } = queue[qi];
    const q = node.player, nA = node.actions.length, n = s.n[q];
    const strat = Solver3.average(node.sum, nA, n);
    const inRange = new Uint8Array(n);
    for (let i = 0; i < n; i++) inRange[i] = reach[q][i] > REACH_MIN * w[q][i] ? 1 : 0;
    const rv = rec.get(node) || [];
    const evOf = (p) => {
      const r = rv[p];
      if (!r) return { hand: null, range: NaN };
      const hand = new Float32Array(s.n[p]);
      let num = 0, den = 0;
      for (let i = 0; i < s.n[p]; i++) {
        hand[i] = r.pw[i] > 0 ? r.cfv[i] / r.pw[i] + node.inv[p] : NaN;
        num += reach[p][i] * r.cfv[i];
        den += reach[p][i] * r.pw[i];
      }
      return { hand, range: den > 0 ? num / den + node.inv[p] : NaN };
    };
    const evs = [0, 1, 2].map(evOf);
    const freq = new Array(nA).fill(0);
    let tot = 0;
    for (let i = 0; i < n; i++) {
      if (!inRange[i]) continue;
      tot += reach[q][i];
      for (let x = 0; x < nA; x++) freq[x] += reach[q][i] * strat[x * n + i];
    }
    const kids = node.children.map((ch, x) => {
      if (ch.t === ACTION && ch.top) {
        const r2 = reach.map((r) => Float64Array.from(r));
        for (let i = 0; i < n; i++) r2[q][i] = inRange[i] ? reach[q][i] * strat[x * n + i] : 0;
        queue.push({ node: ch, path: path.concat([x]), reach: r2 });
        return { k: 'n', i: queue.length - 1 };
      }
      if (ch.t === FOLD) return { k: 'f', w: ch.winner };
      if (ch.t === CHANCE) return { k: 'c' };
      return { k: 's' };
    });
    nodes.push({
      path, player: q, actions: node.actions, inv: node.inv.slice(), folded: node.folded.slice(),
      pot: r3(s.P0 + node.inv[0] + node.inv[1] + node.inv[2]), kids,
      freq: freq.map((x) => r4(tot > 0 ? x / tot : 0)),
      combos: reach.map((r) => r3(r.reduce((a, b) => a + b, 0))),
      ev: evs.map((e) => r3(e.range)),
    });
    data.push({ inRange, strategy: strat, ev: evs[q].hand || new Float32Array(n).fill(NaN) });
  }
  const cfg = s.cfg;
  const header = {
    ...meta,
    board: s.board,
    hands: s.n.slice(),
    pot: cfg.startingPot,
    stack: cfg.effectiveStack,
    evScale: Math.min(20, Math.floor(32000 / (cfg.startingPot + 3 * cfg.effectiveStack))),
    nodes,
  };
  const players = s.hands.map((h) => ({ combo: h.combo, w: h.w }));
  const bytes = encodeMw(header, players, data);
  // Summary for the index: the first decisions, as in the heads-up library.
  const at = (path) => nodes.find((nd) => nd.path.length === path.length && nd.path.every((x, i) => x === path[i]));
  const brief = (nd) => (nd ? { actions: nd.actions, freq: nd.freq } : null);
  const summary = {
    root: brief(nodes[0]),
    afterCheck: brief(at([0])),
    afterCheck2: brief(at([0, 0])),
    ev: nodes[0].ev,
    nodes: nodes.length,
  };
  return { bytes, summary };
}
