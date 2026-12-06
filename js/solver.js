// Vector-form Discounted CFR (DCFR, Brown & Sandholm 2019) for heads-up
// postflop no-limit hold'em. Values are in chips; the starting pot is dead
// money that goes to the winner, so the game is constant-sum with total P0.

import { NUM_COMBOS, COMBO_CARDS, comboIndex, evaluate } from './cards.js';
import { buildTree, ACTION, CHANCE, FOLD, SHOWDOWN } from './tree.js';

const DCFR_ALPHA = 1.5;
const DCFR_BETA = 0.5; // constant multiplier for negative regrets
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

function isZero(arr) {
  for (let i = 0; i < arr.length; i++) if (arr[i] !== 0) return false;
  return true;
}

export class Solver {
  /**
   * cfg: { board:number[], ranges:[Float32Array(1326) x2], startingPot, effectiveStack,
   *        sizes, addAllIn, allInThreshold, maxRaises }
   */
  constructor(cfg) {
    this.cfg = cfg;
    this.P0 = cfg.startingPot;
    this.board = cfg.board.slice();
    if (this.board.length < 3 || this.board.length > 5) throw new Error('Board phải có 3–5 lá');
    this.hands = [buildHands(cfg.ranges[0], this.board), buildHands(cfg.ranges[1], this.board)];
    if (this.hands[0].n === 0 || this.hands[1].n === 0) throw new Error('Range rỗng (sau khi loại các lá trùng board)');
    this.n = [this.hands[0].n, this.hands[1].n];

    // Index of the identical combo in the other player's hand list (or -1).
    this.same = [0, 1].map((p) => {
      const map = new Int32Array(NUM_COMBOS).fill(-1);
      const other = this.hands[1 - p];
      for (let k = 0; k < other.n; k++) map[other.combo[k]] = k;
      return Int32Array.from(this.hands[p].combo, (ci) => map[ci]);
    });
    // Hands containing each card, per player.
    this.cardHands = [0, 1].map((p) => {
      const lists = Array.from({ length: 52 }, () => []);
      const h = this.hands[p];
      for (let k = 0; k < h.n; k++) { lists[h.c1[k]].push(k); lists[h.c2[k]].push(k); }
      return lists.map((l) => Int32Array.from(l));
    });

    this.ctxCache = new Map();
    this._evalBuf = new Int32Array(7);
    this._card = new Float64Array(52);
    this._cardW = new Float64Array(52);
    this._wO = new Float64Array(Math.max(this.n[0], this.n[1]));
    this._tmpP = new Float64Array(Math.max(this.n[0], this.n[1]));

    const { root, stats } = buildTree(cfg, (b) => this.getContext(b));
    this.root = root;
    this.stats = stats;
    this.iteration = 0;
    this.allocated = false;
    this.viewOnly = false;

    // Normalizer: total weight of compatible (hand, hand) matchups.
    const comp = this._compat(0, this.hands[1].w);
    let z = 0;
    for (let i = 0; i < this.n[0]; i++) z += this.hands[0].w[i] * comp[i];
    this.Z = z;
    if (!(z > 0)) throw new Error('Hai range không có cặp bài nào tương thích');
  }

  /** Bytes needed for regrets + cumulative strategy. */
  memoryBytes() {
    const s = this.stats.actionSlots;
    return (s[0] * this.n[0] + s[1] * this.n[1]) * 8;
  }

  allocate(strategyOnly = false) {
    for (const node of this.actionNodes()) {
      const size = node.actions.length * this.n[node.player];
      node.regret = strategyOnly ? null : new Float32Array(size);
      node.sum = new Float32Array(size);
    }
    this.allocated = true;
    this.viewOnly = strategyOnly;
  }

  /** Action nodes in a fixed pre-order (used for allocation and save files). */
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

  /** Total (action, hand) slots: the length of an exported strategy. */
  slotCount() {
    const s = this.stats.actionSlots;
    return s[0] * this.n[0] + s[1] * this.n[1];
  }

  /** Average strategy of every action node, quantized to bytes: round(p * 255). */
  exportStrategy() {
    if (!this.allocated) this.allocate();
    const out = new Uint8Array(this.slotCount());
    let o = 0;
    for (const node of this.actionNodes()) {
      const avg = Solver.average(node.sum, node.actions.length, this.n[node.player]);
      for (let i = 0; i < avg.length; i++) out[o++] = Math.round(avg[i] * 255);
    }
    return out;
  }

  /** Load a strategy produced by exportStrategy() for the same config. View-only afterwards. */
  importStrategy(bytes, iteration = 0) {
    if (bytes.length !== this.slotCount()) {
      throw new Error('Dữ liệu lời giải không khớp với cây game (file hỏng hoặc khác phiên bản)');
    }
    this.allocate(true);
    let o = 0;
    for (const node of this.actionNodes()) {
      const sum = node.sum;
      for (let i = 0; i < sum.length; i++) sum[i] = bytes[o++];
    }
    this.iteration = iteration;
  }

  getContext(board) {
    const key = board.slice().sort((a, b) => a - b).join(',');
    let ctx = this.ctxCache.get(key);
    if (ctx) return ctx;
    const buf = this._evalBuf;
    for (let i = 0; i < 5; i++) buf[i] = board[i];
    const str = [], order = [], oc1 = [], oc2 = [];
    for (let p = 0; p < 2; p++) {
      const h = this.hands[p];
      const s = new Int32Array(h.n);
      const valid = [];
      for (let k = 0; k < h.n; k++) {
        if (board.includes(h.c1[k]) || board.includes(h.c2[k])) { s[k] = -1; continue; }
        buf[5] = h.c1[k]; buf[6] = h.c2[k];
        s[k] = evaluate(buf, 7);
        valid.push(k);
      }
      valid.sort((a, b) => s[a] - s[b]);
      const ord = Int32Array.from(valid);
      str.push(Int32Array.from(ord, (k) => s[k]));
      order.push(ord);
      oc1.push(Uint8Array.from(ord, (k) => h.c1[k]));
      oc2.push(Uint8Array.from(ord, (k) => h.c2[k]));
    }
    // str[p][j], oc1/oc2[p][j]: strength and cards of the j-th weakest valid hand.
    ctx = { str, order, oc1, oc2 };
    this.ctxCache.set(key, ctx);
    return ctx;
  }

  // Sum of opponent reach over hands compatible with each of player p's hands.
  _compat(p, rO) {
    const o = 1 - p, hP = this.hands[p], hO = this.hands[o], same = this.same[p];
    const card = this._card;
    card.fill(0);
    let total = 0;
    for (let k = 0; k < hO.n; k++) {
      const w = rO[k];
      if (w === 0) continue;
      total += w; card[hO.c1[k]] += w; card[hO.c2[k]] += w;
    }
    const res = new Float32Array(hP.n);
    for (let i = 0; i < hP.n; i++) {
      const s = same[i];
      res[i] = total - card[hP.c1[i]] - card[hP.c2[i]] + (s >= 0 ? rO[s] : 0);
    }
    return res;
  }

  _foldValues(p, rO, payoff) {
    const res = this._compat(p, rO);
    for (let i = 0; i < res.length; i++) res[i] *= payoff;
    return res;
  }

  // Showdown values: win * P(weaker) + tie * P(tie) - lose * P(stronger), card-removal aware.
  _showdownCtx(ctx, p, rO, win, tie, lose) {
    const o = 1 - p, same = this.same[p];
    const strP = ctx.str[p], strO = ctx.str[o], ordP = ctx.order[p], ordO = ctx.order[o];
    const pc1 = ctx.oc1[p], pc2 = ctx.oc2[p], oc1 = ctx.oc1[o], oc2 = ctx.oc2[o];
    const nO = ordO.length, nP = ordP.length;
    const res = new Float32Array(this.n[p]);
    const card = this._card, cardW = this._cardW;
    const wO = this._wO;
    card.fill(0);
    let total = 0;
    for (let j = 0; j < nO; j++) {
      const w = rO[ordO[j]];
      wO[j] = w;
      if (w === 0) continue;
      total += w; card[oc1[j]] += w; card[oc2[j]] += w;
    }
    if (total === 0) return res;
    const tmp = this._tmpP;
    // Weaker opponent hands (ascending pass).
    cardW.fill(0);
    let acc = 0, j = 0;
    for (let q = 0; q < nP; q++) {
      const s = strP[q];
      while (j < nO && strO[j] < s) {
        const w = wO[j];
        if (w !== 0) { acc += w; cardW[oc1[j]] += w; cardW[oc2[j]] += w; }
        j++;
      }
      tmp[q] = acc - cardW[pc1[q]] - cardW[pc2[q]];
    }
    // Stronger opponent hands (descending pass).
    cardW.fill(0);
    acc = 0; j = nO - 1;
    for (let q = nP - 1; q >= 0; q--) {
      const s = strP[q];
      while (j >= 0 && strO[j] > s) {
        const w = wO[j];
        if (w !== 0) { acc += w; cardW[oc1[j]] += w; cardW[oc2[j]] += w; }
        j--;
      }
      const h = ordP[q];
      const stronger = acc - cardW[pc1[q]] - cardW[pc2[q]];
      const sm = same[h];
      const compat = total - card[pc1[q]] - card[pc2[q]] + (sm >= 0 ? rO[sm] : 0);
      const weaker = tmp[q];
      res[h] = win * weaker + tie * (compat - weaker - stronger) - lose * stronger;
    }
    return res;
  }

  _terminal(node, p, rO) {
    if (node.t === FOLD) {
      const payoff = node.winner === p ? this.P0 + node.inv[1 - p] : -node.inv[p];
      return this._foldValues(p, rO, payoff);
    }
    const inv = node.inv[p];
    return this._showdownCtx(node.ctx, p, rO, this.P0 + inv, this.P0 / 2, inv);
  }

  _chance(node, p, rO, recurse) {
    const o = 1 - p, nP = this.n[p];
    const res = new Float32Array(nP);
    const cP = this.cardHands[p], cO = this.cardHands[o];
    for (let k = 0; k < node.cards.length; k++) {
      const c = node.cards[k];
      const nrO = rO.slice();
      const lo = cO[c];
      for (let j = 0; j < lo.length; j++) nrO[lo[j]] = 0;
      if (isZero(nrO)) continue;
      const v = recurse(node.children[k], nrO, c);
      const lp = cP[c];
      for (let j = 0; j < lp.length; j++) v[lp[j]] = 0;
      for (let i = 0; i < nP; i++) res[i] += v[i];
    }
    const f = node.factor;
    for (let i = 0; i < nP; i++) res[i] *= f;
    return res;
  }

  static regretMatch(regret, nA, n) {
    const strat = new Float32Array(nA * n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let a = 0; a < nA; a++) { const r = regret[a * n + i]; if (r > 0) sum += r; }
      if (sum > 0) {
        for (let a = 0; a < nA; a++) { const r = regret[a * n + i]; strat[a * n + i] = r > 0 ? r / sum : 0; }
      } else {
        const u = 1 / nA;
        for (let a = 0; a < nA; a++) strat[a * n + i] = u;
      }
    }
    return strat;
  }

  static average(sum, nA, n) {
    const strat = new Float32Array(nA * n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let a = 0; a < nA; a++) s += sum[a * n + i];
      if (s > 0) for (let a = 0; a < nA; a++) strat[a * n + i] = sum[a * n + i] / s;
      else for (let a = 0; a < nA; a++) strat[a * n + i] = 1 / nA;
    }
    return strat;
  }

  // One CFR traversal for player p. rP/rO are reach vectors; returns counterfactual values.
  _cfr(node, p, rP, rO) {
    if (node.t === FOLD || node.t === SHOWDOWN) return this._terminal(node, p, rO);
    if (node.t === CHANCE) {
      const cP = this.cardHands[p];
      return this._chance(node, p, rO, (child, nrO, c) => {
        const nrP = rP.slice();
        const lp = cP[c];
        for (let j = 0; j < lp.length; j++) nrP[lp[j]] = 0;
        return this._cfr(child, p, nrP, nrO);
      });
    }
    const nA = node.actions.length;
    const n = this.n[node.player];
    const strat = Solver.regretMatch(node.regret, nA, n);
    if (node.player === p) {
      const res = new Float32Array(n);
      const vals = new Array(nA);
      for (let a = 0; a < nA; a++) {
        const cr = new Float32Array(n);
        const off = a * n;
        for (let i = 0; i < n; i++) cr[i] = rP[i] * strat[off + i];
        const v = this._cfr(node.children[a], p, cr, rO);
        vals[a] = v;
        for (let i = 0; i < n; i++) res[i] += strat[off + i] * v[i];
      }
      const regret = node.regret, sum = node.sum;
      const at = this.alphaT, bt = this.betaT, gt = this.gammaT;
      for (let a = 0; a < nA; a++) {
        const v = vals[a], off = a * n;
        for (let i = 0; i < n; i++) {
          const r = regret[off + i];
          regret[off + i] = r * (r > 0 ? at : bt) + v[i] - res[i];
          sum[off + i] = sum[off + i] * gt + rP[i] * strat[off + i];
        }
      }
      return res;
    }
    const nP = this.n[p];
    const res = new Float32Array(nP);
    for (let a = 0; a < nA; a++) {
      const cr = new Float32Array(n);
      const off = a * n;
      let any = false;
      for (let i = 0; i < n; i++) { const x = rO[i] * strat[off + i]; cr[i] = x; if (x !== 0) any = true; }
      if (!any) continue;
      const v = this._cfr(node.children[a], p, rP, cr);
      for (let i = 0; i < nP; i++) res[i] += v[i];
    }
    return res;
  }

  /**
   * Values for player p when the opponent plays the average strategy.
   * mode 'br': p best-responds; mode 'avg': p also plays the average strategy.
   */
  _value(node, p, rO, mode) {
    if (node.t === FOLD || node.t === SHOWDOWN) return this._terminal(node, p, rO);
    if (node.t === CHANCE) return this._chance(node, p, rO, (child, nrO) => this._value(child, p, nrO, mode));
    const nA = node.actions.length;
    const n = this.n[node.player];
    const strat = Solver.average(node.sum, nA, n);
    if (node.player === p) {
      const res = new Float32Array(n);
      if (mode === 'br') res.fill(-Infinity);
      for (let a = 0; a < nA; a++) {
        const v = this._value(node.children[a], p, rO, mode);
        const off = a * n;
        if (mode === 'br') for (let i = 0; i < n; i++) { if (v[i] > res[i]) res[i] = v[i]; }
        else for (let i = 0; i < n; i++) res[i] += strat[off + i] * v[i];
      }
      return res;
    }
    const nP = this.n[p];
    const res = new Float32Array(nP);
    for (let a = 0; a < nA; a++) {
      const cr = new Float32Array(n);
      const off = a * n;
      let any = false;
      for (let i = 0; i < n; i++) { const x = rO[i] * strat[off + i]; cr[i] = x; if (x !== 0) any = true; }
      if (!any) continue;
      const v = this._value(node.children[a], p, cr, mode);
      for (let i = 0; i < nP; i++) res[i] += v[i];
    }
    return res;
  }

  iterate() {
    if (!this.allocated) this.allocate();
    if (this.viewOnly) throw new Error('Lời giải đã tải chỉ để xem; hãy giải lại để tiếp tục');
    const t = this.iteration;
    const ta = Math.pow(t, DCFR_ALPHA);
    this.alphaT = ta / (ta + 1);
    this.betaT = DCFR_BETA;
    this.gammaT = Math.pow(t / (t + 1), DCFR_GAMMA);
    for (let p = 0; p < 2; p++) {
      this._cfr(this.root, p, this.hands[p].w.slice(), this.hands[1 - p].w);
    }
    this.iteration++;
  }

  _dot(p, v) {
    const w = this.hands[p].w;
    let s = 0;
    for (let i = 0; i < w.length; i++) s += w[i] * v[i];
    return s / this.Z;
  }

  /** Exploitability in chips and as % of the starting pot. */
  exploitability() {
    if (!this.allocated) this.allocate();
    const br0 = this._dot(0, this._value(this.root, 0, this.hands[1].w, 'br'));
    const br1 = this._dot(1, this._value(this.root, 1, this.hands[0].w, 'br'));
    const chips = Math.max(0, (br0 + br1 - this.P0) / 2);
    return { chips, pct: (chips / this.P0) * 100, br: [br0, br1] };
  }

  /** Expected value of each player's whole range under the average strategies. */
  rootEv() {
    return [0, 1].map((p) => this._dot(p, this._value(this.root, p, this.hands[1 - p].w, 'avg')));
  }

  _equity(board, p, rO) {
    if (board.length === 5) return this._showdownCtx(this.getContext(board), p, rO, 1, 0.5, 0);
    const o = 1 - p, nP = this.n[p];
    const res = new Float32Array(nP);
    for (let c = 0; c < 52; c++) {
      if (board.includes(c)) continue;
      const nrO = rO.slice();
      for (const k of this.cardHands[o][c]) nrO[k] = 0;
      if (isZero(nrO)) continue;
      const v = this._equity(board.concat([c]), p, nrO);
      for (const k of this.cardHands[p][c]) v[k] = 0;
      for (let i = 0; i < nP; i++) res[i] += v[i];
    }
    const f = 1 / (52 - board.length - 4);
    for (let i = 0; i < nP; i++) res[i] *= f;
    return res;
  }

  /** Walk a path (action indices / dealt cards) and return details for the UI. */
  query(path) {
    if (!this.allocated) this.allocate();
    let node = this.root;
    const board = this.board.slice();
    const reach = [this.hands[0].w.slice(), this.hands[1].w.slice()];
    for (const step of path) {
      if (node.t === ACTION) {
        const nA = node.actions.length, n = this.n[node.player];
        if (!(step >= 0 && step < nA)) throw new Error('Đường đi không hợp lệ');
        const avg = Solver.average(node.sum, nA, n);
        const r = reach[node.player];
        for (let i = 0; i < n; i++) r[i] *= avg[step * n + i];
        node = node.children[step];
      } else if (node.t === CHANCE) {
        const k = node.cards.indexOf(step);
        if (k < 0) throw new Error('Lá bài không hợp lệ');
        for (let p = 0; p < 2; p++) for (const h of this.cardHands[p][step]) reach[p][h] = 0;
        board.push(step);
        node = node.children[k];
      } else {
        throw new Error('Đường đi vượt quá nút kết thúc');
      }
    }

    const out = {
      type: ['action', 'chance', 'fold', 'showdown'][node.t],
      board: board.slice(),
      reach,
    };
    const inv = node.inv || null;
    if (inv) {
      out.inv = inv.slice();
      out.pot = this.P0 + inv[0] + inv[1];
      out.stacks = [this.cfg.effectiveStack - inv[0], this.cfg.effectiveStack - inv[1]];
    }

    // EV / equity for both players at this node. EV is shown as the expected share
    // of the current pot (chips already invested are sunk), so EV0 + EV1 = pot.
    const ev = [], eq = [], summary = [];
    const sunk = inv || [0, 0];
    for (let p = 0; p < 2; p++) {
      const rO = reach[1 - p], rP = reach[p];
      const comp = this._compat(p, rO);
      let v;
      if (node.t === CHANCE || node.t === ACTION) v = this._value(node, p, rO, 'avg');
      else v = this._terminal(node, p, rO);
      const e = this._equity(board, p, rO);
      const evp = new Float32Array(this.n[p]), eqp = new Float32Array(this.n[p]);
      let sv = 0, se = 0, sw = 0, combos = 0;
      for (let i = 0; i < this.n[p]; i++) {
        evp[i] = comp[i] > 0 ? v[i] / comp[i] + sunk[p] : NaN;
        eqp[i] = comp[i] > 0 ? e[i] / comp[i] : NaN;
        const w = rP[i] * comp[i];
        sw += w; sv += rP[i] * v[i]; se += rP[i] * e[i]; combos += rP[i];
      }
      ev.push(evp); eq.push(eqp);
      summary.push({ ev: sw > 0 ? sv / sw + sunk[p] : NaN, eq: sw > 0 ? se / sw : NaN, combos });
    }
    out.summary = summary;
    out.ev = ev;
    out.eq = eq;

    if (node.t === ACTION) {
      const p = node.player, nA = node.actions.length, n = this.n[p];
      out.player = p;
      out.street = node.street;
      out.actions = node.actions.map((a) => ({ kind: a.kind, to: a.to, add: a.add }));
      out.strategy = Solver.average(node.sum, nA, n);
      const rO = reach[1 - p];
      const comp = this._compat(p, rO);
      const actionEv = new Float32Array(nA * n);
      for (let a = 0; a < nA; a++) {
        const v = this._value(node.children[a], p, rO, 'avg');
        for (let i = 0; i < n; i++) actionEv[a * n + i] = comp[i] > 0 ? v[i] / comp[i] + node.inv[p] : NaN;
      }
      out.actionEv = actionEv;
    } else if (node.t === CHANCE) {
      out.street = node.street;
      out.cards = node.cards.slice();
    } else if (node.t === FOLD) {
      out.winner = node.winner;
    }
    return out;
  }
}

export { comboIndex };
