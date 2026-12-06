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
