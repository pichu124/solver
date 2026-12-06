import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBoard, parseCard, comboIndex, NUM_COMBOS, COMBO_CARDS, evaluate } from '../js/cards.js';
import { classifyHand, MADE_INDEX, DRAW_INDEX } from '../js/handclass.js';
import { equityByCard } from '../js/equity.js';

const cls = (hand, board) => {
  const [a, b] = parseBoard(hand);
  return classifyHand(a, b, parseBoard(board));
};

test('hand categories on a board', () => {
  const board = 'Kh 9h 4c';
  assert.equal(cls('Kd Qs', board).made, MADE_INDEX.toppair);
  assert.equal(cls('9d 9s', board).made, MADE_INDEX.set);
  assert.equal(cls('Ad As', board).made, MADE_INDEX.overpair);
  assert.equal(cls('Kd 9s', board).made, MADE_INDEX.twopair);
  assert.equal(cls('9d 8s', board).made, MADE_INDEX.midpair);
  assert.equal(cls('Ah 2h', board).made, MADE_INDEX.ahigh);
  assert.ok(cls('Ah 2h', board).draws.includes(DRAW_INDEX.fd));
  assert.ok(cls('Jd Ts', 'Qh 9c 2d').draws.includes(DRAW_INDEX.oesd));
  assert.ok(cls('As 5d', 'Qh 4c 3d').draws.includes(DRAW_INDEX.gutshot));
  assert.equal(cls('6s 5d', '7h 8c 9d').made, MADE_INDEX.straight);
});

test('equity by next card matches brute force on the river', () => {
  const board = parseBoard('Kh 9h 4c 2d');
  const w0 = new Float32Array(NUM_COMBOS), w1 = new Float32Array(NUM_COMBOS);
  const r0 = ['Ks Qs', 'Ah Th', '9s 8s', '7c 7d'], r1 = ['Kc Jc', '5h 6h', 'As Ad', '4s 4d'];
  for (const h of r0) { const [a, b] = parseBoard(h); w0[comboIndex(a, b)] = 1; }
  for (const h of r1) { const [a, b] = parseBoard(h); w1[comboIndex(a, b)] = 0.5; }
  const stats = equityByCard(board, w0, w1);
  assert.equal(stats.length, 48);
  for (const { c, eq } of stats) {
    const b = board.concat([c]);
    let num = 0, den = 0;
    for (let i = 0; i < NUM_COMBOS; i++) {
      if (!w0[i]) continue;
      const a1 = COMBO_CARDS[i * 2], a2 = COMBO_CARDS[i * 2 + 1];
      if (b.includes(a1) || b.includes(a2)) continue;
      for (let j = 0; j < NUM_COMBOS; j++) {
        if (!w1[j]) continue;
        const b1 = COMBO_CARDS[j * 2], b2 = COMBO_CARDS[j * 2 + 1];
        if (b.includes(b1) || b.includes(b2) || b1 === a1 || b1 === a2 || b2 === a1 || b2 === a2) continue;
        const s0 = evaluate([...b, a1, a2]), s1 = evaluate([...b, b1, b2]);
        const w = w0[i] * w1[j];
        num += w * (s0 > s1 ? 1 : s0 === s1 ? 0.5 : 0);
        den += w;
      }
    }
    if (den === 0) assert.ok(Number.isNaN(eq), `card ${c}`);
    else assert.ok(Math.abs(eq - num / den) < 1e-6, `card ${c}: ${eq} vs ${num / den}`);
  }
  assert.ok(parseCard('Kh') === board[0]);
});
