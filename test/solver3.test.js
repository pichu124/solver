import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver3, PairAcc } from '../js/solver3.js';
import { parseBoard, COMBO_CARDS, NUM_COMBOS } from '../js/cards.js';
import { parseRange } from '../js/range.js';
import { parseSizes } from '../js/tree.js';
import { buildTree3, ACTION, FOLD, SHOWDOWN } from '../js/tree3.js';

const cardsOf = (cid) => [COMBO_CARDS[cid * 2], COMBO_CARDS[cid * 2 + 1]];
const disjoint = (a, b) => a[0] !== b[0] && a[0] !== b[1] && a[1] !== b[0] && a[1] !== b[1];

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

test('pair weights match brute force within 0.5% (see solver3.js)', () => {
  const rand = rng(7);
  const pick = (n) => Array.from({ length: n }, () => Math.floor(rand() * NUM_COMBOS));
  const A = pick(300), B = pick(300), P = pick(60);
  const wA = A.map(() => rand()), wB = B.map(() => rand());
  const hands = (list) => ({
    c1: Uint8Array.from(list, (c) => cardsOf(c)[0]), c2: Uint8Array.from(list, (c) => cardsOf(c)[1]), combo: Int16Array.from(list),
  });
  const acc = new PairAcc();
  acc.add(0, hands(A), null, 0, A.length, Float64Array.from(wA));
  acc.add(1, hands(B), null, 0, B.length, Float64Array.from(wB));
  const approxAll = new Float64Array(P.length);
  acc.query(hands(P), null, 0, P.length, approxAll);
  let worst = 0;
  for (const [pi, cid] of P.entries()) {
    const h = cardsOf(cid);
    let exact = 0;
    A.forEach((ja, i) => {
      const a = cardsOf(ja);
      if (!disjoint(a, h)) return;
      B.forEach((jb, j) => { const b = cardsOf(jb); if (disjoint(b, h) && disjoint(a, b)) exact += wA[i] * wB[j]; });
    });
    const approx = approxAll[pi];
    worst = Math.max(worst, Math.abs(approx - exact) / exact);
  }
  assert.ok(worst < 0.005, `relative error ${worst}`);
});

function cfg3(board, ranges, { pot = 10, stack = 100, bet = '100', raise = '', maxRaises = 0 } = {}) {
  const street = { bet: parseSizes(bet), raise: parseSizes(raise) };
  return {
    board: parseBoard(board), ranges: ranges.map(parseRange), startingPot: pot, effectiveStack: stack,
    sizes: [street, street, street], addAllIn: false, allInThreshold: 0.8, maxRaises,
  };
}

test('three-handed betting rounds close correctly', () => {
  const cfg = cfg3('Kh 8d 5c 3s 2h', ['AA', 'KK', 'QQ'], { bet: '50', raise: '100', maxRaises: 1 });
  const { root } = buildTree3(cfg, () => null);
  // Check, check, check -> showdown with everybody in.
  const ccc = root.children[0].children[0].children[0];
  assert.equal(ccc.t, SHOWDOWN);
  assert.deepEqual(ccc.folded, [0, 0, 0]);
  // Player 0 bets: player 1 and player 2 both act again; two folds end the hand.
  const bet = root.children[1];
  assert.equal(bet.t, ACTION);
  assert.equal(bet.player, 1);
  const f1 = bet.children[0];
  assert.equal(f1.player, 2);
  const f2 = f1.children[0];
  assert.equal(f2.t, FOLD);
  assert.equal(f2.winner, 0);
  // Bet, call, call -> showdown; bet, fold, call -> showdown with player 1 folded.
  const bcc = bet.children[1].children[1];
  assert.equal(bcc.t, SHOWDOWN);
  const bfc = f1.children[1];
  assert.equal(bfc.t, SHOWDOWN);
  assert.deepEqual(bfc.folded, [0, 1, 0]);
  // Check, bet: the action comes back round to player 0.
  const cb = root.children[0].children[1];
  assert.equal(cb.player, 2);
  assert.equal(cb.children[0].player, 0);
});

test('river spot: values add up to the pot and exploitability falls', () => {
  const s = new Solver3(cfg3('Kh 8d 5c 3s 2h', ['AK, KQ, 88', 'KJ, KT, 55, QJs', 'AA, 33, JT, QTs'], { bet: '75' }));
  for (let i = 0; i < 300; i++) s.iterate();
  const ex = s.exploitability();
  const total = ex.ev[0] + ex.ev[1] + ex.ev[2];
  assert.ok(Math.abs(total - 10) < 0.15, `EVs sum to ${total}, pot 10`);
  assert.ok(ex.pct < 1.5, `exploitability ${ex.pct}%`);
});

test('a hand that always wins never folds and bets for value', () => {
  // Player 2 holds the nuts (set of eights is not possible: board pair). Use quads.
  const s = new Solver3(cfg3('8h 8d 8c 3s 2h', ['AK, AQ', 'KQ, KJ', '8s3c, 8s2c'], { bet: '50' }));
  for (let i = 0; i < 300; i++) s.iterate();
  // After two checks, player 2 (quads) bets.
  const { node, reach } = s.walkPath([0, 0]);
  assert.equal(node.player, 2);
  const f = s.frequencies(node, reach);
  const betIdx = node.actions.findIndex((x) => x.kind === 'bet');
  assert.ok(f[betIdx] > 0.95, `quads bet ${f[betIdx]}`);
});
