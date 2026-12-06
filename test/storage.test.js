import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver } from '../js/solver.js';
import { parseBoard } from '../js/cards.js';
import { parseRange } from '../js/range.js';
import { parseSizes } from '../js/tree.js';
import {
  packSolution, unpackSolution, makeZip, readZip, cfgToJSON, cfgFromJSON, cfgKeyString, hashString, crc32,
} from '../js/storage.js';

function cfg(board = 'Qs Jh 2h 8d 3c') {
  const st = { bet: parseSizes('50, 100'), raise: parseSizes('60') };
  return {
    board: parseBoard(board),
    ranges: [parseRange('22+, A2s+, KTs+, QTs+, JTs, T9s, 98s, ATo+, KJo+'), parseRange('33+, A5s+, K9s+, Q9s+, J9s+, T9s, AJo+, KQo')],
    startingPot: 10, effectiveStack: 50, sizes: [[st, st, st], [st, st, st]],
    addAllIn: true, allInThreshold: 0.8, maxRaises: 2,
  };
}

test('crc32 matches known value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('zip round-trip', async () => {
  const data = new Uint8Array(100000).map((_, i) => (i * 7) % 13);
  const zip = await makeZip('a.bin', data);
  const { name, data: back } = await readZip(zip);
  assert.equal(name, 'a.bin');
  assert.deepEqual(back, data);
});

test('config key ignores flop order, keeps turn position', () => {
  const a = cfg('Qs Jh 2h 8d'), b = cfg('2h Qs Jh 8d'), c = cfg('Qs Jh 8d 2h');
  assert.equal(cfgKeyString(a), cfgKeyString(b));
  assert.notEqual(cfgKeyString(a), cfgKeyString(c));
  assert.equal(hashString(cfgKeyString(a)), hashString(cfgKeyString(b)));
  const back = cfgFromJSON(JSON.parse(JSON.stringify(cfgToJSON(a))));
  assert.deepEqual(Array.from(back.ranges[0]), Array.from(a.ranges[0]));
});

test('saved solution reloads with same strategy and exploitability', async () => {
  const c = cfg();
  const s = new Solver(c);
  for (let i = 0; i < 300; i++) s.iterate();
  const ex = s.exploitability().pct;
  const header = { cfg: cfgToJSON(c), iteration: s.iteration };
  const zip = await packSolution(header, s.exportStrategy());

  const { header: h, strategy } = await unpackSolution(zip);
  const s2 = new Solver(cfgFromJSON(h.cfg));
  s2.importStrategy(strategy, h.iteration);
  const ex2 = s2.exploitability().pct;
  assert.ok(Math.abs(ex2 - ex) < 0.1, `exploitability ${ex}% vs reloaded ${ex2}%`);
  const q1 = s.query([0]), q2 = s2.query([0]);
  for (let i = 0; i < q1.strategy.length; i++) assert.ok(Math.abs(q1.strategy[i] - q2.strategy[i]) < 0.005);
  assert.throws(() => s2.iterate());
  assert.throws(() => new Solver(cfg('Qs Jh 2h 8d 4c')).importStrategy(strategy.subarray(1)));
});
