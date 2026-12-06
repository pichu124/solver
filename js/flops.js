// The 22,100 flops collapse to 1,755 strategically distinct flops under suit
// permutation. This module enumerates them, classifies their texture, and
// orders them so that any prefix of the order is a representative subset.

import { RANKS, SUITS } from './cards.js';

const PERMS = (() => {
  const out = [];
  const rec = (cur, left) => {
    if (!left.length) { out.push(cur); return; }
    left.forEach((x, i) => rec(cur.concat([x]), left.slice(0, i).concat(left.slice(i + 1))));
  };
  rec([], [0, 1, 2, 3]);
  return out;
})();

const encode = (cards) => cards[0] * 2704 + cards[1] * 52 + cards[2];

/** Canonical representative of a flop (cards sorted high to low, suits normalized). */
export function canonicalFlop(cards) {
  let best = null, bestCode = -1;
  for (const perm of PERMS) {
    const m = cards.map((c) => (c & ~3) | perm[c & 3]).sort((a, b) => b - a);
    const code = encode(m);
    if (code > bestCode) { bestCode = code; best = m; }
  }
  return best;
}

export const flopCode = (cards) => cards.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join('');

/** Texture of a flop: suit pattern, pairing, high card, connectedness. */
export function texture(cards) {
  const ranks = cards.map((c) => c >> 2).sort((a, b) => b - a);
  const suits = new Set(cards.map((c) => c & 3)).size;
  const distinct = new Set(ranks).size;
  const suit = suits === 1 ? 'monotone' : suits === 2 ? 'twotone' : 'rainbow';
  const pair = distinct === 3 ? 'unpaired' : distinct === 2 ? 'paired' : 'trips';
  // Connected: three distinct ranks within a 5-rank window (straight possible), counting A as low too.
  let connected = false;
  if (distinct === 3) {
    const span = ranks[0] - ranks[2];
    const wheel = ranks[0] === 12 && ranks[1] <= 3 ? ranks[1] + 1 : 99;
    connected = span <= 4 || wheel <= 4;
  }
  const hi = ranks[0];
  const high = hi === 12 ? 'A' : hi === 11 ? 'K' : hi === 10 ? 'Q' : hi >= 8 ? 'JT' : 'low';
  return { suit, pair, high, connected };
}

/** All 1,755 canonical flops with the number of raw flops each represents. */
export function allFlops() {
  const map = new Map();
  for (let a = 0; a < 52; a++) {
    for (let b = a + 1; b < 52; b++) {
      for (let c = b + 1; c < 52; c++) {
        const canon = canonicalFlop([a, b, c]);
        const code = flopCode(canon);
        const e = map.get(code);
        if (e) e.weight++;
        else map.set(code, { code, cards: canon, weight: 1 });
      }
    }
  }
  return Array.from(map.values());
}

function vanDerCorputOrder(n) {
  // Indices 0..n-1 ordered so that every prefix is spread across the range.
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
  const idx = [];
  for (let i = 0; i < 1 << bits; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    if (r < n) idx.push(r);
  }
  return idx;
}

/**
 * All canonical flops in priority order: texture groups are interleaved in
 * proportion to how often they occur (D'Hondt), and flops inside a group are
 * spread over ranks, so solving the first N flops gives a representative subset.
 */
export function orderedFlops() {
  const flops = allFlops();
  const groups = new Map();
  for (const f of flops) {
    const t = texture(f.cards);
    f.texture = t;
    const key = `${t.suit}|${t.pair}|${t.high}|${t.connected ? 'c' : 'd'}`;
    if (!groups.has(key)) groups.set(key, { key, items: [], weight: 0 });
    const g = groups.get(key);
    g.items.push(f);
    g.weight += f.weight;
  }
  const gl = Array.from(groups.values());
  for (const g of gl) {
    g.items.sort((x, y) => encode(y.cards) - encode(x.cards));
    g.items = vanDerCorputOrder(g.items.length).map((i) => g.items[i]);
    g.taken = 0;
  }
  const out = [];
  while (out.length < flops.length) {
    let best = null, bestScore = -1;
    for (const g of gl) {
      if (g.taken >= g.items.length) continue;
      const score = g.weight / (g.taken + 1);
      if (score > bestScore) { bestScore = score; best = g; }
    }
    out.push(best.items[best.taken++]);
  }
  return out;
}
