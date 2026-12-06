// Range parsing / formatting in standard notation, e.g.
// "QQ+, AKs, AQo+, T9s-65s, 22-55, AhKh, KK:0.5"

import {
  RANKS, NUM_COMBOS, COMBO_CARDS, CLASS_COMBOS, comboIndex, parseCard, className,
} from './cards.js';

function rankIdx(ch) {
  const r = RANKS.indexOf(ch.toUpperCase());
  if (r < 0) throw new Error(`Rank không hợp lệ: "${ch}"`);
  return r;
}

/** Combos (indices) of a class given ranks and type 'p' | 's' | 'o' | 'b' (both). */
function combosOf(hi, lo, type) {
  const out = [];
  for (let s1 = 0; s1 < 4; s1++) {
    for (let s2 = 0; s2 < 4; s2++) {
      if (hi === lo) {
        if (s2 <= s1) continue;
      } else {
        const suited = s1 === s2;
        if (type === 's' && !suited) continue;
        if (type === 'o' && suited) continue;
      }
      out.push(comboIndex(hi * 4 + s1, lo * 4 + s2));
    }
  }
  return out;
}

function parseClassToken(tok) {
  // Returns {hi, lo, type}
  const m = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/i.exec(tok);
  if (!m) throw new Error(`Không hiểu ký hiệu: "${tok}"`);
  let hi = rankIdx(m[1]), lo = rankIdx(m[2]);
  if (lo > hi) [hi, lo] = [lo, hi];
  const t = m[3].toLowerCase();
  if (hi === lo) {
    if (t) throw new Error(`Đôi không có s/o: "${tok}"`);
    return { hi, lo, type: 'p' };
  }
  return { hi, lo, type: t || 'b' };
}

function expandToken(tok) {
  // Specific combo, e.g. AhKh
  if (/^[2-9TJQKA][cdhs][2-9TJQKA][cdhs]$/i.test(tok)) {
    const a = parseCard(tok.slice(0, 2)), b = parseCard(tok.slice(2, 4));
    if (a < 0 || b < 0 || a === b) throw new Error(`Combo không hợp lệ: "${tok}"`);
    return [comboIndex(a, b)];
  }
  // Dash range, e.g. 22-55 or A2s-A5s or K9o-K6o
  if (tok.includes('-')) {
    const [a, b] = tok.split('-').map(parseClassToken);
    if (a.type !== b.type) throw new Error(`Khoảng không hợp lệ: "${tok}"`);
    const out = [];
    if (a.type === 'p') {
      const lo = Math.min(a.hi, b.hi), hi = Math.max(a.hi, b.hi);
      for (let r = lo; r <= hi; r++) out.push(...combosOf(r, r, 'p'));
    } else {
      if (a.hi !== b.hi) throw new Error(`Khoảng phải cùng lá cao: "${tok}"`);
      const lo = Math.min(a.lo, b.lo), hi = Math.max(a.lo, b.lo);
      for (let r = lo; r <= hi; r++) out.push(...combosOf(a.hi, r, a.type));
    }
    return out;
  }
  // Plus, e.g. TT+ or A9s+
  if (tok.endsWith('+')) {
    const c = parseClassToken(tok.slice(0, -1));
    const out = [];
    if (c.type === 'p') {
      for (let r = c.hi; r <= 12; r++) out.push(...combosOf(r, r, 'p'));
    } else {
      for (let r = c.lo; r < c.hi; r++) out.push(...combosOf(c.hi, r, c.type));
    }
    return out;
  }
  const c = parseClassToken(tok);
  return combosOf(c.hi, c.lo, c.type);
}

/** Parse a range string into Float32Array(1326) of weights in [0, 1]. */
export function parseRange(str) {
  const weights = new Float32Array(NUM_COMBOS);
  const tokens = String(str).split(/[,\s]+/).map((t) => t.trim()).filter(Boolean);
  for (const raw of tokens) {
    let tok = raw, w = 1;
    const colon = raw.indexOf(':');
    if (colon >= 0) {
      tok = raw.slice(0, colon);
      w = parseFloat(raw.slice(colon + 1));
      if (!Number.isFinite(w) || w < 0) throw new Error(`Trọng số không hợp lệ: "${raw}"`);
      if (w > 1) w /= 100; // allow percentages like AA:50
      if (w > 1) throw new Error(`Trọng số không hợp lệ: "${raw}"`);
    }
    for (const idx of expandToken(tok)) weights[idx] = w;
  }
  return weights;
}

function fmtW(w) {
  if (Math.abs(w - 1) < 1e-6) return '';
  return ':' + (Math.round(w * 1000) / 1000).toString();
}

/** Format weights into compact range notation. */
export function formatRange(weights) {
  const parts = [];
  // Per class: uniform weight or mixed
  const classW = new Array(169).fill(null);
  const mixed = [];
  for (let cls = 0; cls < 169; cls++) {
    const combos = CLASS_COMBOS[cls];
    const w0 = weights[combos[0]];
    if (combos.every((i) => Math.abs(weights[i] - w0) < 1e-6)) classW[cls] = w0;
    else mixed.push(cls);
  }
  const clsIdx = (hi, lo, suited) => {
    const r = 12 - hi, c = 12 - lo;
    return hi === lo ? r * 13 + c : suited ? r * 13 + c : c * 13 + r;
  };
  const runs = (items, emit) => {
    // items: array of {key, w} in order; group consecutive equal non-zero weights
    let i = 0;
    while (i < items.length) {
      const w = items[i].w;
      if (w === null || w <= 0) { i++; continue; }
      let j = i;
      while (j + 1 < items.length && items[j + 1].w !== null && Math.abs(items[j + 1].w - w) < 1e-6) j++;
      emit(items[i].key, items[j].key, w, i === 0);
      i = j + 1;
    }
  };
  // Pairs: from AA down to 22
  const pairs = [];
  for (let r = 12; r >= 0; r--) pairs.push({ key: r, w: classW[clsIdx(r, r)] });
  runs(pairs, (a, b, w, fromTop) => {
    const A = RANKS[a] + RANKS[a], B = RANKS[b] + RANKS[b];
    if (a === b) parts.push(A + fmtW(w));
    else if (fromTop) parts.push(B + '+' + fmtW(w));
    else parts.push(B + '-' + A + fmtW(w));
  });
  for (const suited of [true, false]) {
    const t = suited ? 's' : 'o';
    for (let hi = 12; hi >= 1; hi--) {
      const items = [];
      for (let lo = hi - 1; lo >= 0; lo--) items.push({ key: lo, w: classW[clsIdx(hi, lo, suited)] });
      runs(items, (a, b, w, fromTop) => {
        const H = RANKS[hi];
        if (a === b) parts.push(H + RANKS[a] + t + fmtW(w));
        else if (fromTop) parts.push(H + RANKS[b] + t + '+' + fmtW(w));
        else parts.push(H + RANKS[a] + t + '-' + H + RANKS[b] + t + fmtW(w));
      });
    }
  }
  for (const cls of mixed) {
    for (const i of CLASS_COMBOS[cls]) {
      if (weights[i] > 0) {
        const a = COMBO_CARDS[i * 2], b = COMBO_CARDS[i * 2 + 1];
        parts.push(RANKS[a >> 2] + 'cdhs'[a & 3] + RANKS[b >> 2] + 'cdhs'[b & 3] + fmtW(weights[i]));
      }
    }
  }
  return parts.join(', ');
}

export function countCombos(weights) {
  let s = 0;
  for (let i = 0; i < NUM_COMBOS; i++) s += weights[i];
  return s;
}

export { className };

// Illustrative ranges for 100bb cash games (simplified, not exact charts).
export const PRESETS = {
  'BTN open (~45%)': '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o',
  'CO open (~28%)': '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, A8o+, KTo+, QTo+, JTo',
  'BB call vs BTN': '22-TT, A2s-AJs, K2s-KQs, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o-AJo, K7o-KQo, Q9o+, J9o+, T8o+, 98o, 87o',
  'BB call vs CO': '22-TT, A2s-AJs, K5s-KQs, Q7s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A7o-AJo, KTo-KQo, QTo+, JTo',
  '3-bet (~8%)': 'TT+, AQs+, AKo, A5s-A4s, KJs+, QJs, JTs, 76s, 65s',
  'Call 3-bet': '22-JJ, AJs-AQs, ATs, KQs, KJs, QJs, JTs, T9s, 98s, 87s, AQo, AJo, KQo',
  'Polar (nuts + air)': 'AA, KK, 76s, 65s, 54s',
  'Bluff-catcher': 'QQ, JJ, TT',
};
