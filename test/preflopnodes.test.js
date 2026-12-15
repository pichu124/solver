import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../js/scenarios.js';
import { preflopNode, ACTION_COLORS } from '../js/preflopnodes.js';

test('every scenario side has a preflop decision that adds up and leads to the spot', () => {
  for (const sc of SCENARIOS) {
    for (const side of [sc.oop, sc.ip]) {
      const seat = side.label.split(' ')[0];
      const n = preflopNode(sc.id, seat);
      assert.ok(n, `${sc.id} ${seat}: no node`);
      assert.equal(n.actions.filter((a) => a.on).length, 1, `${sc.id} ${seat}: one action leads to the spot`);
      for (const a of n.actions) assert.ok(ACTION_COLORS[a.key], `${sc.id} ${seat}: color for ${a.key}`);
      for (let c = 0; c < 169; c++) {
        const r = n.reach ? n.reach[c] : 1;
        const s = n.actions.reduce((x, a) => x + a.cw[c], 0);
        assert.ok(Math.abs(s - r) < 2e-3, `${sc.id} ${seat} class ${c}: actions ${s} vs reach ${r}`);
      }
    }
  }
});
