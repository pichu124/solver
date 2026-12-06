import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRange, formatRange, countCombos } from '../js/range.js';

test('parse basic notation', () => {
  assert.equal(countCombos(parseRange('AA')), 6);
  assert.equal(countCombos(parseRange('AKs')), 4);
  assert.equal(countCombos(parseRange('AKo')), 12);
  assert.equal(countCombos(parseRange('AK')), 16);
  assert.equal(countCombos(parseRange('TT+')), 30);
  assert.equal(countCombos(parseRange('A2s+')), 48);
  assert.equal(countCombos(parseRange('22-55')), 24);
  assert.equal(countCombos(parseRange('K9s-K6s')), 16);
  assert.equal(countCombos(parseRange('AhKh, AsKs')), 2);
  assert.ok(Math.abs(countCombos(parseRange('AA:0.5, KK:50')) - 6) < 1e-6);
});

test('format round-trips', () => {
  for (const s of ['TT+, AQs+, AKo', '22-55, A2s-A5s:0.5, KTo+', 'AhKh, QQ', '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o']) {
    const w = parseRange(s);
    const w2 = parseRange(formatRange(w));
    assert.deepEqual(Array.from(w2), Array.from(w), s + ' -> ' + formatRange(w));
  }
});

test('rejects garbage', () => {
  assert.throws(() => parseRange('AXs'));
  assert.throws(() => parseRange('AAs'));
});
