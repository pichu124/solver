// "Range preflop" tab: the two preflop ranges behind every library scenario, drawn as
// 13x13 charts. These are the inputs the flop library was solved for (simplified 100bb
// cash ranges), not the output of a preflop solver.
//
// One spot at a time, picked like in the library (stack, pot type, opener, opponent), with
// an overview mode that draws every spot of the current pot type and stack as small charts.
import { SCENARIOS, sortScenarios, POSITIONS } from './scenarios.js';
import { parseRange, countCombos } from './range.js';
import { CLASS_COMBOS, className, NUM_COMBOS } from './cards.js';
import { spotOf, pickerHtml, KIND_LABEL } from './spotpicker.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));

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

/** Class weights, combo count and share of all hands of a range string (cached). */
const stats = new Map();
function rangeStats(range) {
  let s = stats.get(range);
  if (!s) {
    const weights = parseRange(range);
    const cw = classWeights(weights);
    const n = countCombos(weights);
    s = { cw, n, pct: (n / NUM_COMBOS) * 100, b: breakdown(cw) };
    stats.set(range, s);
  }
  return s;
}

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

/** A label-free 13x13 heat map for the overview. */
function miniHtml(cw) {
  let html = '<div class="pf-mini">';
  for (let c = 0; c < 169; c++) html += cw[c] > 0 ? `<i style="opacity:${(0.25 + 0.75 * cw[c]).toFixed(2)}"></i>` : '<i class="o"></i>';
  return html + '</div>';
}

function rangeCard(side, pos) {
  const { cw, n, pct, b } = rangeStats(side.range);
  return `<div class="pf-range">
    <div class="pf-head"><span class="pf-who"><b>${esc(side.label)}</b> <span class="pf-tag">${pos}</span></span>
      <span><b>${pct.toFixed(1)}%</b> tay bài · ${num(n)} combo</span></div>
    ${gridHtml(cw)}
    <div class="pf-split">Đôi ${num(b.pair)} · Đồng chất ${num(b.suited)} · Khác chất ${num(b.offsuit)} combo</div>
    <details class="pf-text"><summary>Dạng chữ</summary><code>${esc(side.range)}</code></details>
  </div>`;
}

export function initPreflop(ctx) {
  const list = sortScenarios(SCENARIOS);
  const byId = new Map(list.map((sc) => [sc.id, sc]));
  const spots = list.map((sc) => spotOf(sc.id)).filter((x) => !x.sz);
  const side = document.getElementById('pfSide');
  const main = document.getElementById('pfMain');
  let cur = spots[0];
  let mode = 'one';
  try {
    const want = localStorage.getItem('gto.pfSpot');
    cur = spots.find((x) => x.id === want) || cur;
    if (localStorage.getItem('gto.pfMode') === 'all') mode = 'all';
  } catch (e) { /* storage off */ }

  // Spots whose two ranges are the same as this one's (other stacks, multi-size versions).
  const sameRanges = (sc) => spots.filter((x) => x.id !== sc.id
    && byId.get(x.id).oop.range === sc.oop.range && byId.get(x.id).ip.range === sc.ip.range);

  function renderOne() {
    const sc = byId.get(cur.id);
    main.innerHTML = `<div class="pf-pair">${rangeCard(sc.oop, 'OOP')}${rangeCard(sc.ip, 'IP')}</div>`;
  }

  function renderAll() {
    const mates = spots.filter((x) => x.g === cur.g && x.depth === cur.depth);
    const rows = [...new Set(mates.map((x) => x.row))];
    const order = (c) => { const i = POSITIONS.indexOf(c); return i < 0 ? POSITIONS.length : i; };
    const cols = [...new Set(mates.map((x) => x.btn))].sort((a, b) => order(a) - order(b));
    let html = `<p class="hint pf-all-hint">${KIND_LABEL[cur.g]} · ${cur.depth}bb: mỗi ô là range của người ở hàng (trái) và người ở cột (phải), kèm % tay bài;
      độ đậm là tần suất. Bấm một ô để xem chi tiết.</p><div class="pf-matrix" style="grid-template-columns:auto repeat(${cols.length}, minmax(0, 1fr))">`;
    html += '<span></span>' + cols.map((c) => `<span class="pf-mh">${esc(c)}</span>`).join('');
    for (const r of rows) {
      html += `<span class="pf-mh pf-mr">${cur.g === 'limp' ? 'SB limp' : `${esc(r)} mở`}</span>`;
      for (const c of cols) {
        const x = mates.find((y) => y.row === r && y.btn === c);
        if (!x) { html += '<span class="pf-empty"></span>'; continue; }
        const sc = byId.get(x.id);
        // Row player (the first raiser, or SB in limped pots) on the left.
        const [l, r2] = sc.oop.label.startsWith(x.row) ? [sc.oop, sc.ip] : [sc.ip, sc.oop];
        const a = rangeStats(l.range);
        const b = rangeStats(r2.range);
        html += `<button type="button" class="pf-cellbtn${x.id === cur.id ? ' on' : ''}" data-id="${esc(x.id)}" title="${esc(sc.name)}">
          <span class="pf-minis">${miniHtml(a.cw)}${miniHtml(b.cw)}</span>
          <span class="pf-pcts">${a.pct.toFixed(1)}% · ${b.pct.toFixed(1)}%</span></button>`;
      }
    }
    main.innerHTML = html + '</div>';
  }

  function render() {
    const sc = byId.get(cur.id);
    const dup = sameRanges(sc).map((x) => `${x.depth}bb`);
    const modeBtn = (m, label) => `<button type="button" data-mode="${m}" class="${mode === m ? 'on' : ''}">${label}</button>`;
    side.innerHTML = `<span class="seg pf-mode">${modeBtn('one', 'Một tình huống')}${modeBtn('all', 'Tổng quan')}</span>
      <div class="ps-picker">${pickerHtml(spots, cur, { sizes: false, name: sc.name })}</div>
      <p class="hint pf-desc">${esc(sc.desc)}${dup.length ? `<br>Cùng range với bản ${[...new Set(dup)].join(', ')}.` : ''}</p>
      <div class="row pf-actions">
        <button type="button" class="btn small" data-act="lib">Xem thư viện flop</button>
        <button type="button" class="btn small" data-act="solve">Dùng trong Tự giải</button>
      </div>
      <details class="ps-about"><summary>Về các range này</summary><p class="hint">
        Range <b>giả định đầu vào</b> mà thư viện flop đã giải theo (cash 6-max), đơn giản hoá từ các bảng range phổ biến,
        không phải kết quả của solver preflop. Phần tô màu trong mỗi ô là tần suất tay đó có trong range;
        số nhỏ ở góc là % khi tay chỉ có một phần. Rê chuột lên ô để xem số combo.</p></details>`;
    if (mode === 'all') renderAll(); else renderOne();
  }

  function select(id, m = mode) {
    const x = spots.find((y) => y.id === id);
    if (!x) return;
    cur = x;
    mode = m;
    try { localStorage.setItem('gto.pfSpot', id); localStorage.setItem('gto.pfMode', mode); } catch (e) { /* storage off */ }
    render();
  }

  side.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.mode) select(cur.id, b.dataset.mode);
    else if (b.dataset.id) select(b.dataset.id);
    else if (b.dataset.act === 'lib') ctx.openLibrary(cur.id);
    else if (b.dataset.act === 'solve') ctx.useInSolver(byId.get(cur.id));
  });
  main.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) select(b.dataset.id, 'one');
  });
  render();
}
