// Range-vs-range equity on each possible next card, card-removal aware. Used to colour
// the turn picker of a library spot before anything is solved.
import { COMBO_CARDS, evaluate } from './cards.js';

function handsOf(weights, board) {
  const c1 = [], c2 = [], w = [];
  for (let i = 0; i < weights.length; i++) {
    const x = weights[i];
    if (!(x > 0)) continue;
    const a = COMBO_CARDS[i * 2], b = COMBO_CARDS[i * 2 + 1];
    if (board.includes(a) || board.includes(b)) continue;
    c1.push(a); c2.push(b); w.push(x);
  }
  return { c1, c2, w: Float64Array.from(w), n: w.length };
}

const cardW = new Float64Array(52), cardT = new Float64Array(52);
const cards7 = new Int32Array(7);

// Sum over player-0 hands of w0 * (P(win) + P(tie)/2) and of w0 * compatible weight.
function showdownSums(board, h0, h1) {
  const strength = (h, i) => {
    for (let k = 0; k < 5; k++) cards7[k] = board[k];
    cards7[5] = h.c1[i]; cards7[6] = h.c2[i];
    return evaluate(cards7, 7);
  };
  const live = (h, i) => !board.includes(h.c1[i]) && !board.includes(h.c2[i]);
  const L0 = [], L1 = [];
  for (let i = 0; i < h0.n; i++) if (live(h0, i)) L0.push({ i, s: strength(h0, i) });
  for (let j = 0; j < h1.n; j++) if (live(h1, j)) L1.push({ j, s: strength(h1, j) });
  L0.sort((x, y) => x.s - y.s);
  L1.sort((x, y) => x.s - y.s);
  cardT.fill(0);
  let total = 0;
  for (const { j } of L1) { const w = h1.w[j]; total += w; cardT[h1.c1[j]] += w; cardT[h1.c2[j]] += w; }
  // Same combo in both lists: counted in total minus both cards once too many.
  const sameW = new Map();
  for (const { j } of L1) sameW.set(h1.c1[j] * 64 + h1.c2[j], h1.w[j]);

  let num = 0, den = 0;
  // Weaker opponents (strictly), then strictly stronger, by two sweeps.
  const weaker = new Float64Array(L0.length);
  cardW.fill(0);
  let acc = 0, k = 0;
  for (let q = 0; q < L0.length; q++) {
    const { i, s } = L0[q];
    while (k < L1.length && L1[k].s < s) {
      const j = L1[k].j, w = h1.w[j];
      acc += w; cardW[h1.c1[j]] += w; cardW[h1.c2[j]] += w; k++;
    }
    weaker[q] = acc - cardW[h0.c1[i]] - cardW[h0.c2[i]];
  }
  cardW.fill(0);
  acc = 0; k = L1.length - 1;
  for (let q = L0.length - 1; q >= 0; q--) {
    const { i, s } = L0[q];
    while (k >= 0 && L1[k].s > s) {
      const j = L1[k].j, w = h1.w[j];
      acc += w; cardW[h1.c1[j]] += w; cardW[h1.c2[j]] += w; k--;
    }
    const stronger = acc - cardW[h0.c1[i]] - cardW[h0.c2[i]];
    const same = sameW.get(h0.c1[i] * 64 + h0.c2[i]) || 0;
    const compat = total - cardT[h0.c1[i]] - cardT[h0.c2[i]] + same;
    const w0 = h0.w[i];
    num += w0 * (weaker[q] + 0.5 * (compat - weaker[q] - stronger));
    den += w0 * compat;
  }
  return [num, den];
}

function sums(board, h0, h1) {
  if (board.length === 5) return showdownSums(board, h0, h1);
  let num = 0, den = 0;
  for (let c = 0; c < 52; c++) {
    if (board.includes(c)) continue;
    const [a, b] = sums(board.concat([c]), h0, h1);
    num += a; den += b;
  }
  return [num, den];
}

/**
 * weights0/1: Float32Array(1326) range weights (reach). For every card that can come
 * next on `board` (3 or 4 cards), player 0's equity: [{ c, eq }].
 */
export function equityByCard(board, weights0, weights1) {
  const out = [];
  for (let c = 0; c < 52; c++) {
    if (board.includes(c)) continue;
    const b = board.concat([c]);
    const h0 = handsOf(weights0, b), h1 = handsOf(weights1, b);
    const [num, den] = sums(b, h0, h1);
    out.push({ c, eq: den > 0 ? num / den : NaN });
  }
  return out;
}
