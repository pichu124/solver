// Convert a TexasSolver flop dump (the "dump_flop" command added by
// tools/texassolver/flopdump.patch) into a library file, using this project's own
// game tree for the node layout so the web viewer reads it like any other flop.
//
// TexasSolver numbers players 0 = IP, 1 = OOP and works in chips scaled by `scale`
// (it rounds bet sizes to whole chips, so the scenario is solved ×10). Its values
// are sum over compatible opponent hands of reach * payoff, payoff counted from the
// start of the hand with half of the starting pot committed by each player.
import { ACTION, CHANCE, FOLD } from './tree.js';
import { parseCard, comboIndex } from './cards.js';
import { encodeFlopFile } from './libformat.js';

const tsPlayer = (p) => 1 - p; // ours (0 = OOP) -> TexasSolver

function parseTsAction(s) {
  const [kind, amt] = s.split(' ');
  return { kind: kind.toLowerCase(), amount: amt ? parseFloat(amt) : 0 };
}

/** Index of each of our actions in TexasSolver's action list. */
function matchActions(ours, theirs, where, scale) {
  const ts = theirs.map(parseTsAction);
  if (ts.length !== ours.length) {
    throw new Error(`Cây khác nhau tại ${where}: ${ours.map((a) => a.kind).join(',')} vs ${theirs.join(',')}`);
  }
  const passive = (k) => (k === 'check' || k === 'call' || k === 'fold' ? k : null);
  const aggOurs = ours.map((a, i) => ({ a, i })).filter((x) => !passive(x.a.kind)).sort((x, y) => x.a.to - y.a.to);
  const aggTs = ts.map((a, i) => ({ a, i })).filter((x) => !passive(x.a.kind)).sort((x, y) => x.a.amount - y.a.amount);
  if (aggOurs.length !== aggTs.length) throw new Error(`Số lựa chọn cược khác nhau tại ${where}`);
  const map = new Array(ours.length).fill(-1);
  ours.forEach((a, i) => {
    if (passive(a.kind)) {
      const j = ts.findIndex((t) => t.kind === a.kind);
      if (j < 0) throw new Error(`Thiếu ${a.kind} tại ${where}`);
      map[i] = j;
    }
  });
  aggOurs.forEach((x, k) => {
    map[x.i] = aggTs[k].i;
    // TexasSolver rounds to whole (scaled) chips; anything more means the trees differ.
    const theirsTo = aggTs[k].a.amount / scale;
    if (Math.abs(theirsTo - x.a.to) > Math.max(0.15, 0.02 * x.a.to)) {
      throw new Error(`Size cược khác nhau tại ${where}: ${x.a.to} vs ${theirsTo}`);
    }
  });
  return map;
}

function freqs(strategy, reach, nA) {
  const n = reach.length, f = new Array(nA).fill(0);
  let tot = 0;
  for (let i = 0; i < n; i++) {
    tot += reach[i];
    for (let a = 0; a < nA; a++) f[a] += reach[i] * strategy[a * n + i];
  }
  return f.map((x) => (tot > 0 ? Math.round((x / tot) * 10000) / 10000 : 0));
}

/**
 * solver: an unallocated Solver for the same scenario and board (tree + hand lists).
 * dump: parsed JSON from TexasSolver. Returns { bytes, summary } like extractFlop.
 */
export function convertTsFlop(solver, dump, { scale = 10, meta = {} } = {}) {
  const P0 = solver.P0, half = P0 / 2;
  // Hand order: ours[p][i] -> index in TexasSolver's list for that player.
  const handMap = [0, 1].map((p) => {
    const list = dump.hands[tsPlayer(p)];
    const idx = new Map(list.map((h, k) => [comboIndex(parseCard(h.slice(0, 2)), parseCard(h.slice(2, 4))), k]));
    return Int32Array.from(solver.hands[p].combo, (ci) => {
      const k = idx.get(ci);
      if (k === undefined) throw new Error('Danh sách tay bài không khớp TexasSolver');
      return k;
    });
  });
  const pick = (p, arr) => Float32Array.from(handMap[p], (k) => arr[k]);

  const nodes = [], data = [];
  const queue = [{ node: solver.root, ts: 0, path: [] }];
  for (let qi = 0; qi < queue.length; qi++) {
    const { node, ts: ti, path } = queue[qi];
    const tn = dump.nodes[ti];
    const where = path.length ? path.join('-') : 'gốc';
    if (tsPlayer(node.player) !== tn.player) throw new Error(`Người hành động khác nhau tại ${where}`);
    const amap = matchActions(node.actions, tn.actions, where, scale);
    const p = node.player, nA = node.actions.length, n = solver.n[p];
    const tsN = dump.hands[tn.player].length;

    const reach = [pick(0, tn.reach[tsPlayer(0)]), pick(1, tn.reach[tsPlayer(1)])];
    const strategy = new Float32Array(nA * n);
    for (let a = 0; a < nA; a++) {
      const ta = amap[a];
      for (let i = 0; i < n; i++) strategy[a * n + i] = tn.strategy[ta * tsN + handMap[p][i]];
    }

    const inv = node.inv;
    const board = solver.board;
    const ev = [], eq = [], summary = [];
    for (let q = 0; q < 2; q++) {
      const rO = reach[1 - q], rP = reach[q];
      const comp = solver._compat(q, rO);
      const v = pick(q, tn.value[tsPlayer(q)]);
      const e = solver._equity(board, q, rO);
      const evq = new Float32Array(solver.n[q]), eqq = new Float32Array(solver.n[q]);
      let sv = 0, se = 0, sw = 0, combos = 0;
      for (let i = 0; i < solver.n[q]; i++) {
        // Our convention: expected share of the current pot (invested chips are sunk).
        const net = comp[i] > 0 ? v[i] / scale / comp[i] + half : NaN;
        evq[i] = comp[i] > 0 ? net + inv[q] : NaN;
        eqq[i] = comp[i] > 0 ? e[i] / comp[i] : NaN;
        sw += rP[i] * comp[i]; combos += rP[i];
        if (comp[i] > 0) { sv += rP[i] * comp[i] * net; se += rP[i] * e[i]; }
      }
      ev.push(evq); eq.push(eqq);
      summary.push({ ev: sw > 0 ? sv / sw + inv[q] : NaN, eq: sw > 0 ? se / sw : NaN, combos });
    }

    const compA = solver._compat(p, reach[1 - p]);
    const actionEv = new Float32Array(nA * n);
    for (let a = 0; a < nA; a++) {
      const av = tn.actionValue[amap[a]];
      for (let i = 0; i < n; i++) {
        const c = compA[i];
        actionEv[a * n + i] = c > 0 ? av[handMap[p][i]] / scale / c + half + inv[p] : NaN;
      }
    }

    const kids = node.children.map((ch, a) => {
      const tk = tn.kids[amap[a]];
      if (ch.t === ACTION && ch.street === node.street) {
        if (tk.k !== 'n') throw new Error(`Cây khác nhau sau ${where}/${a}`);
        queue.push({ node: ch, ts: tk.i, path: path.concat([a]) });
        return { k: 'n', i: queue.length - 1 };
      }
      if (ch.t === FOLD) return { k: 'f', w: ch.winner };
      if (ch.t === CHANCE) return { k: 'c' };
      return { k: 's' };
    });

    nodes.push({
      path, player: p, street: node.street,
      actions: node.actions.map((a) => ({ kind: a.kind, to: a.to, add: a.add })),
      inv: inv.slice(), pot: P0 + inv[0] + inv[1],
      stacks: [solver.cfg.effectiveStack - inv[0], solver.cfg.effectiveStack - inv[1]],
      summary, kids, freq: freqs(strategy, reach[p], nA),
    });
    data.push({ strategy, ev, eq, actionEv });
  }

  const cfg = solver.cfg;
  const header = {
    ...meta,
    board: solver.board,
    hands: solver.n.slice(),
    evScale: Math.floor(32000 / (cfg.startingPot + 2 * cfg.effectiveStack)),
    nodes,
  };
  const bytes = encodeFlopFile(header, data);
  const root = nodes[0];
  const ipNode = root.kids[0] && root.kids[0].k === 'n' ? nodes[root.kids[0].i] : null;
  return {
    bytes,
    summary: {
      root: { actions: root.actions, freq: root.freq },
      ipCheck: ipNode ? { actions: ipNode.actions, freq: ipNode.freq } : null,
      ev: root.summary.map((s) => Math.round(s.ev * 1000) / 1000),
      eq: root.summary.map((s) => Math.round(s.eq * 10000) / 10000),
      nodes: nodes.length,
    },
  };
}

/**
 * TexasSolver console input for a scenario on a flop. Sizes are the scenario's
 * percentages; chips are scaled so that TexasSolver's whole-chip rounding is negligible.
 */
export function tsConfig(sc, cards, { threads = 1, accuracy = 0.5, maxIter = 500, scale = 10, out, classRanges }) {
  const board = cards.map((c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3]).join(',');
  const L = [
    `set_pot ${sc.pot * scale}`,
    `set_effective_stack ${sc.stack * scale}`,
    `set_board ${board}`,
    `set_range_ip ${classRanges[1]}`,
    `set_range_oop ${classRanges[0]}`,
  ];
  const streets = ['flop', 'turn', 'river'];
  for (const p of ['oop', 'ip']) {
    streets.forEach((st, k) => {
      const z = sc.sizes[k];
      const bets = z.bet.split(',').map((x) => x.trim()).filter((x) => x && x !== 'a');
      const raises = z.raise.split(',').map((x) => x.trim()).filter((x) => x && x !== 'a');
      if (raises.some((x) => /x$/i.test(x))) throw new Error('TexasSolver: chưa hỗ trợ raise dạng "2.5x"');
      L.push(`set_bet_sizes ${p},${st},bet${bets.length ? ',' + bets.join(',') : ''}`);
      L.push(`set_bet_sizes ${p},${st},raise${raises.length ? ',' + raises.join(',') : ''}`);
      if (p === 'oop' && k > 0) L.push(`set_bet_sizes ${p},${st},donk${bets.length ? ',' + bets.join(',') : ''}`);
      if (sc.addAllIn || /\ba\b/.test(z.raise)) L.push(`set_bet_sizes ${p},${st},allin`);
    });
  }
  L.push(
    // TexasSolver counts the opening bet as a raise too (needs the set_raise_limit patch).
    `set_allin_threshold ${sc.allInThreshold}`, `set_raise_limit ${sc.maxRaises + 1}`, 'build_tree',
    `set_thread_num ${threads}`, `set_accuracy ${accuracy}`, `set_max_iteration ${maxIter}`,
    'set_print_interval 10', 'set_use_isomorphism 1', 'start_solve', `dump_flop ${out}`,
  );
  return L.join('\n') + '\n';
}

/** Range (Float32Array 1326) as TexasSolver hand classes with weights. */
export function tsRange(range, CLASS_COMBOS, className) {
  const parts = [];
  CLASS_COMBOS.forEach((combos, ci) => {
    const w = combos.reduce((s, c) => s + range[c], 0) / combos.length;
    if (w > 0) parts.push(className(ci) + (w < 0.999 ? ':' + w.toFixed(3) : ''));
  });
  return parts.join(',');
}

/** Last reported iteration and exploitability (% pot) from TexasSolver's output. */
export function tsProgress(log) {
  const it = [...log.matchAll(/Iter: (\d+)/g)].pop();
  const ex = [...log.matchAll(/Total exploitability ([\d.eE+-]+) precent/g)].pop();
  return { iter: it ? parseInt(it[1], 10) : 0, expl: ex ? parseFloat(ex[1]) : NaN };
}

/**
 * GTOpen spot config (tools/gtopen, JSON read by its SpotConfig) for the same game as
 * tsConfig: same ranges, sizes, scale and limits, so the dump it writes converts with
 * convertTsFlop like a TexasSolver one. GTOpen's raise limit counts raises only (not
 * the opening bet) and its all-in switch covers every street, as the scenarios'
 * "a" sizes do (every scenario with an "a" size also sets addAllIn).
 */
export function gtConfig(sc, cards, { scale = 10, classRanges }) {
  const board = cards.map((c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3]).join('');
  const sizes = (s) => s.split(',').map((x) => x.trim()).filter((x) => x && x !== 'a').map((x) => {
    if (/x$/i.test(x)) return { PrevMult: parseFloat(x) };
    return { PotPct: parseFloat(x) };
  });
  const street = (k, oop) => ({
    bet: sizes(sc.sizes[k].bet),
    raise: sizes(sc.sizes[k].raise),
    donk: oop && k > 0 ? sizes(sc.sizes[k].bet) : [],
  });
  return {
    board, range_oop: classRanges[0], range_ip: classRanges[1],
    tree: {
      starting_pot: sc.pot * scale, effective_stack: sc.stack * scale, rake_pct: 0, rake_cap: 0,
      oop: [0, 1, 2].map((k) => street(k, true)), ip: [0, 1, 2].map((k) => street(k, false)),
      allin_threshold: sc.allInThreshold, add_allin: !!sc.addAllIn, max_raises: sc.maxRaises,
    },
  };
}
