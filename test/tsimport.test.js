import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver } from '../js/solver.js';
import { parseBoard, comboToString, CLASS_COMBOS, className } from '../js/cards.js';
import { parseRange } from '../js/range.js';
import { parseSizes, ACTION } from '../js/tree.js';
import { extractFlop } from '../js/libbuild.js';
import { decodeFlopHeader, decodeFlopNode } from '../js/libformat.js';
import { convertTsFlop, tsProgress, tsConfig, tsRange } from '../js/tsimport.js';
import { getScenario } from '../js/scenarios.js';

// Build a fake TexasSolver dump from our own solved spot (players swapped, hand
// lists reversed, actions reordered, chips scaled) and check the converter undoes it.
test('TexasSolver dump converts back to the same library data', () => {
  const sizes = { bet: parseSizes('50, 100'), raise: parseSizes('a') };
  const cfg = {
    board: parseBoard('Ks 9d 4c 2h 7s'), ranges: [parseRange('AA, KQs, 99, 65s, QJs'), parseRange('KK, AK, KJs, T9s, 88')],
    startingPot: 10, effectiveStack: 40, sizes: [[sizes, sizes, sizes], [sizes, sizes, sizes]],
    addAllIn: true, allInThreshold: 0.67, maxRaises: 1,
  };
  const s = new Solver(cfg);
  s.allocate();
  for (let i = 0; i < 200; i++) s.iterate();
  const ref = extractFlop(s, {});
  const scale = 10, half = cfg.startingPot / 2;

  const tsHands = [0, 1].map((p) => Array.from(s.hands[p].combo, (c) => comboToString(c).replace(' ', '')).reverse());
  const toTs = (p, arr) => Array.from(arr).reverse(); // ours -> TS order for player p
  const nodes = [];
  const queue = [{ node: s.root, path: [] }];
  for (let qi = 0; qi < queue.length; qi++) {
    const { node, path } = queue[qi];
    const q = s.query(path);
    const p = node.player, nA = node.actions.length, n = s.n[p];
    const perm = [...Array(nA).keys()].reverse(); // TS action k = our action perm[k]
    const label = (a) => (a.kind === 'check' ? 'CHECK' : a.kind === 'call' ? 'CALL' : a.kind === 'fold' ? 'FOLD'
      : `${node.inv[0] === node.inv[1] ? 'BET' : 'RAISE'} ${(a.to * scale).toFixed(6)}`);
    const val = (qq, v, invq) => {
      const comp = s._compat(qq, q.reach[1 - qq]);
      return toTs(qq, Array.from(v, (x, i) => (Number.isFinite(x) ? (x - half - invq) * scale * comp[i] : 0)));
    };
    const strategy = [];
    perm.forEach((a) => { strategy.push(...toTs(p, q.strategy.subarray(a * n, (a + 1) * n))); });
    const kids = perm.map((a) => {
      const ch = node.children[a];
      if (ch.t === ACTION && ch.street === node.street) { queue.push({ node: ch, path: path.concat([a]) }); return { k: 'n', i: queue.length - 1 }; }
      return { k: 'x' };
    });
    nodes.push({
      path, player: 1 - p, actions: perm.map((a) => label(node.actions[a])), kids, strategy,
      value: [val(1, q.ev[1], node.inv[1]), val(0, q.ev[0], node.inv[0])],
      reach: [toTs(1, q.reach[1]), toTs(0, q.reach[0])],
      actionValue: perm.map((a) => val(p, q.actionEv.subarray(a * n, (a + 1) * n), node.inv[p])),
    });
  }
  const dump = { hands: [tsHands[1], tsHands[0]], pot: cfg.startingPot * scale, nodes };
  const out = convertTsFlop(new Solver(cfg), dump, { scale });

  const A = decodeFlopHeader(ref.bytes), B = decodeFlopHeader(out.bytes);
  assert.equal(B.header.nodes.length, A.header.nodes.length);
  for (let k = 0; k < A.header.nodes.length; k++) {
    assert.deepEqual(B.header.nodes[k].kids, A.header.nodes[k].kids);
    const a = decodeFlopNode(A, k), b = decodeFlopNode(B, k);
    for (let i = 0; i < a.strategy.length; i++) assert.ok(Math.abs(a.strategy[i] - b.strategy[i]) < 0.01);
    for (const p of [0, 1]) {
      for (let i = 0; i < a.ev[p].length; i++) {
        if (Number.isFinite(a.ev[p][i])) assert.ok(Math.abs(a.ev[p][i] - b.ev[p][i]) < 0.05, `ev node ${k} p${p} i${i}`);
      }
    }
    for (let i = 0; i < a.actionEv.length; i++) {
      if (Number.isFinite(a.actionEv[i])) assert.ok(Math.abs(a.actionEv[i] - b.actionEv[i]) < 0.05);
    }
  }
});

test('TexasSolver config and log parsing', () => {
  const sc = getScenario('3bet-bb-btn-100');
  const cr = [tsRange(parseRange(sc.oop.range), CLASS_COMBOS, className), tsRange(parseRange(sc.ip.range), CLASS_COMBOS, className)];
  const txt = tsConfig(sc, parseBoard('AsKs9h'), { out: '/tmp/x.json', classRanges: cr });
  assert.match(txt, /set_pot 225\n/);
  assert.match(txt, /set_board As,Ks,9h\n/);
  assert.match(txt, /set_bet_sizes oop,flop,bet,33,75\n/);
  assert.match(txt, /dump_flop \/tmp\/x\.json\n$/);
  assert.ok(cr[0].includes('AA') && cr[1].includes('22'));
  const p = tsProgress('Iter: 41\nTotal exploitability 2.03 precent\nIter: 51\nTotal exploitability 0.48 precent\n');
  assert.deepEqual(p, { iter: 51, expl: 0.48 });
});
