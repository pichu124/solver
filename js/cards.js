// Card utilities and a 5–7 card hand evaluator.
// A card is an integer 0..51: card = rank * 4 + suit,
// rank 0 = '2' ... 12 = 'A', suit 0 = c, 1 = d, 2 = h, 3 = s.

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const NUM_COMBOS = 1326;

export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;

export function cardToString(c) {
  return RANKS[c >> 2] + SUITS[c & 3];
}

export function parseCard(str) {
  if (typeof str !== 'string' || str.length !== 2) return -1;
  const r = RANKS.indexOf(str[0].toUpperCase());
  const s = SUITS.indexOf(str[1].toLowerCase());
  if (r < 0 || s < 0) return -1;
  return r * 4 + s;
}

/** Parse a board string like "Qs Jh 2h" or "QsJh2h". Throws on invalid input. */
export function parseBoard(str) {
  const clean = String(str).replace(/[\s,]+/g, '');
  if (clean.length % 2 !== 0) throw new Error(`Board không hợp lệ: "${str}"`);
  const cards = [];
  for (let i = 0; i < clean.length; i += 2) {
    const c = parseCard(clean.slice(i, i + 2));
    if (c < 0) throw new Error(`Lá bài không hợp lệ: "${clean.slice(i, i + 2)}"`);
    if (cards.includes(c)) throw new Error(`Lá bài bị lặp: "${cardToString(c)}"`);
    cards.push(c);
  }
  return cards;
}

// ---- Combos -------------------------------------------------------------
// A combo (two distinct cards a > b) has index a*(a-1)/2 + b in 0..1325.

export function comboIndex(c1, c2) {
  const a = c1 > c2 ? c1 : c2;
  const b = c1 > c2 ? c2 : c1;
  return (a * (a - 1)) / 2 + b;
}

export const COMBO_CARDS = (() => {
  const arr = new Uint8Array(NUM_COMBOS * 2);
  for (let a = 1; a < 52; a++) {
    for (let b = 0; b < a; b++) {
      const i = comboIndex(a, b);
      arr[i * 2] = a;
      arr[i * 2 + 1] = b;
    }
  }
  return arr;
})();

export function comboToString(idx) {
  const a = COMBO_CARDS[idx * 2];
  const b = COMBO_CARDS[idx * 2 + 1];
  // Higher rank first; for pairs higher suit first.
  return cardToString(a) + cardToString(b);
}

// ---- 13x13 hand classes -------------------------------------------------
// Grid row/col 0 = Ace ... 12 = Deuce. row == col: pair; row < col: suited
// (row is the higher rank); row > col: offsuit (col is the higher rank).

export function classOfCombo(idx) {
  const a = COMBO_CARDS[idx * 2];
  const b = COMBO_CARDS[idx * 2 + 1];
  const ra = a >> 2, rb = b >> 2;
  const hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const suited = (a & 3) === (b & 3);
  const r = 12 - hi, c = 12 - lo;
  if (hi === lo) return r * 13 + c;
  return suited ? r * 13 + c : c * 13 + r;
}

export function className(cls) {
  const row = Math.floor(cls / 13), col = cls % 13;
  if (row === col) return RANKS[12 - row] + RANKS[12 - col];
  if (row < col) return RANKS[12 - row] + RANKS[12 - col] + 's';
  return RANKS[12 - col] + RANKS[12 - row] + 'o';
}

/** For each of the 169 classes, the list of combo indices in it. */
export const CLASS_COMBOS = (() => {
  const lists = Array.from({ length: 169 }, () => []);
  for (let i = 0; i < NUM_COMBOS; i++) lists[classOfCombo(i)].push(i);
  return lists;
})();

// ---- Hand evaluator -----------------------------------------------------
// Returns an integer; higher means a stronger hand. Category in bits 20+,
// kickers packed 4 bits each below.

const HIGH = 0, PAIR = 1, TWO_PAIR = 2, TRIPS = 3, STRAIGHT = 4, FLUSH = 5,
  FULL_HOUSE = 6, QUADS = 7, STRAIGHT_FLUSH = 8;

export const CATEGORY_NAMES = [
  'Mậu thầu', 'Đôi', 'Thú', 'Sám', 'Sảnh', 'Thùng', 'Cù lũ', 'Tứ quý', 'Thùng phá sảnh',
];

function straightHigh(mask) {
  // bit 0 = ace-low, bit r+1 = rank r
  const m = (mask << 1) | ((mask >> 12) & 1);
  for (let hi = 13; hi >= 4; hi--) {
    if (((m >> (hi - 4)) & 0x1f) === 0x1f) return hi - 1;
  }
  return -1;
}

function topBits(mask, n) {
  let v = 0, k = 0;
  for (let r = 12; r >= 0 && k < n; r--) {
    if (mask & (1 << r)) { v = (v << 4) | r; k++; }
  }
  return v;
}

const counts = new Uint8Array(13);
const suitMasks = new Int32Array(4);
const suitCounts = new Uint8Array(4);

export function evaluate(cards, n = cards.length) {
  counts.fill(0);
  suitMasks.fill(0);
  suitCounts.fill(0);
  let rankMask = 0;
  for (let i = 0; i < n; i++) {
    const c = cards[i];
    const r = c >> 2, s = c & 3;
    counts[r]++;
    suitMasks[s] |= 1 << r;
    suitCounts[s]++;
    rankMask |= 1 << r;
  }

  let flushSuit = -1;
  for (let s = 0; s < 4; s++) if (suitCounts[s] >= 5) flushSuit = s;
  if (flushSuit >= 0) {
    const sf = straightHigh(suitMasks[flushSuit]);
    if (sf >= 0) return (STRAIGHT_FLUSH << 20) | sf;
  }

  let quad = -1, trip1 = -1, trip2 = -1, pair1 = -1, pair2 = -1, pair3 = -1;
  for (let r = 12; r >= 0; r--) {
    const k = counts[r];
    if (k === 4) quad = r;
    else if (k === 3) { if (trip1 < 0) trip1 = r; else if (trip2 < 0) trip2 = r; }
    else if (k === 2) {
      if (pair1 < 0) pair1 = r; else if (pair2 < 0) pair2 = r; else if (pair3 < 0) pair3 = r;
    }
  }

  if (quad >= 0) {
    return (QUADS << 20) | (quad << 4) | topBits(rankMask & ~(1 << quad), 1);
  }
  if (trip1 >= 0 && (trip2 >= 0 || pair1 >= 0)) {
    const p = Math.max(trip2, pair1);
    return (FULL_HOUSE << 20) | (trip1 << 4) | p;
  }
  if (flushSuit >= 0) return (FLUSH << 20) | topBits(suitMasks[flushSuit], 5);
  const st = straightHigh(rankMask);
  if (st >= 0) return (STRAIGHT << 20) | st;
  if (trip1 >= 0) {
    return (TRIPS << 20) | (trip1 << 8) | topBits(rankMask & ~(1 << trip1), 2);
  }
  if (pair1 >= 0 && pair2 >= 0) {
    const kick = topBits(rankMask & ~(1 << pair1) & ~(1 << pair2), 1);
    return (TWO_PAIR << 20) | (pair1 << 8) | (pair2 << 4) | kick;
  }
  if (pair1 >= 0) {
    return (PAIR << 20) | (pair1 << 12) | topBits(rankMask & ~(1 << pair1), 3);
  }
  return (HIGH << 20) | topBits(rankMask, 5);
}

export const categoryOf = (strength) => strength >> 20;
