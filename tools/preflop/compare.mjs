// node tools/preflop/compare.mjs SOLVED.json [SOLVED2.json]
//
// Compare the preflop ranges of the 100bb library scenarios (js/scenarios.js) with a game
// solved by gto-preflop: size of each range (% of all hands) and overlap (sum of the
// smaller over sum of the larger frequency, 100% = identical). With a second file the last
// column is the overlap between the two solves, i.e. how settled the solver itself is.
import { readFileSync } from 'node:fs';
import { SCENARIOS } from '../../js/scenarios.js';
import { parseRange } from '../../js/range.js';
import { CLASS_COMBOS, className } from '../../js/cards.js';

const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const names = CLASS_COMBOS.map((_, c) => className(c));
const combos = CLASS_COMBOS.map((x) => x.length);

export function load(file) {
  const g = JSON.parse(readFileSync(file, 'utf8'));
  const order = names.map((n) => g.classes.indexOf(n));
  if (order.some((i) => i < 0)) throw new Error('unknown class names in ' + file);
  const nodes = new Map(g.nodes.map((n) => [n.line.replace(/[\d.]+(?= |$)/g, ''), n]));
  return { g, order, nodes };
}
const freq = (s, n, kind) => {
  const i = n.actions.findIndex((a) => a.kind === kind);
  return i < 0 ? null : s.order.map((k) => n.strategy[i][k]);
};

/** The actions [seat, kind] of a scenario id, or null when it is not a plain pot. */
export function lineOf(id) {
  const [kind, a, b] = id.toUpperCase().split('-');
  const opener = kind === '3BET' ? b : a;
  const other = kind === '3BET' ? a : b;
  if (!['SRP', '3BET', '4BET'].includes(kind)) return null;
  const line = [];
  for (const p of SEATS) {
    if (p === opener) line.push([p, 'raise']);
    else if (p === other) line.push([p, kind === 'SRP' ? 'call' : 'raise']);
    else line.push([p, 'fold']);
  }
  if (kind === '3BET') line.push([opener, 'call']);
  if (kind === '4BET') line.push([opener, 'raise'], [other, 'call']);
  return line;
}

/** Range (per class 0..1) with which each seat takes its actions along `line`. */
export function rangesOf(s, line) {
  const out = {};
  const at = [];
  for (const [seat, kind] of line) {
    const n = s.nodes.get(at.join(' '));
    if (!n || n.actor !== seat) return null;
    const f = freq(s, n, kind);
    if (!f) return null;
    out[seat] = out[seat] ? out[seat].map((x, c) => x * f[c]) : f;
    at.push(`${seat}:${kind}`);
  }
  return out;
}
export const size = (r) => r.reduce((t, x, c) => t + x * combos[c], 0) / 13.26;
export function overlap(a, b) {
  let lo = 0, hi = 0;
  a.forEach((x, c) => { lo += Math.min(x, b[c]) * combos[c]; hi += Math.max(x, b[c]) * combos[c]; });
  return hi ? (100 * lo) / hi : 100;
}
export function handRange(str) {
  const w = parseRange(str);
  return CLASS_COMBOS.map((ix) => ix.reduce((t, i) => t + w[i], 0) / ix.length);
}
export { names, combos };

if (process.argv[1]?.endsWith('compare.mjs')) {
  const [A, B] = process.argv.slice(2).map(load);
  const last = A.g.log.at(-1);
  console.log(`iterations ${last.iter}, gap ${last.gaps.reduce((x, y) => x + y).toFixed(4)} bb, EV ${last.evs.map((x) => x.toFixed(3)).join(' ')}`);
  const row = (l, h, s, t) => console.log(`${l.padEnd(24)} hand ${size(h).toFixed(1).padStart(5)}%  solver ${size(s).toFixed(1).padStart(5)}%  overlap ${overlap(h, s).toFixed(0).padStart(3)}%${t ? `  solver2 ${size(t).toFixed(1).padStart(5)}% (${overlap(s, t).toFixed(0)}%)` : ''}`);
  for (const sc of SCENARIOS) {
    if (!sc.id.endsWith('-100')) continue;
    const line = lineOf(sc.id);
    if (!line) continue;
    const s = rangesOf(A, line), t = B && rangesOf(B, line);
    if (!s) { console.log(sc.id.padEnd(24), 'line not reached by the solver'); continue; }
    for (const side of [sc.oop, sc.ip]) {
      const seat = side.label.split(' ')[0];
      row(`${sc.id} ${seat}`, handRange(side.range), s[seat], t?.[seat]);
    }
  }
}
