// Game tree for heads-up postflop no-limit hold'em.
// Player 0 = OOP (acts first on every street), player 1 = IP.

export const ACTION = 0, CHANCE = 1, FOLD = 2, SHOWDOWN = 3;
export const STREET_NAMES = ['Flop', 'Turn', 'River'];

const round2 = (x) => Math.round(x * 100) / 100;

/**
 * Parse bet size list like "33, 75, a" or "60, 2.5x, a".
 * Returns [{type:'pct', v:0.33} | {type:'x', v:2.5} | {type:'allin'}].
 */
export function parseSizes(str) {
  const out = [];
  for (const raw of String(str || '').split(/[,\s]+/).filter(Boolean)) {
    const t = raw.toLowerCase();
    if (t === 'a' || t === 'allin' || t === 'all-in') out.push({ type: 'allin' });
    else if (t.endsWith('x')) {
      const v = parseFloat(t);
      if (!(v > 1)) throw new Error(`Size không hợp lệ: "${raw}" (hệ số x phải > 1)`);
      out.push({ type: 'x', v });
    } else {
      const v = parseFloat(t.replace('%', ''));
      if (!(v > 0)) throw new Error(`Size không hợp lệ: "${raw}"`);
      out.push({ type: 'pct', v: v / 100 });
    }
  }
  return out;
}

/**
 * Build the betting tree.
 * cfg = {
 *   board: number[] (3..5 cards), startingPot, effectiveStack,
 *   sizes: [ [ {bet, raise} x3 streets ] for OOP, [...] for IP ]  (parsed lists),
 *   addAllIn: bool, allInThreshold: 0..1, maxRaises: int
 * }
 * makeShowdown(board) -> context object attached to showdown nodes.
 */
export function buildTree(cfg, makeShowdown) {
  const { board, startingPot: P0, effectiveStack: S } = cfg;
  const firstStreet = board.length - 3;
  const stats = { action: 0, chance: 0, terminal: 0, actionSlots: [0, 0] };

  function terminalFold(winner, inv) {
    stats.terminal++;
    return { t: FOLD, winner, inv: inv.slice() };
  }

  function showdown(b, inv) {
    stats.terminal++;
    return { t: SHOWDOWN, inv: inv.slice(), ctx: makeShowdown(b) };
  }

  function chance(street, b, inv, allIn) {
    // Deal the next street's card.
    stats.chance++;
    const cards = [];
    const children = [];
    for (let c = 0; c < 52; c++) {
      if (b.includes(c)) continue;
      cards.push(c);
      const nb = b.concat([c]);
      children.push(startStreet(street + 1, nb, inv, allIn));
    }
    // Each (hand, hand) matchup is compatible with exactly (52 - |board| - 4) cards.
    return { t: CHANCE, street: street + 1, inv: inv.slice(), cards, children, factor: 1 / (52 - b.length - 4) };
  }

  function startStreet(street, b, inv, allIn) {
    if (allIn) {
      if (street === 2) return showdown(b, inv);
      return chance(street, b, inv, true);
    }
    return action({ street, b, inv: inv.slice(), bets: [0, 0], toAct: 0, raises: 0, lastInc: 0 });
  }

  function endStreet(st, allIn) {
    if (st.street === 2) return showdown(st.b, st.inv);
    return chance(st.street, st.b, st.inv, allIn);
  }

  function action(st) {
    const p = st.toAct, o = 1 - p;
    const stackP = round2(S - st.inv[p]);
    const stackO = round2(S - st.inv[o]);
    const pot = P0 + st.inv[0] + st.inv[1];
    const toCall = round2(st.bets[o] - st.bets[p]);
    const sz = cfg.sizes[p][st.street];
    const actions = []; // {kind, to (street bet total after action), label}
    const seen = new Set();
    const addAggro = (to, kind) => {
      to = round2(to);
      let add = round2(to - st.bets[p]);
      if (add >= stackP * cfg.allInThreshold || add >= stackP) { add = stackP; to = round2(st.bets[p] + stackP); }
      if (add <= 0) return;
      const isAllIn = add >= stackP;
      const key = to.toFixed(2);
      if (seen.has(key)) return;
      seen.add(key);
      actions.push({ kind: isAllIn ? 'allin' : kind, to, add });
    };

    if (toCall <= 0) {
      actions.push({ kind: 'check', to: st.bets[p], add: 0 });
      if (stackP > 0) {
        for (const s of sz.bet) {
          if (s.type === 'allin') addAggro(st.bets[p] + stackP, 'bet');
          else if (s.type === 'pct') addAggro(st.bets[p] + s.v * pot, 'bet');
          else addAggro(st.bets[p] + s.v * pot, 'bet'); // "1.5x" on a bet = 150% pot
        }
        if (cfg.addAllIn) addAggro(st.bets[p] + stackP, 'bet');
      }
    } else {
      actions.push({ kind: 'fold', to: st.bets[p], add: 0 });
      const callAdd = Math.min(toCall, stackP);
      actions.push({ kind: 'call', to: round2(st.bets[p] + callAdd), add: callAdd });
      if (stackP > toCall && stackO > 0 && st.raises < cfg.maxRaises) {
        const minTo = st.bets[o] + Math.max(st.lastInc, toCall);
        for (const s of sz.raise) {
          let to;
          if (s.type === 'allin') to = st.bets[p] + stackP;
          else if (s.type === 'pct') to = st.bets[o] + s.v * (pot + toCall);
          else to = st.bets[o] * s.v;
          if (to < minTo) to = minTo;
          addAggro(to, 'raise');
        }
        if (cfg.addAllIn) addAggro(st.bets[p] + stackP, 'raise');
      }
    }

    stats.action++;
    stats.actionSlots[p] += actions.length;
    const node = {
      t: ACTION, player: p, street: st.street, inv: st.inv.slice(), bets: st.bets.slice(),
      actions, children: new Array(actions.length),
    };

    actions.forEach((a, k) => {
      if (a.kind === 'fold') {
        node.children[k] = terminalFold(o, st.inv);
      } else if (a.kind === 'check') {
        if (p === 0) node.children[k] = action({ ...st, toAct: 1 });
        else node.children[k] = endStreet(st, false);
      } else if (a.kind === 'call') {
        const inv = st.inv.slice();
        const bets = st.bets.slice();
        inv[p] = round2(inv[p] + a.add);
        bets[p] = a.to;
        const allIn = round2(S - inv[p]) <= 0 || round2(S - inv[o]) <= 0;
        node.children[k] = endStreet({ ...st, inv, bets }, allIn);
      } else {
        const inv = st.inv.slice();
        const bets = st.bets.slice();
        inv[p] = round2(inv[p] + a.add);
        bets[p] = a.to;
        const inc = round2(a.to - st.bets[o]);
        node.children[k] = action({
          ...st, inv, bets, toAct: o,
          raises: toCall > 0 ? st.raises + 1 : st.raises,
          lastInc: Math.max(inc, st.lastInc),
        });
      }
    });
    return node;
  }

  const root = startStreet(firstStreet, board.slice(), [0, 0], false);
  return { root, stats };
}

export function actionLabel(a) {
  const amt = (x) => (Math.round(x * 100) / 100).toString();
  switch (a.kind) {
    case 'check': return 'Check';
    case 'fold': return 'Fold';
    case 'call': return `Call ${amt(a.add)}`;
    case 'bet': return `Bet ${amt(a.to)}`;
    case 'raise': return `Raise ${amt(a.to)}`;
    case 'allin': return `All-in ${amt(a.to)}`;
    default: return a.kind;
  }
}
