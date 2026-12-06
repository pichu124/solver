import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, parseBoard, categoryOf, comboIndex, COMBO_CARDS, CLASS_COMBOS, className } from '../js/cards.js';

const ev = (s) => evaluate(parseBoard(s));

test('hand categories', () => {
  const cases = [
    ['AsKsQsJsTs2c3d', 8], ['9c9d9h9s2c3d4h', 7], ['KcKdKh2s2c7d8h', 6], ['2h5h9hJhKh3c4d', 5],
    ['As2d3c4h5s9dKc', 4], ['7c7d7h2s3c9dJh', 3], ['7c7d2h2s3c9dJh', 2], ['7c7d2h4s3c9dJh', 1], ['AcKd2h4s7c9dJh', 0],
  ];
  for (const [s, cat] of cases) assert.equal(categoryOf(ev(s)), cat, s);
});

test('hand ordering', () => {
  assert.ok(ev('As2d3c4h5s9dKc') < ev('2s3d4c5h6s9dKc'), 'wheel < six-high straight');
  assert.ok(ev('AhAd2c3d7h9sJc') > ev('KhKd2c3d7h9sAc'), 'AA > KK');
  assert.ok(ev('AhAdKcKd7h9s2c') > ev('AhAdKcKd7h8s2c'), 'kicker');
  assert.equal(ev('AhKd2c3d7h9sJc'), ev('AsKc2c3d7h9sJc'), 'same strength');
  assert.ok(ev('KcKdKh2s2c7d7h') > ev('KcKdKh2s2c7d6h'), 'full house picks best pair');
  assert.ok(ev('8h9hThJhQh2c3d') > ev('AcAdAhAs2c3d4h'), 'straight flush beats quads');
});

test('combo indexing', () => {
  const seen = new Set();
  for (let a = 1; a < 52; a++) for (let b = 0; b < a; b++) seen.add(comboIndex(a, b));
  assert.equal(seen.size, 1326);
  const i = comboIndex(51, 50);
  assert.deepEqual([COMBO_CARDS[i * 2], COMBO_CARDS[i * 2 + 1]], [51, 50]);
  assert.equal(CLASS_COMBOS.reduce((s, l) => s + l.length, 0), 1326);
  assert.equal(className(0), 'AA');
  assert.equal(className(1), 'AKs');
  assert.equal(className(13), 'AKo');
});
