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

// ---------------------------------------------------------------- ordering
// Spots are listed by the position that opened the pot (UTG first, SB last), and
// within one opener as SRP, then 3-bet, then 4-bet, then by the other player's seat.
export const POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
// 'iso' is a pot the BB raised after an SB limp.
const KINDS = ['srp', 'iso', '3bet', '4bet'];

/** { kind, opener, other } from an id like "3bet-btn-utg-100" (BTN 3-bets a UTG open). */
export function scenarioSpot(id) {
  const [kind, a, b] = id.split('-');
  const up = (s) => (s || '').toUpperCase();
  // A 3-bet id names the 3-bettor first; SRP, iso and 4-bet ids name the first raiser first.
  return kind === '3bet' ? { kind, opener: up(b), other: up(a) } : { kind, opener: up(a), other: up(b) };
}

function rank(list, v) {
  const i = list.indexOf(v);
  return i < 0 ? list.length : i;
}

/** Sort comparator for objects with an `id` (scenarios or manifest entries). */
export function compareScenarios(x, y) {
  const a = scenarioSpot(x.id);
  const b = scenarioSpot(y.id);
  return rank(POSITIONS, a.opener) - rank(POSITIONS, b.opener)
    || rank(KINDS, a.kind) - rank(KINDS, b.kind)
    || rank(POSITIONS, a.other) - rank(POSITIONS, b.other)
    || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
}

/** A sorted copy, in display order. */
export function sortScenarios(list) {
  return list.slice().sort(compareScenarios);
}
