// Hand categories on a board, as players think about them: set, top pair, flush draw…
// Used by the range breakdown panel and the trainer.
import { evaluate, categoryOf } from './cards.js';

export const MADE = [
  { key: 'quads', label: 'Tứ quý / TPS' },
  { key: 'fh', label: 'Cù lũ' },
  { key: 'flush', label: 'Thùng' },
  { key: 'straight', label: 'Sảnh' },
  { key: 'set', label: 'Set' },
  { key: 'trips', label: 'Sám (trips)' },
  { key: 'twopair', label: 'Hai đôi' },
  { key: 'overpair', label: 'Overpair' },
  { key: 'toppair', label: 'Top pair' },
  { key: 'midpair', label: 'Đôi giữa' },
  { key: 'weakpair', label: 'Đôi nhỏ' },
  { key: 'ahigh', label: 'Mậu thầu A' },
  { key: 'nothing', label: 'Không có gì' },
];
export const DRAWS = [
  { key: 'fd', label: 'Draw thùng' },
  { key: 'oesd', label: 'Draw sảnh 2 đầu' },
  { key: 'gutshot', label: 'Gutshot' },
  { key: 'overcards', label: 'Hai lá overcard' },
];
export const MADE_INDEX = Object.fromEntries(MADE.map((m, i) => [m.key, i]));
export const DRAW_INDEX = Object.fromEntries(DRAWS.map((m, i) => [m.key, i]));

function straightHigh(mask) {
  const m = (mask << 1) | ((mask >> 12) & 1);
  for (let hi = 13; hi >= 4; hi--) if (((m >> (hi - 4)) & 0x1f) === 0x1f) return hi - 1;
  return -1;
}

const buf = new Int32Array(7);

/** { made: index into MADE, draws: [indices into DRAWS] } for hole cards c1, c2. */
export function classifyHand(c1, c2, board) {
  const n = board.length;
  for (let i = 0; i < n; i++) buf[i] = board[i];
  buf[n] = c1; buf[n + 1] = c2;
  const str = evaluate(buf, n + 2);
  const cat = categoryOf(str);
  const h1 = c1 >> 2, h2 = c2 >> 2;
  const bCount = new Uint8Array(13);
  let bMask = 0;
  for (const c of board) { bCount[c >> 2]++; bMask |= 1 << (c >> 2); }
  const bRanks = [];
  for (let r = 12; r >= 0; r--) if (bCount[r]) bRanks.push(r);
  const top = bRanks[0], second = bRanks.length > 1 ? bRanks[1] : -1;
  const playsBoard = n === 5 && evaluate(board, 5) === str;

  const pairLevel = (r) => {
    if (r > top) return MADE_INDEX.overpair;
    if (r === top) return MADE_INDEX.toppair;
    if (r >= second) return MADE_INDEX.midpair; // second pair, or a pocket pair between top and second
    return MADE_INDEX.weakpair;
  };
  const noPair = () => (h1 === 12 || h2 === 12 ? MADE_INDEX.ahigh : MADE_INDEX.nothing);

  let made;
  if (playsBoard) made = noPair();
  else if (cat >= 7) made = MADE_INDEX.quads;
  else if (cat === 6) made = MADE_INDEX.fh;
  else if (cat === 5) made = MADE_INDEX.flush;
  else if (cat === 4) made = MADE_INDEX.straight;
  else if (cat === 3) {
    if (h1 === h2 && bCount[h1]) made = MADE_INDEX.set;
    else if (bCount[h1] || bCount[h2]) made = MADE_INDEX.trips;
    else made = noPair();
  } else if (cat >= 1) {
    if (h1 === h2) made = pairLevel(h1);
    else if (bCount[h1] && bCount[h2]) made = MADE_INDEX.twopair;
    else if (bCount[h1]) made = pairLevel(h1);
    else if (bCount[h2]) made = pairLevel(h2);
    else made = noPair();
  } else made = noPair();

  const draws = [];
  if (n < 5 && made > MADE_INDEX.straight) {
    // Flush draw: four of a suit with at least one hole card in it.
    const sc = [0, 0, 0, 0];
    for (let i = 0; i < n + 2; i++) sc[buf[i] & 3]++;
    for (let s = 0; s < 4; s++) {
      if (sc[s] === 4 && ((c1 & 3) === s || (c2 & 3) === s)) { draws.push(DRAW_INDEX.fd); break; }
    }
    // Straight draws: ranks that would complete a straight using a hole card.
    const all = bMask | (1 << h1) | (1 << h2);
    let outs = 0;
    for (let r = 0; r < 13; r++) {
      if (all & (1 << r)) continue;
      const st = straightHigh(all | (1 << r));
      if (st >= 0 && st > straightHigh(bMask | (1 << r))) outs++;
    }
    if (outs >= 2) draws.push(DRAW_INDEX.oesd);
    else if (outs === 1) draws.push(DRAW_INDEX.gutshot);
    if (made >= MADE_INDEX.ahigh && h1 > top && h2 > top) draws.push(DRAW_INDEX.overcards);
  }
  return { made, draws };
}

/**
 * Range breakdown: for hand list {c1, c2} (arrays), weights `reach`, optional strategy
 * (nA x n, action-major), returns rows { label, combos, share, act[] } for made hands and draws.
 */
export function rangeBreakdown(hands, reach, board, strategy = null, nA = 0) {
  const n = reach.length;
  const made = MADE.map((m) => ({ ...m, combos: 0, act: new Array(nA).fill(0) }));
  const draws = DRAWS.map((m) => ({ ...m, combos: 0, act: new Array(nA).fill(0) }));
  let total = 0;
  for (let i = 0; i < n; i++) {
    const w = reach[i];
    if (!(w > 0)) continue;
    total += w;
    const { made: m, draws: ds } = classifyHand(hands.c1[i], hands.c2[i], board);
    const add = (row) => {
      row.combos += w;
      for (let a = 0; a < nA; a++) row.act[a] += w * strategy[a * n + i];
    };
    add(made[m]);
    for (const d of ds) add(draws[d]);
  }
  const fin = (row) => ({
    ...row,
    share: total > 0 ? row.combos / total : 0,
    act: row.act.map((x) => (row.combos > 0 ? x / row.combos : 0)),
  });
  return { total, made: made.map(fin), draws: draws.map(fin) };
}
