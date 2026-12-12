import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCENARIOS, sortScenarios, scenarioSpot } from '../js/scenarios.js';

test('scenarioSpot reads the opener from every id shape', () => {
  assert.deepEqual(scenarioSpot('srp-utg-btn-100'), { kind: 'srp', opener: 'UTG', other: 'BTN' });
  assert.deepEqual(scenarioSpot('3bet-btn-utg-100'), { kind: '3bet', opener: 'UTG', other: 'BTN' });
  assert.deepEqual(scenarioSpot('4bet-btn-bb-100'), { kind: '4bet', opener: 'BTN', other: 'BB' });
  assert.deepEqual(scenarioSpot('iso-bb-sb-100'), { kind: 'iso', opener: 'BB', other: 'SB' });
  assert.deepEqual(scenarioSpot('limp-sb-bb-100'), { kind: 'limp', opener: 'SB', other: 'BB' });
  assert.deepEqual(scenarioSpot('srp-btn-bb-40'), { kind: 'srp', opener: 'BTN', other: 'BB' });
});

test('scenarios sort by first raiser (UTG..BB), then SRP, 3-bet, 4-bet', () => {
  const ids = sortScenarios(SCENARIOS).map((s) => s.id);
  assert.deepEqual(ids, [
    'srp-utg-hj-100', 'srp-utg-co-100', 'srp-utg-btn-100', 'srp-utg-bb-100', 'srp-utg-bb-40', '3bet-hj-utg-100', '3bet-co-utg-100', '3bet-btn-utg-100', '3bet-sb-utg-100', '3bet-bb-utg-100', '4bet-utg-btn-100',
    'srp-hj-co-100', 'srp-hj-btn-100', 'srp-hj-bb-100', '3bet-co-hj-100', '3bet-btn-hj-100', '3bet-sb-hj-100', '3bet-bb-hj-100', '4bet-hj-co-100', '4bet-hj-btn-100',
    'srp-co-btn-100', 'srp-co-bb-200', 'srp-co-bb-100', 'srp-co-bb-100-sz', 'srp-co-bb-40', 'srp-co-bb-25', '3bet-btn-co-100', '3bet-sb-co-100', '3bet-bb-co-100', '3bet-bb-co-40', '4bet-co-btn-100', '4bet-co-sb-100', '4bet-co-bb-100',
    'srp-btn-sb-100', 'srp-btn-bb-200', 'srp-btn-bb-100', 'srp-btn-bb-100-sz', 'srp-btn-bb-40', 'srp-btn-bb-25', '3bet-sb-btn-200', '3bet-sb-btn-100', '3bet-sb-btn-100-sz', '3bet-sb-btn-40',
    '3bet-bb-btn-200', '3bet-bb-btn-100', '3bet-bb-btn-100-sz', '3bet-bb-btn-40', '4bet-btn-sb-100', '4bet-btn-bb-100',
    'srp-sb-bb-200', 'srp-sb-bb-100', 'srp-sb-bb-100-sz', 'srp-sb-bb-40', 'limp-sb-bb-100', 'limp-sb-bb-40', 'limp-sb-bb-25', '3bet-bb-sb-100', '3bet-bb-sb-40', '4bet-sb-bb-100',
    'iso-bb-sb-100',
  ]);
});

test('library manifest on disk is in display order', () => {
  const man = JSON.parse(fs.readFileSync(new URL('../library/index.json', import.meta.url), 'utf8'));
  assert.deepEqual(man.scenarios.map((s) => s.id), sortScenarios(man.scenarios).map((s) => s.id));
});
