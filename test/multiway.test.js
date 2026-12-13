import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver3 } from '../js/solver3.js';
import { ParallelSolver3 } from '../js/solver3par.js';
import { extractFlop3 } from '../js/mwbuild.js';
import { decodeMw, decodeMwNode } from '../js/mwformat.js';
import { parseBoard } from '../js/cards.js';
import { getScenario3, scenarioCfg3 } from '../js/scenarios3.js';

// A turn spot with 4 river cards: small enough for a test, and the river chance nodes
// below the turn are the "top" chance nodes that the threads split.
const cfg = () => ({ ...scenarioCfg3(getScenario3('mw-btn-sb-bb-100'), parseBoard('Ks 9d 4c 2h')), sample: [12, 4] });

test('parallel solver matches the single-threaded one', async () => {
  const a = new Solver3(cfg());
  const b = await ParallelSolver3.create(cfg(), 3);
  try {
    for (let i = 0; i < 2; i++) { a.iterate(); await b.iterate(); }
    const na = a.actionNodes(), nb = b.s.actionNodes();
    let worst = 0;
    na.forEach((nd, j) => {
      for (let i = 0; i < nd.sum.length; i++) worst = Math.max(worst, Math.abs(nd.sum[i] - nb[j].sum[i]) / (1 + Math.abs(nd.sum[i])));
    });
    assert.ok(worst < 1e-4, `strategy sums differ by ${worst}`);
    const ea = a.exploitability(), eb = await b.exploitability();
    for (let p = 0; p < 3; p++) assert.ok(Math.abs(ea.ev[p] - eb.ev[p]) < 1e-3, `EV ${p}: ${ea.ev[p]} vs ${eb.ev[p]}`);
  } finally {
    await b.close();
  }
});

test('multiway flop file round-trips strategies and EVs', async () => {
  const s = new Solver3(cfg());
  for (let i = 0; i < 20; i++) s.iterate();
  const { bytes, summary } = await extractFlop3(s, (p) => s._rootValue(p, 2), { code: 'test' });
  const f = decodeMw(bytes);
  assert.equal(f.header.nodes.length, summary.nodes);
  assert.deepEqual(f.header.hands, s.n);
  // EVs of the three ranges at the root add up to the pot.
  const sumEv = f.header.nodes[0].ev.reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sumEv - s.P0) < 0.2, `EVs add up to ${sumEv}`);
  for (let k = 0; k < f.header.nodes.length; k++) {
    const nd = f.header.nodes[k], d = decodeMwNode(f, k);
    const n = s.n[nd.player], nA = nd.actions.length;
    let node = s.root;
    for (const x of nd.path) node = node.children[x];
    const avg = Solver3.average(node.sum, nA, n);
    for (let i = 0; i < n; i++) {
      if (!d.inRange[i]) continue;
      let tot = 0;
      for (let x = 0; x < nA; x++) {
        tot += d.strategy[x * n + i];
        assert.ok(Math.abs(d.strategy[x * n + i] - avg[x * n + i]) <= 0.02, `node ${k} hand ${i} action ${x}`);
      }
      assert.ok(Math.abs(tot - 1) < 1e-6);
    }
  }
});
