import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, sortScenarios, scenarioSpot, depthLabel, compareDepths } from '../js/scenarios.js';
import { parseRange } from '../js/range.js';
import { preflopNode } from '../js/preflopnodes.js';

test('scenarioSpot reads the opener from every id shape', () => {
  assert.deepEqual(scenarioSpot('srp-utg-btn-100'), { kind: 'srp', opener: 'UTG', other: 'BTN' });
  assert.deepEqual(scenarioSpot('3bet-btn-utg-100'), { kind: '3bet', opener: 'UTG', other: 'BTN' });
  assert.deepEqual(scenarioSpot('4bet-btn-bb-100'), { kind: '4bet', opener: 'BTN', other: 'BB' });
  assert.deepEqual(scenarioSpot('iso-bb-sb-100'), { kind: 'iso', opener: 'BB', other: 'SB' });
  assert.deepEqual(scenarioSpot('limp-sb-bb-100'), { kind: 'limp', opener: 'SB', other: 'BB' });
  assert.deepEqual(scenarioSpot('sqz-bb-co-100'), { kind: 'sqz', opener: 'CO', other: 'BB' });
  assert.deepEqual(scenarioSpot('c4b-sb-btn-100'), { kind: 'c4b', opener: 'BTN', other: 'SB' });
  assert.deepEqual(scenarioSpot('srp-btn-bb-40'), { kind: 'srp', opener: 'BTN', other: 'BB' });
});

test('scenarios sort by first raiser (UTG..BB), then SRP, 3-bet, 4-bet', () => {
  const all = sortScenarios(SCENARIOS).map((s) => s.id);
  const ids = all.filter((id) => !id.endsWith('-rk') && !id.endsWith('a'));
  assert.deepEqual(ids, [
    'srp-utg-hj-100', 'srp-utg-co-100', 'srp-utg-btn-100', 'srp-utg-sb-100', 'srp-utg-bb-100', 'srp-utg-bb-100-sz', 'srp-utg-bb-40', '3bet-hj-utg-100', '3bet-co-utg-100', '3bet-btn-utg-100', '3bet-sb-utg-100', '3bet-bb-utg-100', '4bet-utg-hj-100', '4bet-utg-co-100', '4bet-utg-btn-100', '4bet-utg-sb-100', '4bet-utg-bb-100',
    'srp-hj-co-100', 'srp-hj-btn-100', 'srp-hj-sb-100', 'srp-hj-bb-100', 'srp-hj-bb-100-sz', '3bet-co-hj-100', '3bet-btn-hj-100', '3bet-sb-hj-100', '3bet-bb-hj-100', 'sqz-btn-hj-100', '4bet-hj-co-100', '4bet-hj-btn-100', '4bet-hj-sb-100', '4bet-hj-bb-100',
    'srp-co-btn-100', 'srp-co-btn-100-sz', 'srp-co-sb-100', 'srp-co-bb-200', 'srp-co-bb-100', 'srp-co-bb-100-r2', 'srp-co-bb-100-sz', 'srp-co-bb-40', 'srp-co-bb-25', '3bet-btn-co-100', '3bet-sb-co-100', '3bet-bb-co-100', '3bet-bb-co-100-sz', '3bet-bb-co-40', 'sqz-sb-co-100', 'sqz-bb-co-100', '4bet-co-btn-100', '4bet-co-sb-100', '4bet-co-bb-100', 'c4b-btn-co-100',
    'srp-btn-sb-100', 'srp-btn-bb-200', 'srp-btn-bb-100', 'srp-btn-bb-100-r2', 'srp-btn-bb-100-sz', 'srp-btn-bb-40', 'srp-btn-bb-25', '3bet-sb-btn-200', '3bet-sb-btn-100', '3bet-sb-btn-100-r2', '3bet-sb-btn-100-sz', '3bet-sb-btn-40',
    '3bet-bb-btn-200', '3bet-bb-btn-100', '3bet-bb-btn-100-r2', '3bet-bb-btn-100-sz', '3bet-bb-btn-40', 'sqz-bb-btn-100', '4bet-btn-sb-100', '4bet-btn-bb-100', 'c4b-sb-btn-100',
    'srp-sb-bb-200', 'srp-sb-bb-100', 'srp-sb-bb-100-r2', 'srp-sb-bb-100-sz', 'srp-sb-bb-40', 'limp-sb-bb-100', 'limp-sb-bb-40', 'limp-sb-bb-25', '3bet-bb-sb-100', '3bet-bb-sb-40', '4bet-sb-bb-100',
    'iso-bb-sb-100',
  ]);
});

test('raked-range spots change only the ranges of their base spot', () => {
  const rk = SCENARIOS.filter((s) => s.id.endsWith('-rk'));
  assert.equal(rk.length, 35);
  for (const s of rk) {
    const b = SCENARIOS.find((x) => x.id === s.id.slice(0, -3));
    for (const k of ['pot', 'stack', 'sizes', 'addAllIn', 'allInThreshold', 'maxRaises']) assert.deepEqual(s[k], b[k], `${s.id} ${k}`);
    assert.equal(s.oop.label, b.oop.label);
    assert.notEqual(s.oop.range, b.oop.range);
    assert.notEqual(s.name, b.name);
  }
  const all = sortScenarios(SCENARIOS).map((s) => s.id);
  for (const s of rk) assert.ok(all.indexOf(s.id) > all.indexOf(s.id.slice(0, -3)));
});

test('ante spots: money adds up, both ranges are there', () => {
  const ante = SCENARIOS.filter((s) => s.id.endsWith('a'));
  assert.ok(ante.length === 15);
  const by = (id) => ante.find((s) => s.id === id);
  for (const s of ante) {
    const d = parseFloat(s.id.split('-')[3]);
    // Two equal stacks, the 1bb ante and any folded blinds.
    const dead = s.pot - 2 * (d - s.stack);
    const folded = s.id.startsWith('srp-sb') ? 0 : s.id.startsWith('3bet-sb') ? 1 : 0.5;
    assert.ok(Math.abs(dead - 1 - folded) < 1e-9, `${s.id} dead money ${dead}`);
    for (const side of [s.oop, s.ip]) assert.ok(parseRange(side.range).some((w) => w > 0), s.id);
    for (const side of [s.oop, s.ip]) assert.ok(preflopNode(s.id, side.label.split(' ')[0]), s.id);
  }
  assert.equal(by('srp-sb-bb-40a').pot, 7);
  assert.equal(by('srp-sb-bb-40a').oop.label, 'SB (mở)');
  // What the solved game does with an all-in or an SB limp must not be shown as a fold.
  const sb = preflopNode('srp-sb-bb-40a', 'SB');
  assert.ok(!sb.actions.some((a) => a.key === 'fold'));
});

test('depth labels and order', () => {
  assert.equal(depthLabel('40'), '40bb');
  assert.equal(depthLabel('40a'), '40bb ante');
  assert.deepEqual(['20a', '40a', '100', '40', '60a'].sort(compareDepths), ['100', '60a', '40', '40a', '20a']);
});
