// Scenarios for the pre-solved flop library. Range strings are frozen here so that
// later edits to the UI presets never silently change what a library was solved for.
import { parseRange } from './range.js';
import { parseSizes } from './tree.js';
import { RK_RANGES } from './ranges-rk.js';
import { ANTE_RANGES } from './ranges-ante.js';

// Ranges shared by a standard spot and its version with more bet sizes.
const SRP_BTN_BB = {
  oop: '22-99, TT:0.6, JJ:0.4, QQ:0.15, A2s-ATs, AJs:0.7, AQs:0.4, K2s-KTs, KJs:0.7, KQs:0.5, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 63s+, 52s+, 42s+, 32s, '
    + 'A2o-ATo, AJo:0.8, AQo:0.5, K7o-KJo, KQo:0.6, Q8o+, J8o+, T8o+, 97o+, 87o, 76o, 65o:0.5',
  ip: '22+, A2s+, K2s+, Q3s+, J5s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o:0.5',
};
const BET3_BB_BTN = {
  oop: 'TT+, AQs+, AKo, A5s-A4s, KJs+, QJs, JTs, 76s, 65s',
  ip: '22-JJ, AJs-AQs, ATs, KQs, KJs, QJs, JTs, T9s, 98s, 87s, AQo, AJo, KQo',
};

// SB limp, BB check: the same illustrative ranges at every stack depth.
const LIMP_SB_BB = {
  oop: '22-99, TT:0.6, JJ:0.4, QQ:0.2, A2s-AJs, AQs:0.4, K2s+, Q2s+, J2s+, T3s+, 95s+, 84s+, 74s+, 63s+, 53s+, 43s, 32s:0.5, A2o-AJo, AQo:0.3, K2o+, Q5o+, J7o+, T7o+, 97o+, 86o+, 76o, 65o:0.5',
  ip: '22, 33:0.7, 44:0.5, K2s-K4s, Q2s-Q7s, J2s-J7s, T2s-T7s, 92s-96s, 82s-85s, 72s-74s, 62s-64s, 52s-53s, 42s-43s, 32s, 54s:0.5, A6o, A5o-A4o:0.5, A3o-A2o, K9o:0.5, K2o-K8o, Q2o-Q9o, J2o-J9o, T9o:0.6, T2o-T8o, 92o+, 82o+, 72o+, 62o+, 52o+, 42o+, 32o',
};

// Open and 4-bet ranges reused by the spots added to complete the 100bb tree; they
// match the strings in the older UTG, HJ and CO spots.
const UTG_OPEN = '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5';
const HJ_OPEN = '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s:0.5, ATo+, KJo+, QJo, A9o:0.5, KTo:0.5';
const CO_OPEN = '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo';
const UTG_4BET = 'KK+, QQ:0.6, JJ:0.2, AKs, AKo:0.7, AQs:0.2, A5s:0.4';
const HJ_4BET = 'QQ+, JJ:0.3, AKs, AKo, AQs:0.3, A5s:0.5, A4s:0.3';

export const SCENARIOS = [
  {
    id: '3bet-bb-btn-100',
    name: 'Pot 3-bet: BB 3-bet, BTN call (100bb)',
    desc: 'BTN mở 2.5bb, BB 3-bet lên 11bb, BTN call. Pot 22.5bb, stack còn 89bb (SPR ≈ 4).',
    oop: { label: 'BB (3-bet)', range: BET3_BB_BTN.oop },
    ip: { label: 'BTN (call 3-bet)', range: BET3_BB_BTN.ip },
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
      range: SRP_BTN_BB.oop,
    },
    ip: {
      label: 'BTN (mở)',
      range: SRP_BTN_BB.ip,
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
  // Expansion, most frequent spots first (6-max 100bb cash): HJ and UTG single-raised pots,
  // then 3-bet pots against a CO open, then the BTN flat vs CO.
  {
    id: 'srp-hj-bb-100',
    name: 'Pot thường (SRP): HJ mở, BB call (100bb)',
    desc: 'HJ mở 2.5bb, CO, BTN và SB fold, BB call. Pot 5.5bb, stack còn 97.5bb (SPR ≈ 18).',
    oop: {
      label: 'BB (call)',
      range: '22-99, TT:0.75, JJ:0.6, QQ:0.25, A2s-A9s, ATs:0.8, AJs:0.7, AQs:0.5, K6s-KJs, KQs:0.7, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, '
        + 'A9o-AJo, AQo:0.6, KTo-KQo, QJo, QTo:0.6, JTo:0.6',
    },
    ip: {
      label: 'HJ (mở)',
      range: '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s:0.5, ATo+, KJo+, QJo, A9o:0.5, KTo:0.5',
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
    id: '3bet-btn-co-100',
    name: 'Pot 3-bet: BTN 3-bet, CO call (100bb)',
    desc: 'CO mở 2.5bb, BTN 3-bet lên 8bb, SB và BB fold, CO call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). CO đánh trước sau flop.',
    oop: { label: 'CO (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, A9s-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s, AJo:0.6, AQo:0.6, KQo:0.6' },
    ip: {
      label: 'BTN (3-bet)',
      range: 'QQ+, JJ:0.6, TT:0.3, AKs, AQs, AJs:0.6, ATs:0.4, A5s-A4s, A3s:0.5, KQs, KJs:0.6, KTs:0.4, QJs:0.4, JTs:0.4, T9s:0.3, 98s:0.3, AKo, AQo:0.7, AJo:0.3, KQo:0.4',
    },
    pot: 17.5,
    stack: 92,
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
    id: 'srp-utg-bb-100',
    name: 'Pot thường (SRP): UTG mở, BB call (100bb)',
    desc: 'UTG mở 2.5bb, mọi người fold tới BB, BB call. Pot 5.5bb, stack còn 97.5bb (SPR ≈ 18).',
    oop: {
      label: 'BB (call)',
      range: '22-99, TT:0.8, JJ:0.7, QQ:0.3, A2s-A9s, ATs:0.9, AJs:0.8, AQs:0.6, K7s-KJs, KQs:0.8, Q9s+, J9s+, T8s+, 98s, 87s, 76s, 65s, 54s, '
        + 'ATo-AJo, AQo:0.7, KJo-KQo, QJo:0.7',
    },
    ip: {
      label: 'UTG (mở)',
      range: '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5',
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
    id: '3bet-bb-co-100',
    name: 'Pot 3-bet: BB 3-bet, CO call (100bb)',
    desc: 'CO mở 2.5bb, BTN và SB fold, BB 3-bet lên 11bb, CO call. Pot 22.5bb, stack còn 89bb (SPR ≈ 4).',
    oop: {
      label: 'BB (3-bet)',
      range: 'QQ+, JJ:0.7, TT:0.4, AKs, AQs, AJs:0.6, ATs:0.4, A5s-A4s, A3s:0.5, KQs, KJs:0.5, KTs:0.3, QJs:0.4, JTs:0.4, 76s:0.3, 65s:0.3, AKo, AQo:0.6, AJo:0.3, KQo:0.3',
    },
    ip: { label: 'CO (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, A9s-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s, AJo:0.7, AQo:0.6, KQo:0.7, KJo:0.3' },
    pot: 22.5,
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
    id: 'srp-co-btn-100',
    name: 'Pot thường (SRP): CO mở, BTN call (100bb)',
    desc: 'CO mở 2.5bb, BTN call, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). CO đánh trước sau flop.',
    oop: { label: 'CO (mở)', range: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo' },
    ip: {
      label: 'BTN (call)',
      range: '22-99, TT:0.6, JJ:0.4, A2s-A9s, ATs:0.6, AJs:0.4, AQs:0.3, K9s-KJs, KQs:0.5, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, ATo-AJo, AQo:0.3, KJo-KQo, QJo',
    },
    pot: 6.5,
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
    id: '3bet-sb-co-100',
    name: 'Pot 3-bet: SB 3-bet, CO call (100bb)',
    desc: 'CO mở 2.5bb, BTN fold, SB 3-bet lên 11bb, BB fold, CO call. Pot 23bb, stack còn 89bb (SPR ≈ 3.9).',
    oop: { label: 'SB (3-bet)', range: 'TT+, 99:0.5, AJs+, ATs:0.6, A5s-A4s, KQs, KJs:0.6, QJs:0.5, JTs:0.4, AQo+, AJo:0.4, KQo:0.3' },
    ip: { label: 'CO (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, A9s-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s, AJo:0.6, AQo:0.6, KQo:0.6' },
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
  // Second expansion, by frequency: the blind-battle 3-bet pot, then HJ and UTG opens
  // against the BTN (flat and 3-bet) and the BB 3-bet vs HJ.
  {
    id: '3bet-bb-sb-100',
    name: 'Pot 3-bet: BB 3-bet, SB call (100bb)',
    desc: 'Mọi người fold tới SB, SB mở 3bb, BB 3-bet lên 10bb, SB call. Pot 20bb, stack còn 90bb (SPR ≈ 4.5). SB đánh trước sau flop.',
    oop: {
      label: 'SB (call 3-bet)',
      range: '22-TT, JJ:0.5, A2s-AJs, AQs:0.5, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A9o-AJo, AQo:0.5, KTo+, QTo+, JTo',
    },
    ip: {
      label: 'BB (3-bet)',
      range: 'TT+, 99:0.5, A9s+, A5s-A2s, KTs+, K9s:0.3, QTs+, J9s+, T9s:0.5, 98s:0.3, 87s:0.3, 76s:0.3, ATo+, KJo+, QJo:0.4',
    },
    pot: 20,
    stack: 90,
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
    id: 'srp-hj-btn-100',
    name: 'Pot thường (SRP): HJ mở, BTN call (100bb)',
    desc: 'HJ mở 2.5bb, CO fold, BTN call, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). HJ đánh trước sau flop.',
    oop: { label: 'HJ (mở)', range: '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s:0.5, ATo+, KJo+, QJo, A9o:0.5, KTo:0.5' },
    ip: {
      label: 'BTN (call)',
      range: '22-99, TT:0.5, JJ:0.3, A9s-ATs, AJs:0.5, AQs:0.3, A5s-A4s:0.5, KTs-KJs, KQs:0.5, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s, AJo:0.7, AQo:0.3, KQo:0.7',
    },
    pot: 6.5,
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
    id: '3bet-btn-hj-100',
    name: 'Pot 3-bet: BTN 3-bet, HJ call (100bb)',
    desc: 'HJ mở 2.5bb, CO fold, BTN 3-bet lên 8bb, SB và BB fold, HJ call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). HJ đánh trước sau flop.',
    oop: { label: 'HJ (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, ATs-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AQo:0.6, AJo:0.4, KQo:0.5' },
    ip: {
      label: 'BTN (3-bet)',
      range: 'QQ+, JJ:0.6, TT:0.3, AKs, AQs, AJs:0.5, ATs:0.3, A5s-A4s, A3s:0.3, KQs, KJs:0.5, QJs:0.3, JTs:0.3, T9s:0.2, AKo, AQo:0.6, AJo:0.2, KQo:0.3',
    },
    pot: 17.5,
    stack: 92,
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
    id: '3bet-bb-hj-100',
    name: 'Pot 3-bet: BB 3-bet, HJ call (100bb)',
    desc: 'HJ mở 2.5bb, CO, BTN và SB fold, BB 3-bet lên 11bb, HJ call. Pot 22.5bb, stack còn 89bb (SPR ≈ 4).',
    oop: {
      label: 'BB (3-bet)',
      range: 'QQ+, JJ:0.6, TT:0.3, AKs, AQs, AJs:0.5, ATs:0.3, A5s-A4s, A3s:0.4, KQs, KJs:0.4, QJs:0.3, JTs:0.3, 76s:0.3, 65s:0.3, AKo, AQo:0.5, AJo:0.2, KQo:0.2',
    },
    ip: { label: 'HJ (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, ATs-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AQo:0.6, AJo:0.5, KQo:0.6' },
    pot: 22.5,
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
    id: 'srp-utg-btn-100',
    name: 'Pot thường (SRP): UTG mở, BTN call (100bb)',
    desc: 'UTG mở 2.5bb, HJ và CO fold, BTN call, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). UTG đánh trước sau flop.',
    oop: { label: 'UTG (mở)', range: '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5' },
    ip: {
      label: 'BTN (call)',
      range: '22-99, TT:0.6, JJ:0.4, QQ:0.2, ATs-AJs, AQs:0.4, A5s-A4s:0.4, KTs-KJs, KQs:0.6, QTs+, JTs, T9s, 98s, 87s, 76s, 65s:0.5, AQo:0.4, KQo:0.5',
    },
    pot: 6.5,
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
    id: '3bet-btn-utg-100',
    name: 'Pot 3-bet: BTN 3-bet, UTG call (100bb)',
    desc: 'UTG mở 2.5bb, HJ và CO fold, BTN 3-bet lên 8bb, SB và BB fold, UTG call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). UTG đánh trước sau flop.',
    oop: { label: 'UTG (call 3-bet)', range: '22-JJ, QQ:0.5, KK:0.2, AJs, AQs:0.7, AKs:0.3, ATs:0.6, A5s:0.4, KTs+, QJs, QTs:0.5, JTs, T9s:0.6, 98s:0.5, AQo:0.6, AKo:0.3, KQo:0.4' },
    ip: {
      label: 'BTN (3-bet)',
      range: 'QQ+, JJ:0.5, TT:0.2, AKs, AQs:0.7, AJs:0.3, A5s:0.7, A4s:0.5, KQs:0.6, KJs:0.3, QJs:0.2, AKo, AQo:0.4',
    },
    pot: 17.5,
    stack: 92,
    sizes: [
      { bet: '33, 75', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Blind battle with a limp: folds to the SB, who limps; the BB raises (isolates) and
  // the SB calls. The BB is the first raiser, so this spot sits in the BB group.
  {
    id: 'iso-bb-sb-100',
    name: 'Pot SB limp: SB limp, BB raise 4bb, SB call (100bb)',
    desc: 'Mọi người fold tới SB, SB limp (call 1bb), BB raise lên 4bb, SB call. Pot 8bb, stack còn 96bb (SPR ≈ 12). SB đánh trước sau flop.',
    oop: {
      label: 'SB (limp rồi call)',
      range: '22-99, TT:0.6, JJ:0.4, QQ:0.2, A2s-AJs, AQs:0.4, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, 43s:0.5, '
        + 'A2o-AJo, AQo:0.3, K8o+, Q9o+, J9o+, T9o, 98o:0.5',
    },
    ip: {
      label: 'BB (raise vs limp)',
      range: '55+, 44:0.5, 33:0.3, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s:0.5, '
        + 'A7o+, A5o-A4o:0.5, KTo+, K9o:0.5, QTo+, JTo, T9o:0.4',
    },
    pot: 8,
    stack: 96,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Third expansion, run on GitHub Actions (.github/workflows/solve-library.yml).
  {
    id: '4bet-co-btn-100',
    name: 'Pot 4-bet: CO 4-bet, BTN call (100bb)',
    desc: 'CO mở 2.5bb, BTN 3-bet 8bb, SB và BB fold, CO 4-bet 20bb, BTN call. Pot 41.5bb, stack còn 80bb (SPR ≈ 1.9). CO đánh trước sau flop.',
    oop: { label: 'CO (4-bet)', range: 'QQ+, JJ:0.4, AKs, AKo, AQs:0.3, A5s:0.5, A4s:0.4, KQs:0.2' },
    ip: { label: 'BTN (call 4-bet)', range: 'KK:0.2, QQ:0.7, JJ:0.6, TT:0.3, AKs:0.5, AKo:0.4, AQs:0.7, AJs:0.3, KQs:0.4, A5s:0.3' },
    pot: 41.5,
    stack: 80,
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
    id: '3bet-sb-utg-100',
    name: 'Pot 3-bet: SB 3-bet, UTG call (100bb)',
    desc: 'UTG mở 2.5bb, HJ, CO và BTN fold, SB 3-bet lên 11bb, BB fold, UTG call. Pot 23bb, stack còn 89bb (SPR ≈ 3.9).',
    oop: { label: 'SB (3-bet)', range: 'QQ+, JJ:0.7, TT:0.3, AKs, AQs, AJs:0.4, A5s:0.6, A4s:0.4, KQs:0.7, KJs:0.2, AKo, AQo:0.3' },
    ip: { label: 'UTG (call 3-bet)', range: '55-JJ, 44:0.5, 33:0.3, QQ:0.6, KK:0.2, ATs-AJs, AQs:0.7, AKs:0.3, A5s:0.4, KJs+, QJs, JTs, T9s:0.5, 98s:0.3, AQo:0.6, AKo:0.3, KQo:0.4' },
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
    id: '3bet-sb-hj-100',
    name: 'Pot 3-bet: SB 3-bet, HJ call (100bb)',
    desc: 'HJ mở 2.5bb, CO và BTN fold, SB 3-bet lên 11bb, BB fold, HJ call. Pot 23bb, stack còn 89bb (SPR ≈ 3.9).',
    oop: { label: 'SB (3-bet)', range: 'QQ+, JJ:0.8, TT:0.5, 99:0.2, AKs, AQs, AJs:0.6, ATs:0.3, A5s-A4s:0.7, A3s:0.3, KQs, KJs:0.4, QJs:0.3, JTs:0.2, AKo, AQo:0.5, AJo:0.1' },
    ip: { label: 'HJ (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, ATs-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AQo:0.6, AJo:0.5, KQo:0.6' },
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
    id: '3bet-bb-utg-100',
    name: 'Pot 3-bet: BB 3-bet, UTG call (100bb)',
    desc: 'UTG mở 2.5bb, mọi người fold tới BB, BB 3-bet lên 11bb, UTG call. Pot 22.5bb, stack còn 89bb (SPR ≈ 4).',
    oop: { label: 'BB (3-bet)', range: 'QQ+, JJ:0.6, TT:0.2, AKs, AQs:0.8, AJs:0.3, A5s:0.6, A4s:0.4, KQs:0.6, KJs:0.2, 76s:0.2, 65s:0.2, AKo, AQo:0.3' },
    ip: { label: 'UTG (call 3-bet)', range: '55-JJ, 44:0.5, 33:0.3, QQ:0.6, KK:0.2, ATs-AJs, AQs:0.7, AKs:0.3, A5s:0.4, KJs+, QJs, JTs, T9s:0.5, 98s:0.3, AQo:0.6, AKo:0.3, KQo:0.4' },
    pot: 22.5,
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
    id: '3bet-co-utg-100',
    name: 'Pot 3-bet: CO 3-bet, UTG call (100bb)',
    desc: 'UTG mở 2.5bb, HJ fold, CO 3-bet lên 8bb, BTN, SB và BB fold, UTG call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). UTG đánh trước sau flop.',
    oop: { label: 'UTG (call 3-bet)', range: '22-JJ, QQ:0.5, KK:0.2, AJs, AQs:0.7, AKs:0.3, ATs:0.6, A5s:0.4, KTs+, QJs, QTs:0.5, JTs, T9s:0.6, 98s:0.5, AQo:0.6, AKo:0.3, KQo:0.4' },
    ip: { label: 'CO (3-bet)', range: 'QQ+, JJ:0.6, TT:0.2, AKs, AQs:0.7, AJs:0.3, A5s:0.6, A4s:0.4, KQs:0.6, KJs:0.2, AKo, AQo:0.4' },
    pot: 17.5,
    stack: 92,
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
    id: '3bet-co-hj-100',
    name: 'Pot 3-bet: CO 3-bet, HJ call (100bb)',
    desc: 'HJ mở 2.5bb, CO 3-bet lên 8bb, BTN, SB và BB fold, HJ call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). HJ đánh trước sau flop.',
    oop: { label: 'HJ (call 3-bet)', range: '22-TT, JJ:0.6, QQ:0.3, ATs-AJs, AQs:0.6, A5s:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AQo:0.6, AJo:0.5, KQo:0.6' },
    ip: { label: 'CO (3-bet)', range: 'QQ+, JJ:0.6, TT:0.3, AKs, AQs, AJs:0.5, ATs:0.3, A5s-A4s, A3s:0.3, KQs, KJs:0.5, QJs:0.3, JTs:0.2, AKo, AQo:0.6, AJo:0.2, KQo:0.3' },
    pot: 17.5,
    stack: 92,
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
    id: '3bet-hj-utg-100',
    name: 'Pot 3-bet: HJ 3-bet, UTG call (100bb)',
    desc: 'UTG mở 2.5bb, HJ 3-bet lên 8bb, CO, BTN, SB và BB fold, UTG call. Pot 17.5bb, stack còn 92bb (SPR ≈ 5.3). UTG đánh trước sau flop.',
    oop: { label: 'UTG (call 3-bet)', range: '22-JJ, QQ:0.5, KK:0.2, AJs, AQs:0.7, AKs:0.3, ATs:0.6, A5s:0.4, KTs+, QJs, QTs:0.5, JTs, T9s:0.6, 98s:0.5, AQo:0.6, AKo:0.3, KQo:0.4' },
    ip: { label: 'HJ (3-bet)', range: 'QQ+, JJ:0.5, TT:0.2, AKs, AQs:0.7, AJs:0.3, A5s:0.6, A4s:0.4, KQs:0.6, KJs:0.2, AKo, AQo:0.3' },
    pot: 17.5,
    stack: 92,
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
    id: '4bet-btn-sb-100',
    name: 'Pot 4-bet: BTN 4-bet, SB call (100bb)',
    desc: 'BTN mở 2.5bb, SB 3-bet 11bb, BB fold, BTN 4-bet 24bb, SB call. Pot 49bb, stack còn 76bb (SPR ≈ 1.6).',
    oop: { label: 'SB (call 4-bet)', range: 'QQ-JJ, TT:0.5, KK:0.2, AKs:0.5, AQs:0.7, AKo:0.5, AJs:0.3, KQs:0.5, A5s:0.3' },
    ip: { label: 'BTN (4-bet)', range: 'QQ+, JJ:0.4, AKs, AKo, AQs:0.3, A5s-A4s:0.6, A3s:0.3, K9s:0.3, KTs:0.2' },
    pot: 49,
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
    id: '4bet-sb-bb-100',
    name: 'Pot 4-bet: SB 4-bet, BB call (100bb)',
    desc: 'Mọi người fold tới SB, SB mở 3bb, BB 3-bet 10bb, SB 4-bet 22bb, BB call. Pot 44bb, stack còn 78bb (SPR ≈ 1.8). SB đánh trước sau flop.',
    oop: { label: 'SB (4-bet)', range: 'QQ+, JJ:0.5, TT:0.2, AKs, AKo, AQs:0.5, AJs:0.2, A5s-A4s:0.6, KQs:0.3, K9s:0.2' },
    ip: { label: 'BB (call 4-bet)', range: 'TT-JJ, QQ:0.7, 99:0.4, KK:0.2, AKs:0.4, AKo:0.4, AQs:0.8, AQo:0.4, AJs:0.6, ATs:0.3, KQs:0.6, KJs:0.3, QJs:0.3, A5s:0.3' },
    pot: 44,
    stack: 78,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '50', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Limped blind battle: folds to the SB, who limps; the BB checks behind.
  {
    id: 'limp-sb-bb-100',
    name: 'Pot SB limp: SB limp, BB check (100bb)',
    desc: 'Mọi người fold tới SB, SB limp (call 1bb), BB check. Pot 2bb, stack còn 99bb. SB đánh trước sau flop.',
    oop: { label: 'SB (limp)', range: LIMP_SB_BB.oop },
    ip: { label: 'BB (check)', range: LIMP_SB_BB.ip },
    pot: 2,
    stack: 99,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Shorter stacks (40bb, no antes) for the most common spots, as in tournaments.
  {
    id: 'srp-co-bb-40',
    name: 'Pot thường (SRP): CO mở, BB call (40bb)',
    desc: 'Stack 40bb. CO mở 2.2bb, BTN và SB fold, BB call. Pot 4.9bb, stack còn 37.8bb (SPR ≈ 7.7).',
    oop: { label: 'BB (call)', range: '22-88, 99:0.7, TT:0.4, JJ:0.2, A2s-A9s, ATs:0.7, AJs:0.5, AQs:0.3, K4s-KJs, KQs:0.5, Q6s+, J7s+, T7s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, A7o-AJo, AQo:0.4, K9o-KQo, Q9o+, J9o+, T9o, 98o:0.5' },
    ip: { label: 'CO (mở)', range: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo' },
    pot: 4.9,
    stack: 37.8,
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
    id: 'srp-btn-bb-40',
    name: 'Pot thường (SRP): BTN mở, BB call (40bb)',
    desc: 'Stack 40bb. BTN mở 2.2bb, SB fold, BB call. Pot 4.9bb, stack còn 37.8bb (SPR ≈ 7.7).',
    oop: { label: 'BB (call)', range: '22-88, 99:0.7, TT:0.4, JJ:0.2, A2s-A9s, ATs:0.7, AJs:0.5, AQs:0.3, K2s-KJs, KQs:0.5, Q2s+, J3s+, T5s+, 95s+, 84s+, 74s+, 63s+, 52s+, 42s+, 32s, A2o-ATo, AJo:0.6, AQo:0.3, K5o-KJo, KQo:0.5, Q7o+, J7o+, T7o+, 97o+, 86o+, 76o, 65o' },
    ip: { label: 'BTN (mở)', range: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o:0.5' },
    pot: 4.9,
    stack: 37.8,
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
    id: '3bet-sb-btn-40',
    name: 'Pot 3-bet: SB 3-bet, BTN call (40bb)',
    desc: 'Stack 40bb. BTN mở 2.2bb, SB 3-bet lên 9bb, BB fold, BTN call. Pot 19bb, stack còn 31bb (SPR ≈ 1.6).',
    oop: { label: 'SB (3-bet)', range: 'TT+, 99:0.5, AJs+, ATs:0.5, A5s-A4s, KQs, KJs:0.5, QJs:0.4, JTs:0.4, AQo+, AJo:0.3' },
    ip: { label: 'BTN (call 3-bet)', range: '22-99, TT:0.5, JJ:0.3, A8s-AJs, AQs:0.5, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s, ATo-AJo, AQo:0.5, KQo:0.6' },
    pot: 19,
    stack: 31,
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
    id: '3bet-bb-btn-40',
    name: 'Pot 3-bet: BB 3-bet, BTN call (40bb)',
    desc: 'Stack 40bb. BTN mở 2.2bb, SB fold, BB 3-bet lên 9bb, BTN call. Pot 18.5bb, stack còn 31bb (SPR ≈ 1.7).',
    oop: { label: 'BB (3-bet)', range: 'TT+, AQs+, AKo, A5s-A4s, KJs+, QJs, JTs:0.5, 76s:0.5, 65s:0.5' },
    ip: { label: 'BTN (call 3-bet)', range: '22-99, TT:0.6, JJ:0.4, A8s-AJs, AQs:0.6, KTs+, QTs+, JTs, T9s, 98s, 87s, ATo-AJo, AQo:0.6, KQo:0.7' },
    pot: 18.5,
    stack: 31,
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
    id: 'srp-sb-bb-40',
    name: 'Pot thường (SRP): SB mở 2.5bb, BB call (40bb)',
    desc: 'Stack 40bb. Mọi người fold tới SB, SB mở 2.5bb, BB call. Pot 5bb, stack còn 37.5bb (SPR ≈ 7.5). SB đánh trước sau flop.',
    oop: { label: 'SB (mở)', range: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K7o+, Q9o+, J9o+, T9o, 98o' },
    ip: { label: 'BB (call)', range: '22-88, 99:0.6, TT:0.3, A2s-ATs, AJs:0.5, K2s-KJs, KQs:0.5, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o-AJo, AQo:0.4, K5o-KQo, Q8o+, J8o+, T8o+, 97o+, 87o, 76o:0.5' },
    pot: 5,
    stack: 37.5,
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
    id: 'srp-utg-bb-40',
    name: 'Pot thường (SRP): UTG mở, BB call (40bb)',
    desc: 'Stack 40bb. UTG mở 2.2bb, mọi người fold tới BB, BB call. Pot 4.9bb, stack còn 37.8bb (SPR ≈ 7.7).',
    oop: { label: 'BB (call)', range: '22-99, TT:0.6, JJ:0.3, QQ:0.1, A2s-ATs, AJs:0.6, AQs:0.3, K6s-KJs, KQs:0.5, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A9o-AJo, AQo:0.6, KTo-KQo, QTo+, JTo' },
    ip: { label: 'UTG (mở)', range: '22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s:0.5, 76s:0.5, ATo+, KJo+, QJo:0.5' },
    pot: 4.9,
    stack: 37.8,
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
    id: '3bet-bb-co-40',
    name: 'Pot 3-bet: BB 3-bet, CO call (40bb)',
    desc: 'Stack 40bb. CO mở 2.2bb, BTN và SB fold, BB 3-bet lên 9bb, CO call. Pot 18.5bb, stack còn 31bb (SPR ≈ 1.7).',
    oop: { label: 'BB (3-bet)', range: 'TT+, AJs+, AQo+, A5s-A4s, KQs, KJs:0.5, QJs:0.5, JTs:0.5, 65s:0.4, 54s:0.4' },
    ip: { label: 'CO (call 3-bet)', range: '22-99, TT:0.6, JJ:0.4, A9s-AJs, AQs:0.6, KTs+, QTs+, JTs, T9s, 98s, 87s:0.5, AJo, AQo:0.6, KQo:0.5' },
    pot: 18.5,
    stack: 31,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: '3bet-bb-sb-40',
    name: 'Pot 3-bet: BB 3-bet, SB call (40bb)',
    desc: 'Stack 40bb. Mọi người fold tới SB, SB mở 2.5bb, BB 3-bet lên 8.5bb, SB call. Pot 17bb, stack còn 31.5bb (SPR ≈ 1.9). SB đánh trước sau flop.',
    oop: { label: 'SB (call 3-bet)', range: '22-88, 99:0.5, A6s-ATs, AJs:0.5, K9s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, ATo-AJo, KJo+, QJo:0.5' },
    ip: { label: 'BB (3-bet)', range: '99+, ATs+, A5s-A2s, KTs+, QTs+, JTs, T9s:0.5, 98s:0.5, AJo+, KQo:0.5' },
    pot: 17,
    stack: 31.5,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: 'limp-sb-bb-40',
    name: 'Pot SB limp: SB limp, BB check (40bb)',
    desc: 'Stack 40bb. Mọi người fold tới SB, SB limp (call 1bb), BB check. Pot 2bb, stack còn 39bb. SB đánh trước sau flop.',
    oop: { label: 'SB (limp)', range: LIMP_SB_BB.oop },
    ip: { label: 'BB (check)', range: LIMP_SB_BB.ip },
    pot: 2,
    stack: 39,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '50' },
      { bet: '75', raise: '50' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // 25bb (no antes): opens are a min-raise to 2bb, 3-bets are mostly all-in preflop.
  {
    id: 'srp-co-bb-25',
    name: 'Pot thường (SRP): CO mở, BB call (25bb)',
    desc: 'Stack 25bb. CO mở 2bb, BTN và SB fold, BB call. Pot 4.5bb, stack còn 23bb (SPR ≈ 5).',
    oop: { label: 'BB (call)', range: '22-66, 77:0.5, A2s-A9s, K5s-KJs, KQs:0.5, Q7s+, J7s+, T7s+, 97s+, 86s+, 75s+, 64s+, 54s, A2o-A9o, K8o-KJo, Q9o+, J9o+, T9o, 98o:0.5' },
    ip: { label: 'CO (mở)', range: '22+, A2s+, K7s+, Q9s+, J9s+, T9s, 98s, 87s, 76s, A8o+, KTo+, QTo+, JTo' },
    pot: 4.5,
    stack: 23,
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
    id: 'srp-btn-bb-25',
    name: 'Pot thường (SRP): BTN mở, BB call (25bb)',
    desc: 'Stack 25bb. BTN mở 2bb, SB fold, BB call. Pot 4.5bb, stack còn 23bb (SPR ≈ 5).',
    oop: { label: 'BB (call)', range: '22-66, 77:0.5, 88:0.3, A2s-A9s, K2s-KJs, KQs:0.4, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o-A8o, K5o-KJo, KQo:0.5, Q7o+, J7o+, T7o+, 97o+, 87o, 76o:0.6' },
    ip: { label: 'BTN (mở)', range: '22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s, A3o+, K9o+, QTo+, JTo' },
    pot: 4.5,
    stack: 23,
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
    id: 'limp-sb-bb-25',
    name: 'Pot SB limp: SB limp, BB check (25bb)',
    desc: 'Stack 25bb. Mọi người fold tới SB, SB limp (call 1bb), BB check. Pot 2bb, stack còn 24bb. SB đánh trước sau flop.',
    oop: { label: 'SB (limp)', range: LIMP_SB_BB.oop },
    ip: { label: 'BB (check)', range: LIMP_SB_BB.ip },
    pot: 2,
    stack: 24,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '50' },
      { bet: '75', raise: '50' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Third expansion (100bb): the remaining common 4-bet pots and cold-call single-raised pots.
  {
    id: '4bet-hj-co-100',
    name: 'Pot 4-bet: HJ 4-bet, CO call (100bb)',
    desc: 'HJ mở 2.5bb, CO 3-bet 8bb, BTN, SB và BB fold, HJ 4-bet 20bb, CO call. Pot 41.5bb, stack còn 80bb (SPR ≈ 1.9). HJ đánh trước sau flop.',
    oop: { label: 'HJ (4-bet)', range: 'QQ+, JJ:0.3, AKs, AKo, AQs:0.3, A5s:0.5, A4s:0.3' },
    ip: { label: 'CO (call 4-bet)', range: 'KK:0.2, QQ:0.7, JJ:0.6, TT:0.3, AKs:0.5, AKo:0.4, AQs:0.6, KQs:0.3, A5s:0.2' },
    pot: 41.5,
    stack: 80,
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
    id: '4bet-hj-btn-100',
    name: 'Pot 4-bet: HJ 4-bet, BTN call (100bb)',
    desc: 'HJ mở 2.5bb, CO fold, BTN 3-bet 8bb, SB và BB fold, HJ 4-bet 20bb, BTN call. Pot 41.5bb, stack còn 80bb (SPR ≈ 1.9). HJ đánh trước sau flop.',
    oop: { label: 'HJ (4-bet)', range: 'QQ+, JJ:0.3, AKs, AKo, AQs:0.3, A5s:0.5, A4s:0.3' },
    ip: { label: 'BTN (call 4-bet)', range: 'KK:0.2, QQ:0.7, JJ:0.6, TT:0.3, AKs:0.5, AKo:0.4, AQs:0.7, AJs:0.3, KQs:0.4, A5s:0.2' },
    pot: 41.5,
    stack: 80,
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
    id: '4bet-utg-btn-100',
    name: 'Pot 4-bet: UTG 4-bet, BTN call (100bb)',
    desc: 'UTG mở 2.5bb, HJ và CO fold, BTN 3-bet 8bb, SB và BB fold, UTG 4-bet 20bb, BTN call. Pot 41.5bb, stack còn 80bb (SPR ≈ 1.9). UTG đánh trước sau flop.',
    oop: { label: 'UTG (4-bet)', range: 'KK+, QQ:0.6, JJ:0.2, AKs, AKo:0.7, AQs:0.2, A5s:0.4' },
    ip: { label: 'BTN (call 4-bet)', range: 'KK:0.2, QQ:0.6, JJ:0.5, TT:0.2, AKs:0.6, AKo:0.4, AQs:0.5, KQs:0.2' },
    pot: 41.5,
    stack: 80,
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
    id: '4bet-co-sb-100',
    name: 'Pot 4-bet: CO 4-bet, SB call (100bb)',
    desc: 'CO mở 2.5bb, BTN fold, SB 3-bet 11bb, BB fold, CO 4-bet 24bb, SB call. Pot 49bb, stack còn 76bb (SPR ≈ 1.6).',
    oop: { label: 'SB (call 4-bet)', range: 'QQ-JJ, TT:0.4, KK:0.2, AKs:0.5, AKo:0.5, AQs:0.7, AJs:0.3, KQs:0.5, A5s:0.3' },
    ip: { label: 'CO (4-bet)', range: 'QQ+, JJ:0.4, AKs, AKo, AQs:0.3, A5s-A4s:0.5, A3s:0.2, KQs:0.2' },
    pot: 49,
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
    id: '4bet-co-bb-100',
    name: 'Pot 4-bet: CO 4-bet, BB call (100bb)',
    desc: 'CO mở 2.5bb, BTN và SB fold, BB 3-bet 11bb, CO 4-bet 24bb, BB call. Pot 48.5bb, stack còn 76bb (SPR ≈ 1.6).',
    oop: { label: 'BB (call 4-bet)', range: 'QQ-JJ, TT:0.5, KK:0.2, AKs:0.5, AQs, AKo:0.6, KQs:0.5, AJs:0.3, A5s:0.3' },
    ip: { label: 'CO (4-bet)', range: 'QQ+, JJ:0.4, AKs, AKo, AQs:0.3, A5s-A4s:0.5, A3s:0.2, KQs:0.2' },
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
    id: 'srp-utg-hj-100',
    name: 'Pot thường (SRP): UTG mở, HJ call (100bb)',
    desc: 'UTG mở 2.5bb, HJ call, CO, BTN, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). UTG đánh trước sau flop.',
    oop: { label: 'UTG (mở)', range: '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5' },
    ip: { label: 'HJ (call)', range: '22-TT, JJ:0.5, QQ:0.2, ATs-AJs, AQs:0.4, KTs-KJs, KQs:0.6, QTs+, JTs, T9s, 98s:0.5, 87s:0.3, AQo:0.3, KQo:0.3' },
    pot: 6.5,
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
    id: 'srp-utg-co-100',
    name: 'Pot thường (SRP): UTG mở, CO call (100bb)',
    desc: 'UTG mở 2.5bb, HJ fold, CO call, BTN, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). UTG đánh trước sau flop.',
    oop: { label: 'UTG (mở)', range: '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.5, AJo+, KQo, ATo:0.5, KJo:0.5' },
    ip: { label: 'CO (call)', range: '22-TT, JJ:0.5, QQ:0.2, ATs-AJs, AQs:0.4, A5s-A4s:0.3, KTs-KJs, KQs:0.6, QTs+, JTs, T9s, 98s, 87s:0.5, 76s:0.3, AQo:0.3, KQo:0.4' },
    pot: 6.5,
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
    id: 'srp-hj-co-100',
    name: 'Pot thường (SRP): HJ mở, CO call (100bb)',
    desc: 'HJ mở 2.5bb, CO call, BTN, SB và BB fold. Pot 6.5bb, stack còn 97.5bb (SPR ≈ 15). HJ đánh trước sau flop.',
    oop: { label: 'HJ (mở)', range: '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s:0.5, ATo+, KJo+, QJo, A9o:0.5, KTo:0.5' },
    ip: { label: 'CO (call)', range: '22-TT, JJ:0.4, QQ:0.2, A9s-AJs, AQs:0.4, A5s-A4s:0.4, KTs-KJs, KQs:0.6, QTs+, J9s+, T9s, 98s, 87s, 76s:0.5, AJo:0.4, AQo:0.3, KQo:0.5' },
    pot: 6.5,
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
    id: 'srp-btn-sb-100',
    name: 'Pot thường (SRP): BTN mở, SB call (100bb)',
    desc: 'BTN mở 2.5bb, SB call, BB fold. Pot 6bb, stack còn 97.5bb (SPR ≈ 16). SB đánh trước sau flop.',
    oop: { label: 'SB (call)', range: '22-99, TT:0.5, A2s-ATs, AJs:0.5, K9s-KJs, KQs:0.5, Q9s+, J9s+, T8s+, 97s+, 86s+, 76s, 65s, ATo:0.5, AJo:0.5, KJo:0.5, KQo:0.5, QJo:0.3' },
    ip: { label: 'BTN (mở)', range: SRP_BTN_BB.ip },
    pot: 6,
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
  // Completing the 100bb 6-max tree: SB cold calls an early open, and 4-bet pots
  // from UTG and HJ against every 3-bettor. Opener and 3-bettor ranges are the
  // same ones the related SRP and 3-bet spots use.
  ...[
    ['utg', 'UTG', 'HJ, CO và BTN fold', UTG_OPEN,
      '22-55:0.5, 66-99, TT:0.6, JJ:0.3, ATs, AJs:0.6, KJs:0.7, KTs, KQs:0.3, QTs+, JTs, T9s, 98s:0.5, 87s:0.3, AQo:0.4, KQo:0.3'],
    ['hj', 'HJ', 'CO và BTN fold', HJ_OPEN,
      '22-66:0.6, 77-88, 99:0.8, TT:0.5, JJ:0.2, A9s:0.3, ATs:0.7, AJs:0.4, KTs, KJs:0.6, QTs, QJs:0.7, JTs:0.8, T9s, 98s, 87s:0.5, 76s:0.3, AJo:0.3, AQo:0.4, KQo:0.4'],
    ['co', 'CO', 'BTN fold', CO_OPEN,
      '22-66:0.7, 77-88, 99:0.5, A8s:0.3, A9s:0.5, ATs:0.4, K9s:0.4, KTs, KJs:0.4, QTs, QJs:0.5, J9s, JTs:0.6, T8s:0.5, T9s, 98s, 87s, 76s, 65s:0.5, ATo:0.3, AJo:0.5, KJo:0.3, KQo:0.6'],
  ].map(([id, P, folds, open, call]) => ({
    id: `srp-${id}-sb-100`,
    name: `Pot thường (SRP): ${P} mở, SB call (100bb)`,
    desc: `${P} mở 2.5bb, ${folds}, SB call, BB fold. Pot 6bb, stack còn 97.5bb (SPR ≈ 16). SB đánh trước sau flop.`,
    oop: { label: 'SB (call)', range: call },
    ip: { label: `${P} (mở)`, range: open },
    pot: 6,
    stack: 97.5,
    sizes: [
      { bet: '33, 75', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  })),
  // 4-bet pots against an in-position 3-bettor: 3-bet to 8bb, 4-bet to 20bb.
  ...[
    ['utg', 'UTG', 'hj', 'HJ', 'UTG mở 2.5bb, HJ 3-bet 8bb, CO, BTN, SB và BB fold', UTG_4BET,
      'KK:0.2, QQ:0.6, JJ:0.4, TT:0.2, AKs:0.6, AKo:0.4, AQs:0.4, KQs:0.2'],
    ['utg', 'UTG', 'co', 'CO', 'UTG mở 2.5bb, HJ fold, CO 3-bet 8bb, BTN, SB và BB fold', UTG_4BET,
      'KK:0.2, QQ:0.6, JJ:0.5, TT:0.2, AKs:0.6, AKo:0.4, AQs:0.5, KQs:0.2'],
  ].map(([a, A, b, B, line, r4, call]) => ({
    id: `4bet-${a}-${b}-100`,
    name: `Pot 4-bet: ${A} 4-bet, ${B} call (100bb)`,
    desc: `${line}, ${A} 4-bet 20bb, ${B} call. Pot 41.5bb, stack còn 80bb (SPR ≈ 1.9). ${A} đánh trước sau flop.`,
    oop: { label: `${A} (4-bet)`, range: r4 },
    ip: { label: `${B} (call 4-bet)`, range: call },
    pot: 41.5,
    stack: 80,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '50', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  })),
  // 4-bet pots against a blind 3-bettor: 3-bet to 11bb, 4-bet to 24bb; the blind is out of position.
  ...[
    ['utg', 'UTG', 'sb', 'SB', 'UTG mở 2.5bb, HJ, CO và BTN fold, SB 3-bet 11bb, BB fold', UTG_4BET,
      'KK:0.2, QQ:0.7, JJ:0.5, TT:0.2, AKs:0.5, AKo:0.5, AQs:0.6, KQs:0.3', 49],
    ['utg', 'UTG', 'bb', 'BB', 'UTG mở 2.5bb, mọi người fold tới BB, BB 3-bet 11bb', UTG_4BET,
      'KK:0.2, QQ:0.7, JJ:0.5, TT:0.2, AKs:0.5, AKo:0.5, AQs:0.6, KQs:0.3', 48.5],
    ['hj', 'HJ', 'sb', 'SB', 'HJ mở 2.5bb, CO và BTN fold, SB 3-bet 11bb, BB fold', HJ_4BET,
      'KK:0.2, QQ:0.7, JJ:0.6, TT:0.3, AKs:0.5, AKo:0.5, AQs:0.7, AJs:0.3, KQs:0.5, A5s:0.2', 49],
    ['hj', 'HJ', 'bb', 'BB', 'HJ mở 2.5bb, CO, BTN và SB fold, BB 3-bet 11bb', HJ_4BET,
      'KK:0.2, QQ:0.7, JJ:0.5, TT:0.3, AKs:0.5, AKo:0.5, AQs:0.8, AJs:0.3, KQs:0.5, A5s:0.3', 48.5],
  ].map(([a, A, b, B, line, r4, call, pot]) => ({
    id: `4bet-${a}-${b}-100`,
    name: `Pot 4-bet: ${A} 4-bet, ${B} call (100bb)`,
    desc: `${line}, ${A} 4-bet 24bb, ${B} call. Pot ${pot}bb, stack còn 76bb (SPR ≈ 1.6).`,
    oop: { label: `${B} (call 4-bet)`, range: call },
    ip: { label: `${A} (4-bet)`, range: r4 },
    pot,
    stack: 76,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '50', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  })),
  // More flop bet sizes (small bets and an overbet) for the two most played spots, kept
  // apart from the standard versions. Turn and river sizes stay the same.
  {
    id: 'srp-btn-bb-100-sz',
    name: 'Pot thường (SRP): BTN mở, BB call (100bb, nhiều size flop)',
    desc: 'Như SRP BTN–BB nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). BTN mở 2.5bb, BB call. Pot 5.5bb, stack còn 97.5bb.',
    oop: { label: 'BB (call)', range: SRP_BTN_BB.oop },
    ip: { label: 'BTN (mở)', range: SRP_BTN_BB.ip },
    pot: 5.5,
    stack: 97.5,
    sizes: [
      { bet: '25, 50, 75, 125', raise: '50' },
      { bet: '66', raise: '' },
      { bet: '75', raise: '' },
    ],
    addAllIn: false,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  {
    id: '3bet-bb-btn-100-sz',
    name: 'Pot 3-bet: BB 3-bet, BTN call (100bb, nhiều size flop)',
    desc: 'Như 3-bet BB vs BTN nhưng flop có 3 mức cược 25%, 50%, 75% pot (cùng all-in). Pot 22.5bb, stack còn 89bb.',
    oop: { label: 'BB (3-bet)', range: BET3_BB_BTN.oop },
    ip: { label: 'BTN (call 3-bet)', range: BET3_BB_BTN.ip },
    pot: 22.5,
    stack: 89,
    sizes: [
      { bet: '25, 50, 75', raise: 'a' },
      { bet: '66', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
  // Squeeze pots (a 3-bet after an open and a cold call; the squeezer gets one caller)
  // and cold 4-bet pots (a 4-bet from a player who had not yet put money in). Preflop
  // has three players; postflop is heads-up. Ranges are illustrative.
  ...[
    ['sqz-bb-co-100', 'BB squeeze, CO call', 'CO mở 2.5bb, BTN call, SB fold, BB squeeze lên 13bb, CO call, BTN fold. Pot 29bb, stack còn 87bb (SPR ≈ 3).',
      'BB (squeeze)', 'QQ+, JJ:0.7, TT:0.3, AKs, AKo, AQs:0.8, AJs:0.4, A5s-A4s:0.5, KQs:0.4, KJs:0.3, QJs:0.2, JTs:0.2, 76s:0.2, 65s:0.2',
      'CO (call squeeze)', '99-JJ, 88:0.6, 77:0.4, QQ:0.4, AQs, AJs:0.7, ATs:0.5, A5s:0.3, AKo:0.4, AQo:0.5, KQs, KJs:0.6, QJs:0.6, JTs:0.6, T9s:0.4', 29, 87],
    ['sqz-sb-co-100', 'SB squeeze, CO call', 'CO mở 2.5bb, BTN call, SB squeeze lên 13bb, BB fold, CO call, BTN fold. Pot 29.5bb, stack còn 87bb (SPR ≈ 3).',
      'SB (squeeze)', 'QQ+, JJ:0.8, TT:0.4, AKs, AKo, AQs, AJs:0.5, ATs:0.3, A5s-A4s:0.6, KQs:0.6, KJs:0.3, QJs:0.3, JTs:0.3',
      'CO (call squeeze)', '99-JJ, 88:0.6, 77:0.4, QQ:0.4, AQs, AJs:0.7, ATs:0.5, A5s:0.3, AKo:0.4, AQo:0.5, KQs, KJs:0.6, QJs:0.6, JTs:0.6, T9s:0.4', 29.5, 87],
    ['sqz-bb-btn-100', 'BB squeeze, BTN call', 'BTN mở 2.5bb, SB call, BB squeeze lên 13bb, BTN call, SB fold. Pot 28.5bb, stack còn 87bb (SPR ≈ 3).',
      'BB (squeeze)', 'TT+, 99:0.5, AKs, AKo, AQs, AJs:0.7, ATs:0.4, A5s-A3s:0.5, AQo:0.6, KQs, KJs:0.5, QJs:0.4, JTs:0.4, T9s:0.3, 98s:0.3, 87s:0.3, 76s:0.3',
      'BTN (call squeeze)', '99-JJ, 88:0.7, 77:0.5, 66:0.3, QQ:0.5, ATs-AQs, A9s:0.4, A5s:0.4, KJs+, KTs:0.6, QTs+, JTs, T9s:0.7, 98s:0.5, 87s:0.4, AQo:0.6, AJo:0.4, KQo:0.5', 28.5, 87],
    ['sqz-btn-hj-100', 'BTN squeeze, HJ call', 'HJ mở 2.5bb, CO call, BTN squeeze lên 11bb, SB và BB fold, HJ call, CO fold. Pot 26bb, stack còn 89bb (SPR ≈ 3.4). HJ đánh trước sau flop.',
      'BTN (squeeze)', 'QQ+, JJ:0.7, TT:0.3, AKs, AKo, AQs:0.7, AJs:0.3, A5s-A4s:0.5, KQs:0.4, KJs:0.2, 76s:0.2, 65s:0.2',
      'HJ (call squeeze)', 'TT-JJ, 99:0.6, 88:0.4, QQ:0.5, AQs, AJs:0.7, ATs:0.4, AKo:0.4, AQo:0.4, KQs, KJs:0.6, QJs:0.5, JTs:0.5, T9s:0.3', 26, 89],
  ].map(([id, who, desc, sqzLabel, sqzRange, callLabel, callRange, pot, stack]) => {
    const sqzOop = ['sb', 'bb'].includes(id.split('-')[1]);
    const sqz = { label: sqzLabel, range: sqzRange };
    const call = { label: callLabel, range: callRange };
    return {
      id,
      name: `Pot squeeze: ${who} (100bb)`,
      desc,
      oop: sqzOop ? sqz : call,
      ip: sqzOop ? call : sqz,
      pot,
      stack,
      sizes: [
        { bet: '33, 66', raise: 'a' },
        { bet: '66', raise: 'a' },
        { bet: '75', raise: 'a' },
      ],
      addAllIn: true,
      allInThreshold: 0.67,
      maxRaises: 1,
    };
  }),
  {
    id: 'c4b-sb-btn-100',
    name: 'Pot cold 4-bet: SB cold 4-bet, BTN call (100bb)',
    desc: 'CO mở 2.5bb, BTN 3-bet 8bb, SB cold 4-bet lên 22bb, BB và CO fold, BTN call. Pot 47.5bb, stack còn 78bb (SPR ≈ 1.6).',
    oop: { label: 'SB (cold 4-bet)', range: 'KK+, QQ:0.7, JJ:0.2, AKs, AKo:0.7, A5s:0.4, A4s:0.3, KQs:0.1' },
    ip: { label: 'BTN (3-bet, call 4-bet)', range: 'QQ-JJ, TT:0.4, KK:0.2, AKs:0.4, AKo:0.4, AQs:0.6, AJs:0.3, KQs:0.4, A5s:0.2' },
    pot: 47.5,
    stack: 78,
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
    id: 'c4b-btn-co-100',
    name: 'Pot cold 4-bet: BTN cold 4-bet, CO call (100bb)',
    desc: 'HJ mở 2.5bb, CO 3-bet 8bb, BTN cold 4-bet lên 20bb, SB, BB và HJ fold, CO call. Pot 44bb, stack còn 80bb (SPR ≈ 1.8). CO đánh trước sau flop.',
    oop: { label: 'CO (3-bet, call 4-bet)', range: 'QQ-JJ, TT:0.4, KK:0.2, AKs:0.4, AKo:0.4, AQs:0.6, AJs:0.3, KQs:0.4, A5s:0.2' },
    ip: { label: 'BTN (cold 4-bet)', range: 'KK+, QQ:0.6, JJ:0.2, AKs, AKo:0.6, A5s:0.4, A4s:0.2' },
    pot: 44,
    stack: 80,
    sizes: [
      { bet: '25, 50', raise: 'a' },
      { bet: '50', raise: 'a' },
      { bet: '75', raise: 'a' },
    ],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  },
];

// Variants of existing spots that keep their ranges: more flop sizes, or 200bb stacks.
function variant(baseId, id, name, desc, change) {
  const b = SCENARIOS.find((s) => s.id === baseId);
  SCENARIOS.push({ ...b, id, name, desc, ...change });
}
const flopSizes = (baseId, bet) => {
  const b = SCENARIOS.find((s) => s.id === baseId);
  return { sizes: [{ ...b.sizes[0], bet }, b.sizes[1], b.sizes[2]] };
};
variant('srp-co-bb-100', 'srp-co-bb-100-sz', 'Pot thường (SRP): CO mở, BB call (100bb, nhiều size flop)',
  'Như SRP CO–BB nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). CO mở 2.5bb, BB call. Pot 5.5bb, stack còn 97.5bb.',
  flopSizes('srp-co-bb-100', '25, 50, 75, 125'));
variant('srp-sb-bb-100', 'srp-sb-bb-100-sz', 'Pot thường (SRP): SB mở 3bb, BB call (100bb, nhiều size flop)',
  'Như SRP SB–BB nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). SB mở 3bb, BB call. Pot 6bb, stack còn 97bb.',
  flopSizes('srp-sb-bb-100', '25, 50, 75, 125'));
variant('3bet-sb-btn-100', '3bet-sb-btn-100-sz', 'Pot 3-bet: SB 3-bet, BTN call (100bb, nhiều size flop)',
  'Như 3-bet SB vs BTN nhưng flop có 3 mức cược 25%, 50%, 75% pot (cùng all-in). Pot 23bb, stack còn 89bb.',
  flopSizes('3bet-sb-btn-100', '25, 50, 75'));

variant('srp-co-btn-100', 'srp-co-btn-100-sz', 'Pot thường (SRP): CO mở, BTN call (100bb, nhiều size flop)',
  'Như SRP CO–BTN nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). CO mở 2.5bb, BTN call. Pot 6.5bb, stack còn 97.5bb. CO đánh trước sau flop.',
  flopSizes('srp-co-btn-100', '25, 50, 75, 125'));
variant('srp-hj-bb-100', 'srp-hj-bb-100-sz', 'Pot thường (SRP): HJ mở, BB call (100bb, nhiều size flop)',
  'Như SRP HJ–BB nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). HJ mở 2.5bb, BB call. Pot 5.5bb, stack còn 97.5bb.',
  flopSizes('srp-hj-bb-100', '25, 50, 75, 125'));
variant('srp-utg-bb-100', 'srp-utg-bb-100-sz', 'Pot thường (SRP): UTG mở, BB call (100bb, nhiều size flop)',
  'Như SRP UTG–BB nhưng flop có 4 mức cược 25%, 50%, 75%, 125% pot (overbet). UTG mở 2.5bb, BB call. Pot 5.5bb, stack còn 97.5bb.',
  flopSizes('srp-utg-bb-100', '25, 50, 75, 125'));
variant('3bet-bb-co-100', '3bet-bb-co-100-sz', 'Pot 3-bet: BB 3-bet, CO call (100bb, nhiều size flop)',
  'Như 3-bet BB vs CO nhưng flop có 3 mức cược 25%, 50%, 75% pot (cùng all-in). Pot 22.5bb, stack còn 89bb.',
  flopSizes('3bet-bb-co-100', '25, 50, 75'));

// 200bb (deep cash games): the same ranges and preflop sizes as 100bb, with overbets on
// the turn and river. All-in stays out of the menu except when a bet would be most of the stack.
const DEEP_SRP = [
  { bet: '33, 75, 125', raise: '50' },
  { bet: '66, 125', raise: '' },
  { bet: '75, 150', raise: '' },
];
const DEEP_3BET = [
  { bet: '33, 75', raise: '50' },
  { bet: '66, 125', raise: '' },
  { bet: '75, 150', raise: '' },
];
variant('srp-btn-bb-100', 'srp-btn-bb-200', 'Pot thường (SRP): BTN mở, BB call (200bb)',
  'Stack 200bb. BTN mở 2.5bb, SB fold, BB call. Pot 5.5bb, stack còn 197.5bb (SPR ≈ 36). Flop 33/75/125%, turn 66/125%, river 75/150% pot.',
  { stack: 197.5, sizes: DEEP_SRP, addAllIn: false });
variant('srp-co-bb-100', 'srp-co-bb-200', 'Pot thường (SRP): CO mở, BB call (200bb)',
  'Stack 200bb. CO mở 2.5bb, BTN và SB fold, BB call. Pot 5.5bb, stack còn 197.5bb (SPR ≈ 36). Flop 33/75/125%, turn 66/125%, river 75/150% pot.',
  { stack: 197.5, sizes: DEEP_SRP, addAllIn: false });
variant('srp-sb-bb-100', 'srp-sb-bb-200', 'Pot thường (SRP): SB mở 3bb, BB call (200bb)',
  'Stack 200bb. Mọi người fold tới SB, SB mở 3bb, BB call. Pot 6bb, stack còn 197bb (SPR ≈ 33). SB đánh trước sau flop. Flop 33/75/125%, turn 66/125%, river 75/150% pot.',
  { stack: 197, sizes: DEEP_SRP, addAllIn: false });
variant('3bet-bb-btn-100', '3bet-bb-btn-200', 'Pot 3-bet: BB 3-bet, BTN call (200bb)',
  'Stack 200bb. BTN mở 2.5bb, BB 3-bet lên 11bb, BTN call. Pot 22.5bb, stack còn 189bb (SPR ≈ 8.4). Flop 33/75%, turn 66/125%, river 75/150% pot.',
  { stack: 189, sizes: DEEP_3BET, addAllIn: false });
variant('3bet-sb-btn-100', '3bet-sb-btn-200', 'Pot 3-bet: SB 3-bet, BTN call (200bb)',
  'Stack 200bb. BTN mở 2.5bb, SB 3-bet lên 11bb, BB fold, BTN call. Pot 23bb, stack còn 189bb (SPR ≈ 8.2). Flop 33/75%, turn 66/125%, river 75/150% pot.',
  { stack: 189, sizes: DEEP_3BET, addAllIn: false });

// Deeper trees: up to two raises per street (bet, raise, re-raise), each raise 50% pot.
// Same ranges, pots, bet sizes and all-in setting as the base spot (all-in in 3-bet pots
// only: with it in single-raised pots the tree takes ~10 minutes a flop).
const twoRaises = (baseId) => {
  const b = SCENARIOS.find((s) => s.id === baseId);
  return { sizes: b.sizes.map((z) => ({ bet: z.bet, raise: '50' })), maxRaises: 2 };
};
for (const [baseId, label] of [
  ['srp-btn-bb-100', 'Pot thường (SRP): BTN mở, BB call'],
  ['srp-co-bb-100', 'Pot thường (SRP): CO mở, BB call'],
  ['srp-sb-bb-100', 'Pot thường (SRP): SB mở 3bb, BB call'],
  ['3bet-bb-btn-100', 'Pot 3-bet: BB 3-bet, BTN call'],
  ['3bet-sb-btn-100', 'Pot 3-bet: SB 3-bet, BTN call'],
]) {
  const b = SCENARIOS.find((s) => s.id === baseId);
  variant(baseId, `${baseId}-r2`, `${label} (100bb, 2 lần raise)`,
    `${b.desc} Mỗi street cho tối đa 2 lần raise (bet, raise, re-raise), mỗi lần raise 50% pot.`,
    twoRaises(baseId));
}

// The 100bb 3-bet and 4-bet pots and the pots the BB called, with the ranges of a solved
// 6-max game with rake (js/ranges-rk.js) in place of the hand-entered ones. Same pots, bet
// sizes and trees; the postflop game itself is still solved without rake.
for (const [baseId, r] of Object.entries(RK_RANGES)) {
  const b = SCENARIOS.find((s) => s.id === baseId);
  variant(baseId, `${baseId}-rk`, b.name.replace(/\(100bb\)$/, '(100bb, range có rake)'),
    `${b.desc} Range lấy từ lời giải preflop 6 người có rake 5% (tối đa 3bb); phần sau flop tính không rake.`,
    { oop: { ...b.oop, range: r.oop }, ip: { ...b.ip, range: r.ip } });
}

// Tournament spots with a 1bb big blind ante (depth "60a", "40a", "20a"): every seat has the
// stack named after posting, so the ante is dead money in the pot. Ranges from solved
// preflop games (js/ranges-ante.js). Six seats: in an 8- or 9-handed game "UTG" stands for
// the lojack once the seats before it have folded.
const ANTE_OPEN = { 60: { open: 2.3, sb: 3, threeBet: 9.89 }, 40: { open: 2.2, sb: 3, threeBet: 8.8 }, 20: { open: 2 } };
const bb = (x) => String(Math.round(x * 100) / 100);
for (const [id, r] of Object.entries(ANTE_RANGES)) {
  const [kind, a, b, d] = id.split('-');
  const deep = parseFloat(d);
  const o = ANTE_OPEN[deep];
  const [opener, other] = kind === '3bet' ? [b, a] : [a, b];
  const open = opener === 'sb' ? o.sb : o.open;
  const put = kind === '3bet' ? o.threeBet : open;
  // Folded blinds stay in the pot, and so does the ante.
  const dead = 1 + ['sb', 'bb'].filter((p) => p !== opener && p !== other).reduce((t, p) => t + (p === 'sb' ? 0.5 : 1), 0);
  const pot = Math.round((2 * put + dead) * 100) / 100;
  const stack = Math.round((deep - put) * 100) / 100;
  const [O, X] = [opener.toUpperCase(), other.toUpperCase()];
  const openSide = { label: kind === '3bet' ? `${O} (call 3-bet)` : `${O} (mở)`, range: r[opener] };
  const otherSide = { label: kind === '3bet' ? `${X} (3-bet)` : `${X} (call)`, range: r[other] };
  const openerFirst = opener === 'sb'; // after the flop SB acts first, then BB
  SCENARIOS.push({
    id,
    name: kind === '3bet' ? `Pot 3-bet: ${X} 3-bet, ${O} call (${deep}bb, ante 1bb)` : `Pot thường (SRP): ${O} mở, BB call (${deep}bb, ante 1bb)`,
    desc: `Giải đấu, stack ${deep}bb sau khi đặt ante, BB trả ante 1bb. ${O} mở ${bb(open)}bb, ${kind === '3bet' ? `${X} 3-bet lên ${bb(put)}bb, ${O} call` : 'BB call'}. `
      + `Pot ${bb(pot)}bb, stack còn ${bb(stack)}bb (SPR ≈ ${bb(Math.round((stack / pot) * 10) / 10)}). Range lấy từ lời giải preflop có ante, tính theo chip (không ICM).`,
    oop: openerFirst ? openSide : otherSide,
    ip: openerFirst ? otherSide : openSide,
    pot,
    stack,
    sizes: kind === '3bet'
      ? [{ bet: '25, 50', raise: 'a' }, { bet: '50', raise: 'a' }, { bet: '75', raise: 'a' }]
      : [{ bet: '33, 75', raise: '50' }, { bet: '66', raise: 'a' }, { bet: '75', raise: 'a' }],
    addAllIn: true,
    allInThreshold: 0.67,
    maxRaises: 1,
  });
}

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

/** Name of a depth field: "40" is 40bb, "40a" is 40bb with a 1bb big blind ante. */
export const depthLabel = (d) => (d.endsWith('a') ? `${d.slice(0, -1)}bb ante` : `${d}bb`);

/** Comparator for depth fields: deepest first, without ante before with ante. */
export const compareDepths = (x, y) => parseFloat(y) - parseFloat(x) || (x < y ? -1 : x > y ? 1 : 0);

// ---------------------------------------------------------------- ordering
// Spots are listed by the position that opened the pot (UTG first, SB last), and
// within one opener as SRP, then 3-bet, then 4-bet, then by the other player's seat.
export const POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
// 'limp' is an SB limp the BB checked; 'iso' is a pot the BB raised after an SB limp;
// 'sqz' is a squeeze pot and 'c4b' a cold 4-bet pot.
const KINDS = ['srp', 'limp', 'iso', '3bet', 'sqz', '4bet', 'c4b'];

/** { kind, opener, other } from an id like "3bet-btn-utg-100" (BTN 3-bets a UTG open). */
export function scenarioSpot(id) {
  const [kind, a, b] = id.split('-');
  const up = (s) => (s || '').toUpperCase();
  // A 3-bet id names the 3-bettor first; SRP, iso and 4-bet ids name the first raiser first.
  // Squeeze ids ("sqz-<squeezer>-<opener>") and cold 4-bet ids ("c4b-<4-bettor>-<3-bettor>")
  // name the last raiser first, like 3-bet ids.
  return ['3bet', 'sqz', 'c4b'].includes(kind) ? { kind, opener: up(b), other: up(a) } : { kind, opener: up(a), other: up(b) };
}

function rank(list, v) {
  const i = list.indexOf(v);
  return i < 0 ? list.length : i;
}

/** Stack depth in bb from an id like "srp-btn-bb-40" or "srp-btn-bb-40a" (deepest listed first). */
const depth = (id) => parseFloat(id.split('-')[3]) || 0;

/** Sort comparator for objects with an `id` (scenarios or manifest entries). */
export function compareScenarios(x, y) {
  const a = scenarioSpot(x.id);
  const b = scenarioSpot(y.id);
  return rank(POSITIONS, a.opener) - rank(POSITIONS, b.opener)
    || rank(KINDS, a.kind) - rank(KINDS, b.kind)
    || rank(POSITIONS, a.other) - rank(POSITIONS, b.other)
    || depth(y.id) - depth(x.id)
    || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
}

/** A sorted copy, in display order. */
export function sortScenarios(list) {
  return list.slice().sort(compareScenarios);
}
