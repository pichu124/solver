// Quick lookup in the library: the user's seat, the opponent's seat, the pot type and a
// real board (3–5 cards with their own suits) lead to a solved spot and flop.
import { canonicalFlop } from './flops.js';
import { scenarioSpot } from './scenarios.js';

/** Pot types of the lookup form, with the scenario kind each stands for. */
export const LOOKUP_KINDS = [
  { k: 'srp', label: 'SRP' },
  { k: '3bet', label: '3-bet' },
  { k: 'sqz', label: 'Squeeze' },
  { k: '4bet', label: '4-bet' },
  { k: 'c4b', label: 'Cold 4-bet' },
  { k: 'limp', label: 'Limp, BB check' },
  { k: 'iso', label: 'Limp, BB raise' },
];

/** Lookup fields of a scenario id: kind, depth, the two seats, variant flag (more flop sizes or two raises). */
export function lookupOf(id) {
  const p = id.split('-');
  const s = scenarioSpot(id);
  return { id, kind: s.kind, depth: p[3] || '100', sz: !!p[4], seats: [s.opener, s.other] };
}

/**
 * The spot id for `hero` against `villain` in a pot of `kind` at `depth`, from `ids`
 * (standard bet sizes preferred over the multi-size variant), or null.
 */
export function findSpot(ids, { kind, depth, hero, villain }) {
  const hits = ids.map(lookupOf).filter((x) => x.kind === kind && x.depth === String(depth)
    && x.seats.includes(hero) && x.seats.includes(villain) && hero !== villain);
  if (!hits.length) return null;
  return (hits.find((x) => !x.sz) || hits[0]).id;
}

/**
 * Suit maps between a real flop and its canonical library flop: `toLib[s]` is the library
 * suit of the user's suit s, `toUser` the inverse. Both are permutations of 0..3.
 */
export function suitMaps(flop) {
  const canon = canonicalFlop(flop);
  const key = canon.join(',');
  const perms = [];
  const rec = (cur, left) => {
    if (!left.length) { perms.push(cur); return; }
    left.forEach((x, i) => rec(cur.concat([x]), left.slice(0, i).concat(left.slice(i + 1))));
  };
  rec([], [0, 1, 2, 3]);
  for (const perm of perms) {
    const m = flop.map((c) => (c & ~3) | perm[c & 3]).sort((a, b) => b - a);
    if (m.join(',') === key) {
      const toUser = [0, 0, 0, 0];
      perm.forEach((t, s) => { toUser[t] = s; });
      return { canon, toLib: perm, toUser };
    }
  }
  throw new Error('internal: no suit map');
}

/** A card with its suit mapped through `m` (a suit permutation). */
export const mapCard = (c, m) => (c & ~3) | m[c & 3];
