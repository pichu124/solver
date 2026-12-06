import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver } from '../js/solver.js';
import { parseBoard } from '../js/cards.js';
import { parseRange } from '../js/range.js';
import { parseSizes } from '../js/tree.js';

function makeCfg({ board, oop, ip, pot = 10, stack = 100, oopBet = '', ipBet = '100', raise = '', addAllIn = false, maxRaises = 0 }) {
  const street = (bet) => ({ bet: parseSizes(bet), raise: parseSizes(raise) });
  return {
    board: parseBoard(board), ranges: [parseRange(oop), parseRange(ip)],
    startingPot: pot, effectiveStack: stack,
    sizes: [[street(oopBet), street(oopBet), street(oopBet)], [street(ipBet), street(ipBet), street(ipBet)]],
    addAllIn, allInThreshold: 0.8, maxRaises,
  };
}

test('river polarized vs bluff-catcher converges to known equilibrium', () => {
  // IP: 3 combos of nuts (55 set) + 4 combos of air (QJs). OOP: AK bluff-catchers.
  // Pot-size bet: IP bluffs 1.5 combos (37.5% of QJs), OOP calls 50%.
  const s = new Solver(makeCfg({ board: 'Kh 8d 5c 3s 2h', oop: 'AKo, AKs', ip: '55, QJs' }));
  for (let i = 0; i < 1000; i++) s.iterate();
  const ex = s.exploitability();
  assert.ok(ex.pct < 0.3, `exploitability ${ex.pct}%`);

  const ipNode = s.query([0]); // after OOP check
  assert.equal(ipNode.player, 1);
  const n = s.n[1];
  const betIdx = ipNode.actions.findIndex((a) => a.kind === 'bet');
  let qj = 0, qjN = 0, nuts = 0, nutsN = 0;
  for (let i = 0; i < n; i++) {
    const f = ipNode.strategy[betIdx * n + i];
    if (s.hands[1].c1[i] >> 2 === 3) { nuts += f; nutsN++; } else { qj += f; qjN++; }
  }
  assert.ok(Math.abs(nuts / nutsN - 1) < 0.02, `nuts bet freq ${nuts / nutsN}`);
  assert.ok(Math.abs(qj / qjN - 0.375) < 0.05, `bluff freq ${qj / qjN}`);

  const oopNode = s.query([0, betIdx]);
  const callIdx = oopNode.actions.findIndex((a) => a.kind === 'call');
  let call = 0, w = 0;
  for (let i = 0; i < s.n[0]; i++) { call += oopNode.reach[0][i] * oopNode.strategy[callIdx * s.n[0] + i]; w += oopNode.reach[0][i]; }
  assert.ok(Math.abs(call / w - 0.5) < 0.05, `call freq ${call / w}`);

  const [ev0, ev1] = s.rootEv();
  assert.ok(Math.abs(ev0 + ev1 - 10) < 1e-3, 'constant-sum');
});

test('turn solve with raises reduces exploitability', () => {
  const s = new Solver(makeCfg({
    board: 'Qs Jh 2h 8d', oop: '22+, AJs+, KQs, QJs, JTs, T9s, 98s, AQo+', ip: '33+, ATs+, KTs+, QTs+, J9s+, T9s, 98s, AJo+, KQo',
    pot: 10, stack: 50, oopBet: '50', ipBet: '50, 100', raise: '60', addAllIn: true, maxRaises: 2,
  }));
  const e0 = s.exploitability().pct;
  for (let i = 0; i < 100; i++) s.iterate();
  const e1 = s.exploitability().pct;
  assert.ok(e1 < e0 / 5 && e1 < 2, `exploitability ${e0}% -> ${e1}%`);
});
