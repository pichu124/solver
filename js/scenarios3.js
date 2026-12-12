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
