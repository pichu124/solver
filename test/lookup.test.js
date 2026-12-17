import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBoard } from '../js/cards.js';
import { canonicalFlop, flopCode } from '../js/flops.js';
import { findSpot, suitMaps, mapCard, lookupOf } from '../js/lookup.js';
import { SCENARIOS } from '../js/scenarios.js';

const ids = SCENARIOS.map((s) => s.id);

test('findSpot matches the two seats in either order', () => {
  assert.equal(findSpot(ids, { kind: 'srp', depth: '100', hero: 'BTN', villain: 'BB' }), 'srp-btn-bb-100');
  assert.equal(findSpot(ids, { kind: 'srp', depth: '100', hero: 'BB', villain: 'BTN' }), 'srp-btn-bb-100');
  assert.equal(findSpot(ids, { kind: '3bet', depth: '100', hero: 'BTN', villain: 'BB' }), '3bet-bb-btn-100');
  assert.equal(findSpot(ids, { kind: 'srp', depth: '40', hero: 'BB', villain: 'BTN' }), 'srp-btn-bb-40');
  assert.equal(findSpot(ids, { kind: 'iso', depth: '100', hero: 'SB', villain: 'BB' }), 'iso-bb-sb-100');
  assert.equal(findSpot(ids, { kind: 'srp', depth: '100', hero: 'BB', villain: 'BB' }), null);
  assert.equal(findSpot(ids, { kind: '4bet', depth: '25', hero: 'BTN', villain: 'BB' }), null);
});

test('findSpot prefers standard sizes over the multi-size variant', () => {
  assert.equal(findSpot(['srp-btn-bb-100-sz', 'srp-btn-bb-100'], { kind: 'srp', depth: '100', hero: 'BTN', villain: 'BB' }), 'srp-btn-bb-100');
  assert.equal(lookupOf('srp-btn-bb-100-sz').sz, true);
});

test('suitMaps maps a real flop onto its library flop and back', () => {
  for (const b of ['Ah Kd 9c', '7s 7h 2d', 'Qc Jc 2c', 'Th 9h 3s', '5d 4c 3h', 'Kc Kd Ks']) {
    const flop = parseBoard(b);
    const { canon, toLib, toUser } = suitMaps(flop);
    assert.deepEqual(canon, canonicalFlop(flop));
    const mapped = flop.map((c) => mapCard(c, toLib)).sort((x, y) => y - x);
    assert.equal(flopCode(mapped), flopCode(canon), b);
    for (const c of canon) assert.ok(flop.includes(mapCard(c, toUser)), b);
    for (let s = 0; s < 4; s++) assert.equal(toUser[toLib[s]], s);
  }
});
