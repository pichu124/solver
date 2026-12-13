// Vector-form Discounted CFR for three-handed postflop no-limit hold'em.
//
// With three players a terminal value for one hand i of player p sums over PAIRS of
// opponent hands (j, k): weight r_a[j] * r_b[k], counted only when i, j and k share no
// card. Doing that pair by pair would cost n^3 per terminal. Instead the pairs are
// counted with per-card sums (inclusion–exclusion), sweeping the opponents' hands in
// order of strength, which costs about n per terminal like the heads-up solver:
//
//   pairs(j, k) avoiding i's cards and each other
//     = A' * B'  -  (pairs sharing one card)  +  (pairs holding the same two cards)
//
// A' and B' (opponent weight avoiding i's cards) and the same-combo term are exact. The
// shared-card term is exact to first order: it drops pairs sharing a card c when one hand
// also holds one of i's cards, but keeps the rarer pairs where BOTH hands do. On real
// ranges that leaves an error of about 0.05% of the pair weight, almost the same for every
// hand (spread ~0.02%; see test/solver3.test.js).
//
// A player who folds keeps his range: his hand still blocks cards for the others.
// CFR with three players has no Nash-equilibrium guarantee; "exploitability" below is
// the average gain a player could make by best-responding (NashConv / 3).

import { NUM_COMBOS, COMBO_CARDS, evaluate } from './cards.js';
import { buildTree3, ACTION, CHANCE, FOLD, SHOWDOWN, NP } from './tree3.js';

const DCFR_ALPHA = 1.5;
const DCFR_BETA = 0.5;
const DCFR_GAMMA = 3;

function buildHands(weights, board) {
  const idx = [];
  for (let i = 0; i < NUM_COMBOS; i++) {
    if (!(weights[i] > 0)) continue;
    const a = COMBO_CARDS[i * 2], b = COMBO_CARDS[i * 2 + 1];
    if (board.includes(a) || board.includes(b)) continue;
    idx.push(i);
  }
  const n = idx.length;
  const combo = Int16Array.from(idx);
  const c1 = new Uint8Array(n), c2 = new Uint8Array(n), w = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    c1[k] = COMBO_CARDS[idx[k] * 2];
    c2[k] = COMBO_CARDS[idx[k] * 2 + 1];
    w[k] = weights[idx[k]];
  }
  return { n, combo, c1, c2, w };
}

/**
 * Weight of opponent-hand pairs (one from set A, one from set B) compatible with a hand.
 * Hands are added and queried in batches so that no call returns a float (V8 would box it).
 */
export class PairAcc {
  constructor() {
    this.sc = new Float64Array(4); // WA, WB, S (pairs sharing a card), Q (pairs with the same combo)
    this.WAc = new Float64Array(52);
    this.WBc = new Float64Array(52);
    this.Qc = new Float64Array(52);
    // F[x] = sum over cards c of PA[c][x] * WB[c] + WA[c] * PB[c][x] (first-order correction).
    this.F = new Float64Array(52);
    this.RA = new Float64Array(NUM_COMBOS);
    this.RB = new Float64Array(NUM_COMBOS);
    // Hands added so far that hold each card: the other card and the weight, per side.
    this.adjC = [new Uint8Array(52 * 52), new Uint8Array(52 * 52)];
    this.adjW = [new Float64Array(52 * 52), new Float64Array(52 * 52)];
    this.adjN = [new Int32Array(52), new Int32Array(52)];
    this.touched = new Int32Array(NUM_COMBOS * 2);
    this.nTouched = 0;
  }

  reset() {
    this.sc.fill(0);
    this.WAc.fill(0); this.WBc.fill(0); this.Qc.fill(0); this.F.fill(0);
    this.adjN[0].fill(0); this.adjN[1].fill(0);
    const t = this.touched, RA = this.RA, RB = this.RB;
    for (let i = 0; i < this.nTouched; i++) { RA[t[i]] = 0; RB[t[i]] = 0; }
    this.nTouched = 0;
  }

  /**
   * Add hands of a player to side 0 (A) or 1 (B): hands idx[j] for j in [from, to), or
   * hands 0..to-1 when idx is null, with weights r[hand].
   */
  add(side, h, idx, from, to, r) {
    const sc = this.sc, Qc = this.Qc, F = this.F, t = this.touched;
    const Wm = side === 0 ? this.WAc : this.WBc, Wo = side === 0 ? this.WBc : this.WAc;
    const Rm = side === 0 ? this.RA : this.RB, Ro = side === 0 ? this.RB : this.RA;
    const mC = this.adjC[side], mW = this.adjW[side], mN = this.adjN[side];
    const oC = this.adjC[1 - side], oW = this.adjW[1 - side], oN = this.adjN[1 - side];
    const c1 = h.c1, c2 = h.c2, combo = h.combo;
    let W = 0, S = 0, Q = 0;
    for (let j = from; j < to; j++) {
      const k = idx ? idx[j] : j;
      const w = r[k];
      if (w === 0) continue;
      const x = c1[k], y = c2[k], cid = combo[k];
      S += w * (Wo[x] + Wo[y]);
      const ro = Ro[cid];
      if (ro !== 0) { const q = w * ro; Q += q; Qc[x] += q; Qc[y] += q; }
      // The pair weight P[x][y] of this side grows: F[y] += w * Wo[x], F[x] += w * Wo[y].
      F[y] += w * Wo[x]; F[x] += w * Wo[y];
      // This side's card weights W[x], W[y] grow: F[z] += w * P_other[x][z] for the other side's hands {x, z}.
      for (let e = x * 52, end = e + oN[x]; e < end; e++) F[oC[e]] += w * oW[e];
      for (let e = y * 52, end = e + oN[y]; e < end; e++) F[oC[e]] += w * oW[e];
      let e = x * 52 + mN[x]++; mC[e] = y; mW[e] = w;
      e = y * 52 + mN[y]++; mC[e] = x; mW[e] = w;
      W += w; Wm[x] += w; Wm[y] += w;
      if (Rm[cid] === 0 && ro === 0) t[this.nTouched++] = cid;
      Rm[cid] += w;
    }
    sc[side] += W; sc[2] += S; sc[3] += Q;
  }

  /** dst[j] = compatible pair weight for hand idx[j] (or j), j in [from, to). */
  query(h, idx, from, to, dst) {
    const sc = this.sc, WAc = this.WAc, WBc = this.WBc, Qc = this.Qc, F = this.F, RA = this.RA, RB = this.RB;
    const WA = sc[0], WB = sc[1], S = sc[2], Q = sc[3];
    const c1 = h.c1, c2 = h.c2, combo = h.combo;
    for (let j = from; j < to; j++) {
      const k = idx ? idx[j] : j;
      const x = c1[k], y = c2[k], cid = combo[k];
      const ra = RA[cid], rb = RB[cid];
      const a = WA - WAc[x] - WAc[y] + ra;
      const b = WB - WBc[x] - WBc[y] + rb;
      // Pairs sharing a card c other than x, y, counting only hands without x or y
      // (to first order: pairs where both hands hold x or y are left in, see the header).
      const first = F[x] + F[y] - ra * (WBc[x] + WBc[y]) - rb * (WAc[x] + WAc[y]);
      const sh = S - WAc[x] * WBc[x] - WAc[y] * WBc[y] - first;
      const q = Q - Qc[x] - Qc[y] + ra * rb;
      const v = a * b - sh + q;
      dst[j] = v > 0 ? v : 0;
    }
  }
}

function anyNonZero(arr, n) {
  for (let i = 0; i < n; i++) if (arr[i] !== 0) return true;
  return false;
}

export class Solver3 {
  /**
   * cfg: { board:number[], ranges:[Float32Array(1326) x3], startingPot, effectiveStack,
   *        sizes:[{bet, raise} x3 streets] (parsed), addAllIn, allInThreshold, maxRaises }
   * Players in postflop order: 0 first to act, 2 last.
   */
  constructor(cfg) {
    this.cfg = cfg;
    this.P0 = cfg.startingPot;
    this.board = cfg.board.slice();
    if (this.board.length < 3 || this.board.length > 5) throw new Error('Board phải có 3–5 lá');
    this.hands = cfg.ranges.map((r) => buildHands(r, this.board));
    if (this.hands.some((h) => h.n === 0)) throw new Error('Range rỗng (sau khi loại các lá trùng board)');
    this.n = this.hands.map((h) => h.n);
    this.others = [[1, 2], [0, 2], [0, 1]];
    this.oa = [1, 0, 0];
    this.ob = [2, 2, 1];
    this.cardHands = this.hands.map((h) => {
      const lists = Array.from({ length: 52 }, () => []);
      for (let k = 0; k < h.n; k++) { lists[h.c1[k]].push(k); lists[h.c2[k]].push(k); }
      return lists.map((l) => Int32Array.from(l));
    });
    this._maxN = Math.max(...this.n);
    this.acc = new PairAcc();
    this.acc2 = new PairAcc();
    this._lt = new Float64Array(this._maxN);
    this._le = new Float64Array(this._maxN);
    this._ee = new Float64Array(this._maxN);
    this.ctxCache = new Map();
    this._evalBuf = new Int32Array(7);
    this._pools = [];

    const { root, stats } = buildTree3(cfg, (b) => this.getContext(b));
    this.root = root;
    this.stats = stats;
    this._maxA = 1;
    for (const nd of this.actionNodes()) this._maxA = Math.max(this._maxA, nd.actions.length);
    this.iteration = 0;
    this.allocated = false;
    // Chance nodes that end the first street ("top" chance nodes). Below each, the subtrees
    // of different cards are independent: solver3par.js splits the cards between threads.
    this.topChance = [];
    const mark = (nd) => {
      if (nd.t === CHANCE) { nd.cIdx = this.topChance.length; this.topChance.push(nd); return; }
      if (nd.t === ACTION) { nd.top = true; nd.children.forEach(mark); }
    };
    mark(root);
    this.part = null; // worker: { k, W, views[cIdx] } (see _walkTop)
    this.gather = null; // main thread: { W, views[w][cIdx] }
    // Optional hook (node, p, values, R) called on first-street action nodes by value walks (kind 2).
    this.record = null;

    const w = this.hands.map((h) => h.w);
    this.Z = [0, 1, 2].map((p) => {
      const a = this.oa[p], b = this.ob[p];
      const all = this._pairAll(p, w[a], w[b], new Float64Array(this.n[p]));
      let z = 0;
      for (let i = 0; i < this.n[p]; i++) z += w[p][i] * all[i];
      return z;
    });
    if (!(this.Z[0] > 0)) throw new Error('Ba range không có bộ bài nào tương thích');
  }

  memoryBytes() {
    const s = this.stats.actionSlots;
    return (s[0] * this.n[0] + s[1] * this.n[1] + s[2] * this.n[2]) * 8;
  }

  /** Number of floats in all regret tables (the same again for the strategy sums). */
  tableSize() {
    let total = 0;
    for (const node of this.actionNodes()) total += node.actions.length * this.n[node.player];
    return total;
  }

  /** Regret and strategy-sum tables, in their own arrays or in one (shared) buffer of 2 * tableSize() floats. */
  allocate(buffer = null) {
    const total = buffer ? this.tableSize() : 0;
    let off = 0;
    for (const node of this.actionNodes()) {
      const size = node.actions.length * this.n[node.player];
      if (buffer) {
        node.regret = new Float32Array(buffer, off * 4, size);
        node.sum = new Float32Array(buffer, (total + off) * 4, size);
        off += size;
      } else {
        node.regret = new Float32Array(size);
        node.sum = new Float32Array(size);
      }
    }
    this.allocated = true;
  }

  actionNodes() {
    const out = [];
    const stack = [this.root];
    while (stack.length) {
      const node = stack.pop();
      if (node.t === ACTION) out.push(node);
      if (node.children) for (let k = node.children.length - 1; k >= 0; k--) stack.push(node.children[k]);
    }
    return out;
  }

  getContext(board) {
    const key = board.slice().sort((a, b) => a - b).join(',');
    let ctx = this.ctxCache.get(key);
    if (ctx) return ctx;
    const buf = this._evalBuf;
    for (let i = 0; i < 5; i++) buf[i] = board[i];
    const str = [], ord = [];
    for (let p = 0; p < NP; p++) {
      const h = this.hands[p];
      const s = new Int32Array(h.n);
      const valid = [];
      for (let k = 0; k < h.n; k++) {
        if (board.includes(h.c1[k]) || board.includes(h.c2[k])) continue;
        buf[5] = h.c1[k]; buf[6] = h.c2[k];
        s[k] = evaluate(buf, 7);
        valid.push(k);
      }
      valid.sort((x, y) => s[x] - s[y]);
      ord.push(Int32Array.from(valid));
      str.push(Int32Array.from(valid, (k) => s[k]));
    }
    ctx = { str, ord };
    this.ctxCache.set(key, ctx);
    return ctx;
  }

  /** Compatible pair weight of the two other players for each of p's hands. */
  _pairAll(p, rA, rB, out) {
    const a = this.oa[p], b = this.ob[p], acc = this.acc;
    acc.reset();
    acc.add(0, this.hands[a], null, 0, this.n[a], rA);
    acc.add(1, this.hands[b], null, 0, this.n[b], rB);
    acc.query(this.hands[p], null, 0, this.n[p], out);
    return out;
  }

  // Showdown with all three players: the pot goes to the best hand, split on ties.
  _sd3(ctx, p, rA, rB, pot, invP, out) {
    const a = this.oa[p], b = this.ob[p];
    const acc = this.acc, acc2 = this.acc2, lt = this._lt, le = this._le, ee = this._ee;
    const hP = this.hands[p], hA = this.hands[a], hB = this.hands[b];
    const strP = ctx.str[p], ordP = ctx.ord[p], strA = ctx.str[a], ordA = ctx.ord[a], strB = ctx.str[b], ordB = ctx.ord[b];
    const nP = ordP.length, nA = ordA.length, nB = ordB.length;
    out.fill(0, 0, this.n[p]);
    acc.reset();
    let ja = 0, jb = 0, q = 0;
    while (q < nP) {
      const s = strP[q];
      let q2 = q;
      while (q2 < nP && strP[q2] === s) q2++;
      let ja2 = ja; while (ja2 < nA && strA[ja2] < s) ja2++;
      let jb2 = jb; while (jb2 < nB && strB[jb2] < s) jb2++;
      acc.add(0, hA, ordA, ja, ja2, rA); acc.add(1, hB, ordB, jb, jb2, rB);
      acc.query(hP, ordP, q, q2, lt);
      ja = ja2; jb = jb2;
      while (ja2 < nA && strA[ja2] === s) ja2++;
      while (jb2 < nB && strB[jb2] === s) jb2++;
      acc.add(0, hA, ordA, ja, ja2, rA); acc.add(1, hB, ordB, jb, jb2, rB);
      acc.query(hP, ordP, q, q2, le);
      const both = ja2 > ja && jb2 > jb;
      if (both) {
        acc2.reset();
        acc2.add(0, hA, ordA, ja, ja2, rA); acc2.add(1, hB, ordB, jb, jb2, rB);
        acc2.query(hP, ordP, q, q2, ee);
      }
      for (let t = q; t < q2; t++) {
        const e3 = both ? ee[t] : 0;
        out[ordP[t]] = pot * (lt[t] + (le[t] - lt[t] - e3) / 2 + e3 / 3);
      }
      ja = ja2; jb = jb2; q = q2;
    }
    acc.add(0, hA, ordA, ja, nA, rA); acc.add(1, hB, ordB, jb, nB, rB);
    acc.query(hP, ordP, 0, nP, lt);
    for (let t = 0; t < nP; t++) out[ordP[t]] -= invP * lt[t];
    return out;
  }

  // Showdown between p and one opponent (act); the folded player's hand only blocks cards.
  _sd2(ctx, p, act, rAct, rFold, pot, invP, out) {
    const fold = 3 - p - act;
    const acc = this.acc, lt = this._lt, le = this._le;
    const hP = this.hands[p], hO = this.hands[act];
    const strP = ctx.str[p], ordP = ctx.ord[p], strO = ctx.str[act], ordO = ctx.ord[act], ordF = ctx.ord[fold];
    const nP = ordP.length, nO = ordO.length;
    out.fill(0, 0, this.n[p]);
    acc.reset();
    acc.add(1, this.hands[fold], ordF, 0, ordF.length, rFold);
    let jo = 0, q = 0;
    while (q < nP) {
      const s = strP[q];
      let q2 = q;
      while (q2 < nP && strP[q2] === s) q2++;
      let j2 = jo; while (j2 < nO && strO[j2] < s) j2++;
      acc.add(0, hO, ordO, jo, j2, rAct);
      acc.query(hP, ordP, q, q2, lt);
      jo = j2;
      while (j2 < nO && strO[j2] === s) j2++;
      acc.add(0, hO, ordO, jo, j2, rAct);
      acc.query(hP, ordP, q, q2, le);
      for (let t = q; t < q2; t++) out[ordP[t]] = pot * (lt[t] + (le[t] - lt[t]) / 2);
      jo = j2; q = q2;
    }
    acc.add(0, hO, ordO, jo, nO, rAct);
    acc.query(hP, ordP, 0, nP, lt);
    for (let t = 0; t < nP; t++) out[ordP[t]] -= invP * lt[t];
    return out;
  }

  _terminalInto(node, p, R, out) {
    const a = this.oa[p], b = this.ob[p];
    const inv = node.inv;
    const pot = this.P0 + inv[0] + inv[1] + inv[2];
    const n = this.n[p];
    if (node.t === FOLD || node.folded[p]) {
      const payoff = node.t === FOLD && node.winner === p ? pot - inv[p] : -inv[p];
      this._pairAll(p, R[a], R[b], out);
      for (let i = 0; i < n; i++) out[i] *= payoff;
      return out;
    }
    if (!node.folded[a] && !node.folded[b]) return this._sd3(node.ctx, p, R[a], R[b], pot, inv[p], out);
    const act = node.folded[a] ? b : a;
    return this._sd2(node.ctx, p, act, R[act], R[3 - p - act], pot, inv[p], out);
  }

  static regretMatchInto(regret, nA, n, strat) {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let a = 0; a < nA; a++) { const r = regret[a * n + i]; if (r > 0) sum += r; }
      if (sum > 0) {
        const inv = 1 / sum;
        for (let a = 0; a < nA; a++) { const r = regret[a * n + i]; strat[a * n + i] = r > 0 ? r * inv : 0; }
      } else {
        const u = 1 / nA;
        for (let a = 0; a < nA; a++) strat[a * n + i] = u;
      }
    }
    return strat;
  }

  static averageInto(sum, nA, n, strat) {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let a = 0; a < nA; a++) s += sum[a * n + i];
      if (s > 0) { const inv = 1 / s; for (let a = 0; a < nA; a++) strat[a * n + i] = sum[a * n + i] * inv; }
      else for (let a = 0; a < nA; a++) strat[a * n + i] = 1 / nA;
    }
    return strat;
  }

  static average(sum, nA, n) {
    return Solver3.averageInto(sum, nA, n, new Float32Array(nA * n));
  }

  _pool(d) {
    let b = this._pools[d];
    if (!b) {
      const N = this._maxN, A = this._maxA;
      b = {
        strat: new Float32Array(A * N), vals: new Float32Array(A * N), views: [],
        cr: new Float32Array(N), v: new Float32Array(N),
        nr: [new Float32Array(N), new Float32Array(N), new Float32Array(N)],
        R: [null, null, null],
      };
      for (let a = 0; a < A; a++) b.views.push(b.vals.subarray(a * N, a * N + N));
      this._pools[d] = b;
    }
    return b;
  }

  /**
   * kind 0 = CFR update for player p, 1 = best response, 2 = average-strategy value.
   * R[q] is player q's reach (R[p] may be null for kinds 1 and 2). Writes p's values into out.
   */
  _walk(kind, node, p, R, out, d) {
    const t = node.t;
    if (t === FOLD || t === SHOWDOWN) return this._terminalInto(node, p, R, out);
    const nP = this.n[p];
    const B = this._pool(d);
    const a = this.oa[p], b = this.ob[p];
    if (t === CHANCE) {
      out.fill(0, 0, nP);
      if (this.gather && node.cIdx !== undefined) {
        // The worker threads have walked this node's cards (see _walkTop).
        const g = this.gather;
        for (let w = 0; w < g.W; w++) {
          const src = g.views[w][node.cIdx];
          for (let i = 0; i < nP; i++) out[i] += src[i];
        }
        return out;
      }
      const v = B.v, R2 = B.R;
      for (let k = 0; k < node.cards.length; k++) {
        const c = node.cards[k];
        for (let q = 0; q < NP; q++) {
          if (!R[q]) { R2[q] = null; continue; }
          const nr = B.nr[q], src = R[q], nq = this.n[q];
          for (let i = 0; i < nq; i++) nr[i] = src[i];
          const lst = this.cardHands[q][c];
          for (let j = 0; j < lst.length; j++) nr[lst[j]] = 0;
          R2[q] = nr;
        }
        if (!anyNonZero(R2[a], this.n[a]) || !anyNonZero(R2[b], this.n[b])) continue;
        this._walk(kind, node.children[k], p, R2, v, d + 1);
        const lp = this.cardHands[p][c];
        for (let j = 0; j < lp.length; j++) v[lp[j]] = 0;
        for (let i = 0; i < nP; i++) out[i] += v[i];
      }
      const f = node.factor;
      for (let i = 0; i < nP; i++) out[i] *= f;
      return out;
    }

    const q = node.player, nA = node.actions.length, n = this.n[q];
    const strat = B.strat;
    if (kind === 0) Solver3.regretMatchInto(node.regret, nA, n, strat);
    else Solver3.averageInto(node.sum, nA, n, strat);
    const kids = node.children, R2 = B.R;
    R2[0] = R[0]; R2[1] = R[1]; R2[2] = R[2];

    if (q === p) {
      const views = B.views, rP = R[p];
      for (let x = 0; x < nA; x++) {
        if (kind === 0) {
          const cr = B.cr, off = x * n;
          for (let i = 0; i < n; i++) cr[i] = rP[i] * strat[off + i];
          R2[p] = cr;
        }
        this._walk(kind, kids[x], p, R2, views[x], d + 1);
      }
      if (kind === 1) {
        for (let i = 0; i < n; i++) {
          let m = views[0][i];
          for (let x = 1; x < nA; x++) if (views[x][i] > m) m = views[x][i];
          out[i] = m;
        }
        return out;
      }
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let x = 0; x < nA; x++) s += strat[x * n + i] * views[x][i];
        out[i] = s;
      }
      if (kind === 2 && this.record && node.top) this.record(node, p, out, R);
      if (kind === 0) {
        const regret = node.regret, sum = node.sum;
        const at = this.alphaT, bt = this.betaT, gt = this.gammaT;
        for (let x = 0; x < nA; x++) {
          const vv = views[x], off = x * n;
          for (let i = 0; i < n; i++) {
            const r = regret[off + i];
            regret[off + i] = r * (r > 0 ? at : bt) + vv[i] - out[i];
            sum[off + i] = sum[off + i] * gt + rP[i] * strat[off + i];
          }
        }
      }
      return out;
    }

    out.fill(0, 0, nP);
    const cr = B.cr, v = B.v, rQ = R[q];
    for (let x = 0; x < nA; x++) {
      const off = x * n;
      let any = false;
      for (let i = 0; i < n; i++) { const y = rQ[i] * strat[off + i]; cr[i] = y; if (y !== 0) any = true; }
      if (!any) continue;
      R2[q] = cr;
      this._walk(kind, kids[x], p, R2, v, d + 1);
      for (let i = 0; i < nP; i++) out[i] += v[i];
    }
    if (kind === 2 && this.record && node.top) this.record(node, p, out, R);
    return out;
  }

  /**
   * Worker thread: walk the first street without computing values there, and at each top
   * chance node walk only the cards k, k + W, k + 2W… of this thread, writing their summed
   * value into part.views[cIdx]. Updates regrets below the top chance nodes only.
   */
  _walkTop(kind, node, p, R, d) {
    const t = node.t;
    if (t === FOLD || t === SHOWDOWN) return;
    const B = this._pool(d);
    if (t === CHANCE) {
      const out = this.part.views[node.cIdx], nP = this.n[p], { k: k0, W } = this.part;
      const a = this.oa[p], b = this.ob[p];
      out.fill(0);
      const v = B.v, R2 = B.R;
      for (let k = k0; k < node.cards.length; k += W) {
        const c = node.cards[k];
        for (let q = 0; q < NP; q++) {
          if (!R[q]) { R2[q] = null; continue; }
          const nr = B.nr[q], src = R[q], nq = this.n[q];
          for (let i = 0; i < nq; i++) nr[i] = src[i];
          const lst = this.cardHands[q][c];
          for (let j = 0; j < lst.length; j++) nr[lst[j]] = 0;
          R2[q] = nr;
        }
        if (!anyNonZero(R2[a], this.n[a]) || !anyNonZero(R2[b], this.n[b])) continue;
        this._walk(kind, node.children[k], p, R2, v, d + 1);
        const lp = this.cardHands[p][c];
        for (let j = 0; j < lp.length; j++) v[lp[j]] = 0;
        for (let i = 0; i < nP; i++) out[i] += v[i];
      }
      const f = node.factor;
      for (let i = 0; i < nP; i++) out[i] *= f;
      return;
    }
    const q = node.player, nA = node.actions.length, n = this.n[q];
    const strat = B.strat;
    if (kind === 0) Solver3.regretMatchInto(node.regret, nA, n, strat);
    else Solver3.averageInto(node.sum, nA, n, strat);
    const kids = node.children, R2 = B.R;
    R2[0] = R[0]; R2[1] = R[1]; R2[2] = R[2];
    const cr = B.cr, rQ = R[q];
    for (let x = 0; x < nA; x++) {
      if (q !== p || kind === 0) {
        const off = x * n;
        let any = false;
        for (let i = 0; i < n; i++) { const y = rQ[i] * strat[off + i]; cr[i] = y; if (y !== 0) any = true; }
        if (!any && q !== p) continue;
        R2[q] = cr;
      }
      this._walkTop(kind, kids[x], p, R2, d + 1);
    }
  }

  /** Worker thread: one traversal (see _walkTop). */
  runPart(kind, p) {
    const w = this.hands.map((h) => h.w);
    const R = [w[0], w[1], w[2]];
    if (kind !== 0) R[p] = null;
    this._walkTop(kind, this.root, p, R, 0);
  }

  setDiscount(t) {
    const d = this.cfg.dcfr || {};
    if (d.schedule === 'hs') {
      // Hyperparameter schedule (HS-DCFR, Zhang et al.): alpha 1 -> 4, beta -1 -> -3, gamma g0 -> g0-5 over n iterations.
      const n = d.n || 1000, a = 1 + 3 * t / n, b = -1 - 2 * t / n, g = (d.gamma0 ?? 30) - 5 * t / n;
      const ta = Math.pow(t, a), tb = t > 0 ? Math.pow(t, b) : 0;
      this.alphaT = ta / (ta + 1);
      this.betaT = tb / (tb + 1);
      this.gammaT = Math.pow(t / (t + 1), g);
      return;
    }
    const ta = Math.pow(t, d.alpha ?? DCFR_ALPHA);
    this.alphaT = ta / (ta + 1);
    this.betaT = d.beta ?? DCFR_BETA;
    this.gammaT = Math.pow(t / (t + 1), d.gamma ?? DCFR_GAMMA);
    // Restart the average strategy at t = 4, 16, 64, ... (trick used by some postflop solvers).
    if (d.reset4 && t >= 4 && Math.log(t) / Math.log(4) % 1 < 1e-9) this.gammaT = 0;
  }

  /** One CFR update for player p (the whole tree, or with gather set, the first street). */
  traverse(p) {
    const w = this.hands.map((h) => h.w);
    this._walk(0, this.root, p, [w[0], w[1], w[2]], new Float32Array(this.n[p]), 0);
  }

  iterate() {
    if (!this.allocated) this.allocate();
    this.setDiscount(this.iteration);
    for (let p = 0; p < NP; p++) this.traverse(p);
    this.iteration++;
  }

  _dot(p, v) {
    const w = this.hands[p].w;
    let s = 0;
    for (let i = 0; i < w.length; i++) s += w[i] * v[i];
    return s / this.Z[p];
  }

  _rootValue(p, kind) {
    const w = this.hands.map((h) => h.w);
    const R = [w[0], w[1], w[2]];
    R[p] = null;
    return this._dot(p, this._walk(kind, this.root, p, R, new Float32Array(this.n[p]), 0));
  }

  /** EV of each player's range (chips won from the start of the flop, the starting pot counted as won by nobody yet). */
  rootEv() {
    if (!this.allocated) this.allocate();
    return [0, 1, 2].map((p) => this._rootValue(p, 2));
  }

  /** Average gain from best-responding, in chips and as % of the starting pot. */
  exploitability() {
    if (!this.allocated) this.allocate();
    const ev = this.rootEv();
    const br = [0, 1, 2].map((p) => this._rootValue(p, 1));
    return this.gainsOf(ev, br);
  }

  gainsOf(ev, br) {
    const gains = br.map((x, p) => Math.max(0, x - ev[p]));
    const chips = (gains[0] + gains[1] + gains[2]) / 3;
    return { chips, pct: (chips / this.P0) * 100, ev, br, gains };
  }

  /** Follow action indices from the root; returns the node and each player's reach there. */
  walkPath(path) {
    let node = this.root;
    const reach = this.hands.map((h) => h.w.slice());
    for (const step of path) {
      if (node.t !== ACTION) throw new Error('Đường đi vượt quá nút hành động');
      const nA = node.actions.length, n = this.n[node.player];
      const avg = Solver3.average(node.sum, nA, n);
      const r = reach[node.player];
      for (let i = 0; i < n; i++) r[i] *= avg[step * n + i];
      node = node.children[step];
    }
    return { node, reach };
  }

  /** Range-weighted frequency of each action at an action node. */
  frequencies(node, reach) {
    const p = node.player, nA = node.actions.length, n = this.n[p];
    const avg = Solver3.average(node.sum, nA, n);
    const r = reach[p];
    let tot = 0;
    const f = new Array(nA).fill(0);
    for (let i = 0; i < n; i++) { tot += r[i]; for (let x = 0; x < nA; x++) f[x] += r[i] * avg[x * n + i]; }
    return f.map((x) => (tot > 0 ? x / tot : 0));
  }
}
