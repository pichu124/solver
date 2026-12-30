// Preflop decision of each player in a library scenario, as action frequencies per hand
// class, pieced together from the scenarios' continuing ranges.
//
// Each scenario stores only the two ranges that reach the flop. The decision a player made
// to get there is rebuilt from the related scenarios at the same stack depth, e.g. HJ facing
// a UTG open: call = HJ's range in SRP UTG–HJ, 3-bet = HJ's range in 3-bet HJ vs UTG, fold =
// the rest. An action no scenario covers (a 4-bet the library has no pot for) is "unknown".
import { SCENARIOS } from './scenarios.js';
import { parseRange } from './range.js';
import { CLASS_COMBOS } from './cards.js';

export const ACTION_COLORS = {
  raise: '#d9503c', limp: '#e8a33b', call: '#3fb68b', check: '#3fb68b', fold: '#4a8fd6', unknown: '#5d6b78',
};

// Spots with the ranges of the raked preflop solve ("-rk") form a set of their own: their
// decisions are pieced together from each other, never from the hand-entered ranges.
const depthOf = (id) => { const p = id.split('-'); return p[4] === 'rk' ? `${p[3]}-rk` : p[3]; };
const keyOf = (id) => [...id.split('-').slice(0, 3), depthOf(id)].join('-');

const byKey = new Map();
for (const sc of SCENARIOS) {
  // Other variants (more sizes, deeper trees) share their base spot's ranges.
  if (keyOf(sc.id) === sc.id) byKey.set(sc.id, sc);
}
const get = (kind, a, b, depth) => byKey.get(`${kind}-${a}-${b}-${depth}`.toLowerCase()) || null;

const cache = new Map();
/** 169 class frequencies (0..1) of a range string. */
function classes(range) {
  let cw = cache.get(range);
  if (!cw) {
    const w = parseRange(range);
    cw = new Float32Array(169);
    for (let c = 0; c < 169; c++) {
      let s = 0;
      for (const i of CLASS_COMBOS[c]) s += w[i];
      cw[c] = s / CLASS_COMBOS[c].length;
    }
    cache.set(range, cw);
  }
  return cw;
}

/** The range of the player at `pos` in scenario `sc` (labels start with the seat name). */
function rangeOf(sc, pos) {
  if (!sc) return null;
  const P = pos.toUpperCase();
  if (sc.oop.label.startsWith(P)) return classes(sc.oop.range);
  if (sc.ip.label.startsWith(P)) return classes(sc.ip.range);
  return null;
}

/** First-in range of `pos` (its range in any SRP spot it opened at this depth). */
function openRange(pos, depth) {
  for (const sc of byKey.values()) {
    const p = sc.id.split('-');
    if (p[0] === 'srp' && p[1] === pos && depthOf(sc.id) === depth) return rangeOf(sc, pos);
  }
  return null;
}

/**
 * Build a node: `reach` is how much of each class gets to the decision (null = all hands),
 * `acts` the known actions in order ([key, label, class freqs]), `rest` the key and label
 * of what is left over (fold, or unknown when an action the data lacks could be in it).
 */
function node(title, reach, acts, rest) {
  const actions = acts.filter((a) => a[2]).map(([key, label, cw]) => ({ key, label, cw: Float32Array.from(cw), src: cw }));
  const left = new Float32Array(169);
  let clipped = 0;
  for (let c = 0; c < 169; c++) {
    const r = reach ? reach[c] : 1;
    let s = 0;
    for (const a of actions) s += a.cw[c];
    if (s > r + 1e-3) { // ranges that overlap more than the hand reaches: scale them down
      clipped++;
      for (const a of actions) a.cw[c] *= s > 0 ? r / s : 0;
      s = r;
    }
    left[c] = Math.max(0, r - s);
  }
  if (left.some((x) => x > 1e-3)) actions.push({ key: rest[0], label: rest[1], cw: left, src: null });
  return { title, reach, actions, clipped };
}

/**
 * The preflop decision behind the range of the player at `pos` (a seat such as 'BTN') in
 * scenario `id`, or null when it cannot be rebuilt: `{ title, reach, actions, clipped }`,
 * each action `{ key, label, cw, on }` where `on` marks the action that leads to this spot.
 */
export function preflopNode(id, pos) {
  const n = buildNode(id, pos);
  if (!n) return null;
  const own = rangeOf(byKey.get(keyOf(id)), pos.toLowerCase());
  for (const a of n.actions) { a.on = a.src === own; delete a.src; }
  return n;
}

function buildNode(id, pos) {
  const [kind, a, b] = id.split('-');
  const depth = depthOf(id);
  const P = pos.toLowerCase();
  const sc = byKey.get([kind, a, b, depth].join('-'));
  if (!sc) return null;
  const own = rangeOf(sc, P);
  const UP = (s) => s.toUpperCase();
  // Games with an ante also have all-in raises (and SB limps) that no scenario covers.
  const ante = depth.endsWith('a');
  const jams = ante && parseFloat(depth) <= 20;

  // A player's first decision: open (SB may also limp) — or face an open from `opener`.
  const firstIn = () => {
    const raise = kind === 'srp' && a === P ? own : openRange(P, depth);
    const limp = P === 'sb' ? rangeOf(get('limp', 'sb', 'bb', depth), 'sb') : null;
    return node(`${UP(P)} mở đầu tiên`, null, [['raise', 'Raise', raise], ['limp', 'Limp', limp]],
      ante && (P === 'sb' || jams) ? ['unknown', P === 'sb' ? 'Limp / all-in / fold' : 'Fold / all-in'] : ['fold', 'Fold']);
  };
  const vsOpen = (opener) => {
    const call = rangeOf(get('srp', opener, P, depth), P);
    const threeBet = rangeOf(get('3bet', P, opener, depth), P);
    const missing = !call || !threeBet;
    return node(`${UP(P)} trước lượt mở của ${UP(opener)}`, null,
      [['raise', '3-bet', threeBet], ['call', 'Call', call]],
      missing ? ['unknown', `Fold / ${!call ? 'call' : '3-bet'} (không có dữ liệu)`]
        : ante ? ['unknown', 'Fold / all-in'] : ['fold', 'Fold']);
  };
  const vs3bet = (threeBettor) => {
    const reach = openRange(P, depth);
    const call = rangeOf(get('3bet', threeBettor, P, depth), P);
    const fourBet = rangeOf(get('4bet', P, threeBettor, depth), P);
    return node(`${UP(P)} mở, gặp 3-bet của ${UP(threeBettor)}`, reach,
      [['raise', '4-bet', fourBet], ['call', 'Call', call]],
      fourBet ? ['fold', 'Fold'] : ['unknown', 'Fold / 4-bet (không có dữ liệu)']);
  };

  if (kind === 'srp') return P === a ? firstIn() : vsOpen(a);
  if (kind === '3bet') return P === b ? vs3bet(a) : vsOpen(b); // 3bet-<3-bettor>-<opener>
  if (kind === '4bet') {
    if (P === a) return vs3bet(b);
    // The 3-bettor facing the 4-bet: what reached it is its 3-bet range.
    const reach = rangeOf(get('3bet', P, a, depth), P);
    return node(`${UP(P)} 3-bet, gặp 4-bet của ${UP(a)}`, reach,
      [['call', 'Call', own]], ['unknown', 'Fold / 5-bet (không có dữ liệu)']);
  }
  // Squeeze (sqz-<squeezer>-<opener>) and cold 4-bet (c4b-<4-bettor>-<3-bettor>) pots:
  // only the ranges that reach the flop are known, the rest of each decision is not.
  if (kind === 'sqz') {
    if (P === a) return node(`${UP(P)} trước lượt mở của ${UP(b)} và một người call`, null,
      [['raise', 'Squeeze', own]], ['unknown', 'Fold / call (không có dữ liệu)']);
    return node(`${UP(P)} mở, gặp squeeze của ${UP(a)}`, openRange(P, depth),
      [['call', 'Call', own]], ['unknown', 'Fold / 4-bet (không có dữ liệu)']);
  }
  if (kind === 'c4b') {
    if (P === a) return node(`${UP(P)} trước một lượt mở và 3-bet của ${UP(b)}`, null,
      [['raise', 'Cold 4-bet', own]], ['unknown', 'Fold / call (không có dữ liệu)']);
    return node(`${UP(P)} 3-bet, gặp cold 4-bet của ${UP(a)}`, null,
      [['call', 'Call', own]], ['unknown', 'Fold / 5-bet (không có dữ liệu)']);
  }
  if (kind === 'limp' || kind === 'iso') {
    if (P === 'sb' && kind === 'limp') return firstIn();
    if (P === 'bb') {
      const raise = rangeOf(get('iso', 'bb', 'sb', depth), 'bb');
      const check = rangeOf(get('limp', 'sb', 'bb', depth), 'bb');
      return node('BB trước lượt limp của SB', null,
        [['raise', 'Raise', raise], ['check', 'Check', check]],
        raise ? ['unknown', 'Khác'] : ['unknown', 'Raise (không có dữ liệu)']);
    }
    const reach = rangeOf(get('limp', 'sb', 'bb', depth), 'sb');
    return node('SB limp, gặp raise của BB', reach, [['call', 'Call', own]], ['unknown', 'Fold / re-raise (không có dữ liệu)']);
  }
  return null;
}
