// Scenarios for the pre-solved flop library. Range strings are frozen here so that
// later edits to the UI presets never silently change what a library was solved for.
import { parseRange } from './range.js';
import { parseSizes } from './tree.js';

export const SCENARIOS = [
  {
    id: '3bet-bb-btn-100',
    name: 'Pot 3-bet: BB 3-bet, BTN call (100bb)',
    desc: 'BTN mở 2.5bb, BB 3-bet lên 11bb, BTN call. Pot 22.5bb, stack còn 89bb (SPR ≈ 4).',
    oop: { label: 'BB (3-bet)', range: 'TT+, AQs+, AKo, A5s-A4s, KJs+, QJs, JTs, 76s, 65s' },
    ip: { label: 'BTN (call 3-bet)', range: '22-JJ, AJs-AQs, ATs, KQs, KJs, QJs, JTs, T9s, 98s, 87s, AQo, AJo, KQo' },
    pot: 22.5,
    stack: 89,
    // [flop, turn, river] x {bet, raise}; same for both players.
    sizes: [
      { bet: '33, 75', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: 'srp-btn-bb-100',
    name: 'Pot thường (SRP): BTN mở, BB call (100bb)',
    desc: 'BTN mở 2.5bb, SB fold, BB call. Pot 5.5bb, stack còn 97.5bb (SPR ≈ 18).',
    oop: {
      label: 'BB (call)',
      range: '22-99, TT:0.6, JJ:0.4, QQ:0.15, A2s-ATs, AJs:0.7, AQs:0.4, K2s-KTs, KJs:0.7, KQs:0.5, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 63s+, 52s+, 42s+, 32s, '
        + 'A2o-ATo, AJo:0.8, AQo:0.5, K7o-KJo, KQo:0.6, Q8o+, J8o+, T8o+, 97o+, 87o, 76o, 65o:0.5',
    },
    ip: {
      label: 'BTN (mở)',
      range: '22+, A2s+, K2s+, Q3s+, J5s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o:0.5',
    },
    pot: 5.5,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: '4bet-btn-bb-100',
    name: 'Pot 4-bet: BTN 4-bet, BB call (100bb)',
    desc: 'BTN mở 2.5bb, BB 3-bet 11bb, BTN 4-bet 24bb, BB call. Pot 48.5bb, stack còn 76bb (SPR ≈ 1.6).',
    oop: { label: 'BB (call 4-bet)', range: 'QQ-JJ, TT:0.5, AKs:0.5, AQs, AKo:0.6, KQs:0.5, AJs:0.3, A5s:0.3' },
    ip: { label: 'BTN (4-bet)', range: 'QQ+, JJ:0.3, AKs, AKo, A5s-A4s:0.6, A3s:0.3, K9s:0.3, KTs:0.2' },
    pot: 48.5,
    stack: 76,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '50', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: 'srp-co-bb-100',
    name: 'Pot thường (SRP): CO mở, BB call (100bb)',
    desc: 'CO mở 2.5bb, BTN và SB fold, BB call. Pot 5.5bb, stack còn 97.5bb (SPR ≈ 18).',
    oop: {
      label: 'BB (call)',
      range: '22-99, TT:0.7, JJ:0.5, QQ:0.2, A2s-A9s, ATs:0.8, AJs:0.6, AQs:0.4, K5s-KJs, KQs:0.6, Q6s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 53s+, 43s, '
        + 'A8o-AJo, AQo:0.5, KTo-KQo, QTo+, JTo, T9o:0.5, 98o:0.3',
    },
    ip: {
      label: 'CO (mở)',
      range: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo',
    },
    pot: 5.5,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: '3bet-sb-btn-100',
    name: 'Pot 3-bet: SB 3-bet, BTN call (100bb)',
    desc: 'BTN mở 2.5bb, SB 3-bet lên 11bb, BB fold, BTN call. Pot 23bb, stack còn 89bb (SPR ≈ 3.9).',
    oop: { label: 'SB (3-bet)', range: 'TT+, 99:0.5, AJs+, ATs:0.5, A5s-A4s, KQs, KJs:0.5, QJs:0.5, JTs:0.5, AQo+, AJo:0.3' },
    ip: { label: 'BTN (call 3-bet)', range: '22-99, TT:0.6, JJ:0.3, A9s-AJs, AQs:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s, AJo:0.6, AQo:0.5, KQo:0.6' },
    pot: 23,
    stack: 89,
    sizes: [
      { bet: '33, 75', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: 'srp-sb-bb-100',
    name: 'Pot thường (SRP): SB mở 3bb, BB call (100bb)',
    desc: 'Mọi người fold tới SB, SB mở 3bb, BB call. Pot 6bb, stack còn 97bb (SPR ≈ 16). SB đánh trước sau flop.',
    oop: {
      label: 'SB (mở)',
      range: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K7o+, Q9o+, J9o+, T9o, 98o',
    },
    ip: {
      label: 'BB (call)',
      range: '22-99, TT:0.5, JJ:0.3, A2s-ATs, AJs:0.5, K2s-KJs, KQs:0.5, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, '
        + 'A2o-AJo, AQo:0.4, K5o-KQo, Q8o+, J8o+, T8o+, 97o+, 87o, 76o:0.5',
    },
    pot: 6,
    stack: 97,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
];

export function getScenario(id) {
  const sc = SCENARIOS.find((s) => s.id === id);
  if (!sc) throw new Error(`Không có scenario "${id}"`);
  return sc;
}

/** Solver config for a scenario on a given board. */
export function scenarioCfg(sc, board) {
  const street = (s) => ({ bet: parseSizes(s.bet), raise: parseSizes(s.raise) });
  const sizes = sc.sizes.map(street);
  return {
    board: board.slice(),
    ranges: [parseRange(sc.oop.range), parseRange(sc.ip.range)],
    startingPot: sc.pot,
    effectiveStack: sc.stack,
    sizes: [sizes, sizes],
    addAllIn: sc.addAllIn,
    allInThreshold: sc.allInThreshold,
    maxRaises: sc.maxRaises,
  };
}

/** Values for the solver form, to re-solve or explore the same spot by hand. */
export function scenarioUi(sc, boardText) {
  const sz = [];
  for (const s of sc.sizes) sz.push(s.bet, s.raise, s.bet, s.raise);
  return {
    range0: sc.oop.range, range1: sc.ip.range, preset0: '', preset1: '',
    board: boardText, pot: String(sc.pot), stack: String(sc.stack), sizes: sz,
    addAllIn: sc.addAllIn, allInThreshold: String(Math.round(sc.allInThreshold * 100)), maxRaises: String(sc.maxRaises),
  };
}
