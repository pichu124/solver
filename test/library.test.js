import test from 'node:test';
import assert from 'node:assert/strict';
import { Solver } from '../js/solver.js';
import { allFlops, orderedFlops, canonicalFlop, flopCode } from '../js/flops.js';
import { parseBoard } from '../js/cards.js';
import { extractFlop } from '../js/libbuild.js';
import { decodeFlopHeader, decodeFlopNode, flopToTransport, flopFromTransport, isPlainFlopFile } from '../js/libformat.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { getScenario, scenarioCfg } from '../js/scenarios.js';

test('1755 canonical flops covering all 22100', () => {
  const f = allFlops();
  assert.equal(f.length, 1755);
  assert.equal(f.reduce((s, x) => s + x.weight, 0), 22100);
  assert.equal(flopCode(canonicalFlop(parseBoard('2c Kd 7h'))), flopCode(canonicalFlop(parseBoard('7s 2d Kc'))));
  const o = orderedFlops();
  assert.equal(new Set(o.map((x) => x.code)).size, 1755);
});

test('library file round-trips the solver output', () => {
  // Use a river board so the test is fast: extractFlop stores the first street's decisions.
  const sc = getScenario('3bet-bb-btn-100');
  const s = new Solver(scenarioCfg(sc, parseBoard('Ks 7d 2c 9h 3s')));
  for (let i = 0; i < 60; i++) s.iterate();
  const { bytes, summary } = extractFlop(s, { code: 'test' });
  const file = decodeFlopHeader(bytes);
  assert.ok(file.header.nodes.length > 3);
  assert.equal(summary.root.freq.length, file.header.nodes[0].actions.length);
  file.header.nodes.forEach((nd, k) => {
    const q = s.query(nd.path);
    const d = decodeFlopNode(file, k);
    for (let i = 0; i < q.strategy.length; i++) assert.ok(Math.abs(q.strategy[i] - d.strategy[i]) < 0.01);
    for (const p of [0, 1]) {
      for (let i = 0; i < q.ev[p].length; i++) {
        if (Number.isFinite(q.ev[p][i])) assert.ok(Math.abs(q.ev[p][i] - d.ev[p][i]) < 0.02, `ev ${q.ev[p][i]} vs ${d.ev[p][i]}`);
        if (Number.isFinite(q.eq[p][i])) assert.ok(Math.abs(q.eq[p][i] - d.eq[p][i]) < 0.005);
      }
    }
  });
});

test('compressed transport form restores library files byte for byte', () => {
  const man = JSON.parse(fs.readFileSync(new URL('../library/index.json', import.meta.url)));
  for (const sc of man.scenarios.slice(0, 3)) {
    const idx = JSON.parse(fs.readFileSync(new URL(`../library/${sc.path}`, import.meta.url)));
    const dir = new URL(`../library/${sc.path.replace(/[^/]+$/, '')}`, import.meta.url);
    for (const f of idx.flops.slice(0, 3)) {
      const raw = new Uint8Array(fs.readFileSync(new URL(f.file, dir)));
      const t = flopToTransport(raw);
      const z = new Uint8Array(zlib.deflateRawSync(t));
      assert.ok(!isPlainFlopFile(z) && isPlainFlopFile(raw));
      assert.deepEqual(flopFromTransport(new Uint8Array(zlib.inflateRawSync(z))), raw);
    }
  }
});
