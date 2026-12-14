import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { flopFromTransport } from '../js/libformat.js';

const script = new URL('../scripts/hf-library.mjs', import.meta.url).pathname;
const fixture = (n) => new URL(`fixtures/${n}`, import.meta.url).pathname;

test('hf-library add writes the flop, the scenario index and the manifest', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hflib-'));
  const src = path.join(tmp, 'src'), dir = path.join(tmp, 'hf');
  fs.mkdirSync(src);
  fs.copyFileSync(fixture('4bet-co-bb-100-AsAhAd.bin'), path.join(src, 'AsAhAd.bin'));
  fs.copyFileSync(fixture('4bet-co-bb-100-AsAhAd.json'), path.join(src, 'AsAhAd.json'));
  const run = () => spawnSync(process.execPath, [script, 'add', dir, '4bet-co-bb-100', src], { encoding: 'utf8' });
  let r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), ['4bet-co-bb-100/flops/AsAhAd.zbin', '4bet-co-bb-100/index.json', 'index.json']);
  r = run(); // adding again replaces the entry
  assert.equal(r.status, 0, r.stderr);
  const idx = JSON.parse(fs.readFileSync(path.join(dir, '4bet-co-bb-100/index.json'), 'utf8'));
  assert.equal(idx.flops.length, 1);
  assert.equal(idx.flops[0].file, 'flops/AsAhAd.zbin');
  assert.equal(idx.settings.solver, 'texassolver');
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  assert.deepEqual(man.scenarios.map((s) => [s.id, s.path, s.count]), [['4bet-co-bb-100', '4bet-co-bb-100/index.json', 1]]);
  const z = fs.readFileSync(path.join(dir, '4bet-co-bb-100/flops/AsAhAd.zbin'));
  assert.deepEqual(Buffer.from(flopFromTransport(new Uint8Array(zlib.inflateRawSync(z)))), fs.readFileSync(fixture('4bet-co-bb-100-AsAhAd.bin')));
  fs.rmSync(tmp, { recursive: true, force: true });
});
