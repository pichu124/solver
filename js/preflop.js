// "Range preflop" tab: the two preflop ranges behind every library scenario, drawn as
// 13x13 charts. These are the inputs the flop library was solved for (simplified 100bb
// cash ranges), not the output of a preflop solver.
import { SCENARIOS } from './scenarios.js';
import { parseRange, countCombos } from './range.js';
import { CLASS_COMBOS, className, NUM_COMBOS } from './cards.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Pot type order: single-raised pots first, then 3-bet and 4-bet pots.
const KIND = (id) => (id.startsWith('srp') ? 0 : id.startsWith('3bet') ? 1 : 2);
const KIND_NAMES = ['Pot thường (SRP)', 'Pot 3-bet', 'Pot 4-bet'];

function classWeights(weights) {
  const out = new Float32Array(169);
  for (let c = 0; c < 169; c++) {
    const combos = CLASS_COMBOS[c];
    let s = 0;
    for (const i of combos) s += weights[i];
    out[c] = s / combos.length;
  }
  return out;
}

/** Combos split into pairs / suited / offsuit, from 13x13 class weights. */
function breakdown(cw) {
  const b = { pair: 0, suited: 0, offsuit: 0 };
  for (let c = 0; c < 169; c++) {
    const name = className(c);
    const n = CLASS_COMBOS[c].length * cw[c];
    if (name.length === 2) b.pair += n;
    else if (name[2] === 's') b.suited += n;
    else b.offsuit += n;
  }
  return b;
}

const num = (n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));

function gridHtml(cw) {
  let html = '<div class="grid13 pf-grid">';
  for (let c = 0; c < 169; c++) {
    const w = cw[c];
    const name = className(c);
    const n = CLASS_COMBOS[c].length;
    const tip = w > 0 ? `${name}: ${Math.round(w * 100)}% (${num(w * n)}/${n} combo)` : `${name}: không có trong range`;
    const part = w > 0 && w < 0.995 ? `<span class="pf-w">${Math.round(w * 100)}</span>` : '';
    html += `<div class="cell${w > 0 ? '' : ' dim'}" title="${esc(tip)}"><div class="fill" style="height:${(w * 100).toFixed(1)}%"></div>`
      + `<span class="lbl">${name}</span>${part}</div>`;
  }
  return html + '</div>';
}

function rangeCard(side) {
  const weights = parseRange(side.range);
  const cw = classWeights(weights);
  const n = countCombos(weights);
  const b = breakdown(cw);
  return `<div class="pf-range">
    <div class="pf-head"><b>${esc(side.label)}</b>
      <span>${num(n)} combo · ${((n / NUM_COMBOS) * 100).toFixed(1)}% tay bài</span></div>
    ${gridHtml(cw)}
    <div class="pf-split">Đôi ${num(b.pair)} · Đồng chất ${num(b.suited)} · Khác chất ${num(b.offsuit)}</div>
    <details class="pf-text"><summary>Dạng chữ</summary><code>${esc(side.range)}</code></details>
  </div>`;
}

export function initPreflop(ctx) {
  const root = document.getElementById('pfList');
  const order = SCENARIOS.map((sc, i) => ({ sc, i })).sort((a, b) => KIND(a.sc.id) - KIND(b.sc.id) || a.i - b.i);
  let html = '';
  let kind = -1;
  for (const { sc } of order) {
    if (KIND(sc.id) !== kind) {
      kind = KIND(sc.id);
      html += `<h3 class="pf-kind">${KIND_NAMES[kind]}</h3>`;
    }
    html += `<article class="pf-spot" data-id="${esc(sc.id)}">
      <h4>${esc(sc.name)}</h4>
      <p class="hint">${esc(sc.desc)}</p>
      <div class="pf-pair">${rangeCard(sc.oop)}${rangeCard(sc.ip)}</div>
      <div class="row pf-actions">
        <button type="button" class="btn small" data-act="lib">Xem thư viện flop</button>
        <button type="button" class="btn small" data-act="solve">Dùng 2 range này trong Tự giải</button>
      </div>
    </article>`;
  }
  root.innerHTML = html;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.closest('.pf-spot').dataset.id;
    const sc = SCENARIOS.find((s) => s.id === id);
    if (btn.dataset.act === 'lib') ctx.openLibrary(id);
    else ctx.useInSolver(sc);
  });
}
