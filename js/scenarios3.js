// Three-handed (multiway) spots. Players are listed in postflop order: first to act first.
// Ranges are illustrative, like the heads-up library's.
import { parseRange } from './range.js';
import { parseSizes } from './tree.js';

export const SCENARIOS3 = [
  {
    id: 'mw-btn-sb-bb-100',
    name: 'Pot 3 người: BTN mở, SB call, BB call (100bb)',
    desc: 'BTN mở 2.5bb, SB call, BB call. Pot 7.5bb, stack còn 97.5bb (SPR ≈ 13). Sau flop SB đi trước, rồi BB, BTN đi sau cùng.',
    players: [
      {
        label: 'SB',
        range: '22-99, TT:0.5, A2s-ATs, AJs:0.5, K9s-KJs, KQs:0.5, Q9s+, J9s+, T8s+, 97s+, 86s+, 76s, 65s, ATo:0.5, AJo:0.5, KJo:0.5, KQo:0.5, QJo:0.3',
      },
      {
        label: 'BB',
        range: '22-99, TT:0.5, A2s-AJs, AQs:0.4, K2s-KQs, Q4s+, J6s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A7o-AJo, AQo:0.5, K9o-KQo, Q9o+, J9o+, T9o, 98o:0.5',
      },
      {
        label: 'BTN',
        range: '22+, A2s+, K2s+, Q3s+, J5s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o:0.5',
      },
    ],
    pot: 7.5,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
    // Turn and river: a spread of 12 turn cards and 8 river cards per turn instead of every
    // card (96 runouts instead of 2352), so the tree fits in memory. See tree3.js.
    sample: [12, 8],
  },
  {
    id: 'mw-co-btn-bb-100',
    name: 'Pot 3 người: CO mở, BTN call, BB call (100bb)',
    desc: 'CO mở 2.5bb, BTN call, SB fold, BB call. Pot 8bb, stack còn 97.5bb (SPR ≈ 12). Sau flop BB đi trước, rồi CO, BTN đi sau cùng.',
    players: [
      {
        label: 'BB',
        range: '22-99, TT:0.7, JJ:0.5, QQ:0.2, A2s-A9s, ATs:0.8, AJs:0.6, AQs:0.4, K5s-KJs, KQs:0.6, Q6s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 53s+, 43s, A8o-AJo, AQo:0.5, KTo-KQo, QTo+, JTo, T9o:0.5, 98o:0.3',
      },
      {
        label: 'CO',
        range: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo',
      },
      {
        label: 'BTN',
        range: '22-99, TT:0.6, JJ:0.4, A2s-A9s, ATs:0.6, AJs:0.4, AQs:0.3, K9s-KJs, KQs:0.5, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, ATo-AJo, AQo:0.3, KJo-KQo, QJo',
      },
    ],
    pot: 8,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
    sample: [12, 8],
  },
  // HJ and UTG opens called by the BTN and the BB: the same tree as CO–BTN–BB.
  ...[
    ['hj', 'HJ', 'CO fold, BTN call, SB fold, BB call',
      '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s:0.5, ATo+, KJo+, QJo, A9o:0.5, KTo:0.5',
      '22-99, TT:0.5, JJ:0.3, A9s, ATs:0.6, AJs:0.4, AQs:0.3, A5s-A4s:0.5, K9s-KJs, KQs:0.5, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s:0.5, AJo:0.5, AQo:0.3, KQo:0.6',
      '22-99, TT:0.7, JJ:0.6, QQ:0.3, A2s-A9s, ATs:0.8, AJs:0.6, AQs:0.5, K5s-KJs, KQs:0.7, Q7s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 53s+, 43s, A9o-AJo, AQo:0.6, KTo-KQo, QTo+, JTo, T9o:0.4'],
    ['utg', 'UTG', 'HJ và CO fold, BTN call, SB fold, BB call',
      '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5',
      '22-99, TT:0.6, JJ:0.4, QQ:0.2, ATs:0.6, AJs:0.6, AQs:0.4, A5s:0.4, KTs-KJs, KQs:0.6, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AQo:0.3, KQo:0.4',
      '22-99, TT:0.8, JJ:0.7, QQ:0.4, A2s-A9s, ATs:0.9, AJs:0.7, AQs:0.6, K6s-KJs, KQs:0.8, Q8s+, J8s+, T7s+, 97s+, 86s+, 75s+, 64s+, 54s, A9o-AJo, AQo:0.7, KTo-KQo, QTo+, JTo'],
  ].map(([id, P, line, open, btn, bb]) => ({
    id: `mw-${id}-btn-bb-100`,
    name: `Pot 3 người: ${P} mở, BTN call, BB call (100bb)`,
    desc: `${P} mở 2.5bb, ${line}. Pot 8bb, stack còn 97.5bb (SPR ≈ 12). Sau flop BB đi trước, rồi ${P}, BTN đi sau cùng.`,
    players: [{ label: 'BB', range: bb }, { label: P, range: open }, { label: 'BTN', range: btn }],
    pot: 8,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
    sample: [12, 8],
  })),
];

export function getScenario3(id) {
  const sc = SCENARIOS3.find((s) => s.id === id);
  if (!sc) throw new Error(`Không có scenario 3 người "${id}"`);
  return sc;
}

export function scenarioCfg3(sc, board) {
  return {
    board: board.slice(),
    ranges: sc.players.map((p) => parseRange(p.range)),
    startingPot: sc.pot,
    effectiveStack: sc.stack,
    sizes: sc.sizes.map((s) => ({ bet: parseSizes(s.bet), raise: parseSizes(s.raise) })),
    addAllIn: sc.addAllIn,
    allInThreshold: sc.allInThreshold,
    maxRaises: sc.maxRaises,
    sample: sc.sample || null,
  };
}
