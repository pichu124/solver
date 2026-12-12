// Game tree for three-handed postflop no-limit hold'em (all three players see the flop).
// Players are numbered in postflop order: 0 acts first, 2 acts last (e.g. SB, BB, BTN).
// Stacks are equal, so there are no side pots: whoever is still in has invested the
// same amount at the end of every street. A player who folds stays out of the hand,
// but their hand still blocks cards (see solver3.js).

import { ACTION, CHANCE, FOLD, SHOWDOWN } from './tree.js';

export { ACTION, CHANCE, FOLD, SHOWDOWN };
export const NP = 3;

const round2 = (x) => Math.round(x * 100) / 100;
const bit = (q) => 1 << q;

/**
 * cfg = {
 *   board: number[] (3..5 cards), startingPot, effectiveStack,
 *   sizes: [ {bet, raise} x3 streets ] (parsed lists, same for every player),
 *   addAllIn, allInThreshold, maxRaises,
 *   sample: optional [K turn cards, K river cards] dealt instead of every card
 * }
 * makeShowdown(board) -> context object attached to showdown nodes.
 */
export function buildTree3(cfg, makeShowdown) {
  const { board, startingPot: P0, effectiveStack: S } = cfg;
  const firstStreet = board.length - 3;
  const stats = { action: 0, chance: 0, terminal: 0, actionSlots: [0, 0, 0] };
  const stack = (inv, q) => round2(S - inv[q]);

  function fold(winner, inv, folded) {
    stats.terminal++;
    return { t: FOLD, winner, inv: inv.slice(), folded: folded.slice() };
  }

  function showdown(b, inv, folded) {
    stats.terminal++;
    return { t: SHOWDOWN, inv: inv.slice(), folded: folded.slice(), ctx: makeShowdown(b) };
  }

  // Cards dealt at a chance node: all of them, or (cfg.sample = [turn, river]) an even
  // spread of K cards over ranks and suits, the same for every node on the same board.
  function dealt(street, b) {
    const left = [];
    for (let c = 51; c >= 0; c--) if (!b.includes(c)) left.push(c); // by rank, high first
    const K = cfg.sample ? cfg.sample[street] : 0;
    if (!K || K >= left.length) return left;
    const step = left.length / K;
    let off = 0;
    for (const c of b) off = (off * 31 + c) % 997;
    const start = (off % 1000) / 1000 * step;
    const out = [];
    for (let j = 0; j < K; j++) out.push(left[Math.floor(start + j * step) % left.length]);
    return out;
  }

  function chance(street, b, inv, folded, allIn) {
    stats.chance++;
    const cards = dealt(street, b), children = [];
    for (const c of cards) children.push(startStreet(street + 1, b.concat([c]), inv, folded, allIn));
    // A (hand, hand, hand) triple is compatible with exactly N - 6 of the N cards left.
    // With a sample of K cards, scale by N / K so the average stays unbiased.
    const N = 52 - b.length;
    return { t: CHANCE, street: street + 1, inv: inv.slice(), folded: folded.slice(), cards, children, factor: N / (cards.length * (N - 6)) };
  }

  // Players who can still bet: in the hand and with chips behind.
  function actors(inv, folded) {
    let m = 0;
    for (let q = 0; q < NP; q++) if (!folded[q] && stack(inv, q) > 0) m |= bit(q);
    return m;
  }

  function startStreet(street, b, inv, folded, allIn) {
    const m = actors(inv, folded);
    if (allIn || (m & (m - 1)) === 0) {
      // Nobody (or only one player) can still bet: deal out the board.
      if (street === 2) return showdown(b, inv, folded);
      return chance(street, b, inv, folded, true);
    }
    let first = 0;
    while (!(m & bit(first))) first++;
    return action({ street, b, inv: inv.slice(), bets: [0, 0, 0], folded: folded.slice(), toAct: first, pending: m, raises: 0, lastInc: 0 });
  }

  function next(st) {
    if (st.pending === 0) {
      if (st.street === 2) return showdown(st.b, st.inv, st.folded);
      return chance(st.street, st.b, st.inv, st.folded, false);
    }
    let q = (st.toAct + 1) % NP;
    while (!(st.pending & bit(q))) q = (q + 1) % NP;
    return action({ ...st, toAct: q });
  }

  function action(st) {
    const p = st.toAct;
    const stackP = stack(st.inv, p);
    let maxBet = 0;
    for (let q = 0; q < NP; q++) if (!st.folded[q] && st.bets[q] > maxBet) maxBet = st.bets[q];
    const toCall = round2(maxBet - st.bets[p]);
    const pot = P0 + st.inv[0] + st.inv[1] + st.inv[2];
    const sz = cfg.sizes[st.street];
    const others = actors(st.inv, st.folded) & ~bit(p);
    const actions = [];
    const seen = new Set();
    const addAggro = (to, kind) => {
      to = round2(to);
      let add = round2(to - st.bets[p]);
      if (add >= stackP * cfg.allInThreshold || add >= stackP) { add = stackP; to = round2(st.bets[p] + stackP); }
      if (add <= 0) return;
      const key = to.toFixed(2);
      if (seen.has(key)) return;
      seen.add(key);
      actions.push({ kind: add >= stackP ? 'allin' : kind, to, add });
    };

    if (toCall <= 0) {
      actions.push({ kind: 'check', to: st.bets[p], add: 0 });
      if (stackP > 0 && others) {
        for (const s of sz.bet) addAggro(s.type === 'allin' ? st.bets[p] + stackP : st.bets[p] + s.v * pot, 'bet');
        if (cfg.addAllIn) addAggro(st.bets[p] + stackP, 'bet');
      }
    } else {
      actions.push({ kind: 'fold', to: st.bets[p], add: 0 });
      const callAdd = Math.min(toCall, stackP);
      actions.push({ kind: 'call', to: round2(st.bets[p] + callAdd), add: callAdd });
      if (stackP > toCall && others && st.raises < cfg.maxRaises) {
        const minTo = maxBet + Math.max(st.lastInc, toCall);
        for (const s of sz.raise) {
          let to;
          if (s.type === 'allin') to = st.bets[p] + stackP;
          else if (s.type === 'pct') to = maxBet + s.v * (pot + toCall);
          else to = maxBet * s.v;
          if (to < minTo) to = minTo;
          addAggro(to, 'raise');
        }
        if (cfg.addAllIn) addAggro(st.bets[p] + stackP, 'raise');
      }
    }

    stats.action++;
    stats.actionSlots[p] += actions.length;
    const node = {
      t: ACTION, player: p, street: st.street, inv: st.inv.slice(), bets: st.bets.slice(), folded: st.folded.slice(),
      actions, children: new Array(actions.length),
    };

    actions.forEach((a, k) => {
      const pending = st.pending & ~bit(p);
      if (a.kind === 'fold') {
        const folded = st.folded.slice();
        folded[p] = 1;
        const alive = [0, 1, 2].filter((q) => !folded[q]);
        node.children[k] = alive.length === 1 ? fold(alive[0], st.inv, folded) : next({ ...st, folded, pending });
      } else if (a.kind === 'check') {
        node.children[k] = next({ ...st, pending });
      } else {
        const inv = st.inv.slice(), bets = st.bets.slice();
        inv[p] = round2(inv[p] + a.add);
        bets[p] = a.to;
        if (a.kind === 'call') {
          node.children[k] = next({ ...st, inv, bets, pending });
        } else {
          // A bet or raise reopens the action for everyone else who can still bet.
          const reopen = actors(inv, st.folded) & ~bit(p);
          node.children[k] = next({
            ...st, inv, bets, pending: reopen,
            raises: toCall > 0 ? st.raises + 1 : st.raises,
            lastInc: Math.max(round2(a.to - maxBet), st.lastInc),
          });
        }
      }
    });
    return node;
  }

  const root = startStreet(firstStreet, board.slice(), [0, 0, 0], [0, 0, 0], false);
  return { root, stats };
}
