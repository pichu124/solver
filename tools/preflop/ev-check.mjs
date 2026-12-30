// node tools/preflop/ev-check.mjs SCENARIO DIR [CALL_COST PLAYER]
//      (CALL_COST PLAYER may be left out: worked out from the scenario)
//
// Postflop check of a caller's range against the solved library, independent of any preflop
// solver: the EV (bb) of the caller's hands at the start of the flop,
// averaged over the flops in DIR (index.json + CODE.zbin), minus what the call cost.
// Below zero the hand loses compared with folding.
import { readFileSync, existsSync } from 'node:fs';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { decodeFlopHeader, decodeFlopNode, flopFromTransport, isPlainFlopFile } from '../../js/libformat.js';
import { getScenario } from '../../js/scenarios.js';
import { parseRange } from '../../js/range.js';
import { COMBO_CARDS, CLASS_COMBOS, classOfCombo, className } from '../../js/cards.js';

const [id, dir, costArg, player] = process.argv.slice(2);
const sc = getScenario(id);
const P = player !== undefined ? +player : sc.ip.label.includes('call') ? 1 : 0;
/** What the caller adds: all it has put in by the flop less what it had in before the call. */
function callCost() {
  const [kind, a, b, d] = id.split('-');
  if (d.endsWith('a')) return parseFloat(d) - sc.stack - (kind === 'srp' ? 1 : { 60: 2.3, 40: 2.2 }[parseFloat(d)]);
  const before = kind === 'srp' ? { bb: 1, sb: 0.5 }[b] || 0
    : kind === '3bet' ? (b === 'sb' ? 3 : 2.5) // a 3-bets, b opened and calls
      : kind === '4bet' ? (b === 'bb' && a === 'sb' ? 10 : b === 'sb' || b === 'bb' ? 11 : 8) : NaN;
  return 100 - sc.stack - before;
}
const cost = costArg !== undefined ? +costArg : callCost();
const w = parseRange(P ? sc.ip.range : sc.oop.range);
const idx = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
const S = CLASS_COMBOS.map(() => ({ sw: 0, sx: 0, sxx: 0, n: 0 }));
let files = 0;
for (const f of idx.flops) {
  const p = `${dir}/${f.code}.zbin`;
  if (!existsSync(p)) continue;
  let b = readFileSync(p);
  if (!isPlainFlopFile(b)) { try { b = inflateRawSync(b); } catch { b = inflateSync(b); } b = flopFromTransport(new Uint8Array(b)); }
  const file = decodeFlopHeader(new Uint8Array(b));
  const d = decodeFlopNode(file, 0);
  const cards = new Set(f.cards);
  const hands = [];
  for (let i = 0; i < 1326; i++) if (w[i] > 0 && !cards.has(cardsOf(i)[0]) && !cards.has(cardsOf(i)[1])) hands.push(i);
  if (hands.length !== file.header.hands[P]) throw new Error(`${f.code}: ${hands.length} hands, file has ${file.header.hands[P]}`);
  if (!files) {
    let a = 0, t = 0;
    hands.forEach((h, i) => { if (Number.isFinite(d.ev[P][i])) { a += w[h] * d.ev[P][i]; t += w[h]; } });
    console.log(`${f.code}: mean EV of the range ${(a / t).toFixed(3)} (index says ${f.ev[P]}), pot ${sc.pot}`);
  }
  const m = new Map();
  hands.forEach((h, i) => { const e = d.ev[P][i]; if (Number.isFinite(e)) { const c = classOfCombo(h); const x = m.get(c) || [0, 0]; x[0] += e; x[1]++; m.set(c, x); } });
  for (const [c, [s, n]] of m) { const e = s / n, k = f.weight * n; const q = S[c]; q.sw += k; q.sx += k * e; q.sxx += k * e * e; q.n++; }
  files++;
}
function cardsOf(i) { const c = COMBO_CARDS[i]; return Array.isArray(c) || ArrayBuffer.isView(c) ? c : [COMBO_CARDS[2 * i], COMBO_CARDS[2 * i + 1]]; }
const rows = S.map((q, c) => ({ hand: className(c), f: CLASS_COMBOS[c].reduce((t, i) => t + w[i], 0) / CLASS_COMBOS[c].length, net: q.sx / q.sw - cost, se: Math.sqrt(Math.max(0, q.sxx / q.sw - (q.sx / q.sw) ** 2) / q.n), k: CLASS_COMBOS[c].length })).filter((r) => r.f > 0);
rows.sort((a, b) => a.net - b.net);
const all = rows.reduce((t, r) => t + r.f * r.k, 0);
const bad = rows.filter((r) => r.net < 0), sure = rows.filter((r) => r.net < -2 * r.se);
const pc = (l) => ((100 * l.reduce((t, r) => t + r.f * r.k, 0)) / all).toFixed(1);
console.log(`${id} ${(P ? sc.ip : sc.oop).label}, call costs ${cost}bb: ${files} flops, ${rows.length} hand classes. Losing vs folding: ${bad.length} (${pc(bad)}% of the range), beyond 2 standard errors: ${sure.length} (${pc(sure)}%)`);
console.log('worst:', rows.slice(0, 40).map((r) => `${r.hand} ${r.net.toFixed(2)}±${r.se.toFixed(2)}`).join(', '));
