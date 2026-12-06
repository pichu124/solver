// Build a library file from a solved flop (used by scripts/build-library.mjs).
import { ACTION, FOLD, CHANCE } from './tree.js';
import { encodeFlopFile } from './libformat.js';

function freqs(q) {
  const p = q.player, r = q.reach[p], n = r.length, nA = q.actions.length;
  const f = new Array(nA).fill(0);
  let tot = 0;
  for (let i = 0; i < n; i++) {
    tot += r[i];
    for (let a = 0; a < nA; a++) f[a] += r[i] * q.strategy[a * n + i];
  }
  return f.map((x) => (tot > 0 ? Math.round((x / tot) * 10000) / 10000 : 0));
}

/** Every decision on the first street, breadth-first. Returns {bytes, summary}. */
export function extractFlop(solver, meta = {}) {
  const nodes = [], data = [];
  const queue = [{ node: solver.root, path: [] }];
  for (let qi = 0; qi < queue.length; qi++) {
    const { node, path } = queue[qi];
    const q = solver.query(path);
    const kids = node.children.map((ch, a) => {
      if (ch.t === ACTION && ch.street === node.street) {
        queue.push({ node: ch, path: path.concat([a]) });
        return { k: 'n', i: queue.length - 1 };
      }
      if (ch.t === FOLD) return { k: 'f', w: ch.winner };
      if (ch.t === CHANCE) return { k: 'c' };
      return { k: 's' };
    });
    nodes.push({
      path, player: q.player, street: q.street, actions: q.actions,
      inv: q.inv, pot: q.pot, stacks: q.stacks, summary: q.summary, kids,
      freq: freqs(q),
    });
    data.push({ strategy: q.strategy, ev: q.ev, eq: q.eq, actionEv: q.actionEv });
  }
  const cfg = solver.cfg;
  const header = {
    ...meta,
    board: solver.board,
    hands: solver.n.slice(),
    evScale: Math.floor(32000 / (cfg.startingPot + 2 * cfg.effectiveStack)),
    nodes,
  };
  const bytes = encodeFlopFile(header, data);
  const root = nodes[0];
  const ipNode = root.kids[0] && root.kids[0].k === 'n' ? nodes[root.kids[0].i] : null;
  const summary = {
    root: { actions: root.actions, freq: root.freq },
    ipCheck: ipNode ? { actions: ipNode.actions, freq: ipNode.freq } : null,
    ev: root.summary.map((s) => Math.round(s.ev * 1000) / 1000),
    eq: root.summary.map((s) => Math.round(s.eq * 10000) / 10000),
    nodes: nodes.length,
  };
  return { bytes, summary };
}
