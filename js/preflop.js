// "Range preflop" tab: the two preflop ranges behind every library scenario, drawn as
// 13x13 charts. These are the inputs the flop library was solved for (simplified 100bb
// cash ranges), not the output of a preflop solver.
//
// One spot at a time, picked like in the library (stack, pot type, opener, opponent), with
// an overview mode that draws every spot of the current pot type and stack as small charts.
// Each chart is the player's whole preflop decision, colored by action (raise / call / fold),
// rebuilt from the related scenarios by preflopnodes.js.
import { SCENARIOS, sortScenarios, POSITIONS, depthLabel } from './scenarios.js';
import { parseRange, countCombos } from './range.js';
import { CLASS_COMBOS, className, NUM_COMBOS } from './cards.js';
import { spotOf, pickerHtml, KIND_LABEL } from './spotpicker.js';
import { preflopNode, ACTION_COLORS } from './preflopnodes.js';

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

/** Combos of 169 class frequencies. */
function comboCount(cw) {
  let n = 0;
  for (let c = 0; c < 169; c++) n += cw[c] * CLASS_COMBOS[c].length;
  return n;
}

/**
 * 13x13 chart of a preflop decision: each cell is split left to right into its actions,
 * as shares of the hands that reach the decision; the bar is shorter when only part of the
 * class gets there, and dim when none does.
 */
function nodeGridHtml(node) {
  let html = '<div class="grid13 pf-grid">';
  for (let c = 0; c < 169; c++) {
    const name = className(c);
    const r = node.reach ? node.reach[c] : 1;
    if (r < 0.005) {
      html += `<div class="cell dim" title="${esc(`${name}: không tới lượt này`)}"><span class="lbl">${name}</span></div>`;
      continue;
    }
    let segs = '';
    const parts = [];
    for (const a of node.actions) {
      const f = a.cw[c] / r;
      if (f < 0.005) continue;
      segs += `<div style="width:${(f * 100).toFixed(1)}%;background:${ACTION_COLORS[a.key]}"></div>`;
      parts.push(`${a.label} ${Math.round(f * 100)}%`);
    }
    const tip = `${name}${r < 0.995 ? ` (${Math.round(r * 100)}% số combo tới lượt này)` : ''}: ${parts.join(' · ')}`;
    html += `<div class="cell" title="${esc(tip)}"><div class="fill" style="height:${(r * 100).toFixed(1)}%">${segs}</div>`
      + `<span class="lbl">${name}</span></div>`;
  }
  return html + '</div>';
}

function legendHtml(node) {
  const counts = node.actions.map((a) => comboCount(a.cw));
  const total = counts.reduce((x, y) => x + y, 0) || 1;
  return '<div class="pf-legend">' + node.actions.map((a, i) => `<span class="pf-act${a.on ? ' on' : ''}"${a.on ? ' title="Hành động dẫn tới tình huống này"' : ''}>
    <i style="background:${ACTION_COLORS[a.key]}"></i>${esc(a.label)} <b>${((counts[i] / total) * 100).toFixed(1)}%</b>
    <small>${num(counts[i])} combo</small></span>`).join('') + '</div>';
}

/** A label-free 13x13 chart for the overview, in the color of the action that leads to the spot. */
function miniHtml(cw, color) {
  let html = `<div class="pf-mini" style="--c:${color}">`;
  for (let c = 0; c < 169; c++) html += cw[c] > 0 ? `<i style="opacity:${(0.25 + 0.75 * cw[c]).toFixed(2)}"></i>` : '<i class="o"></i>';
  return html + '</div>';
}

/** The seat a scenario side belongs to (labels start with it). */
const seatOf = (side) => side.label.split(' ')[0];
const onColor = (id, side) => {
  const a = preflopNode(id, seatOf(side))?.actions.find((x) => x.on);
  return ACTION_COLORS[a ? a.key : 'call'];
};

function rangeCard(id, side, pos) {
  const { cw, n, pct, b } = rangeStats(side.range);
  const node = preflopNode(id, seatOf(side));
  return `<div class="pf-range">
    <div class="pf-head"><span class="pf-who"><b>${esc(side.label)}</b> <span class="pf-tag">${pos}</span></span>
      <span>vào spot: <b>${pct.toFixed(1)}%</b> tay bài · ${num(n)} combo</span></div>
    ${node ? `<div class="pf-node">${esc(node.title)}</div>${legendHtml(node)}${nodeGridHtml(node)}` : gridHtml(cw)}
    <div class="pf-split">Range vào spot: đôi ${num(b.pair)} · đồng chất ${num(b.suited)} · khác chất ${num(b.offsuit)} combo</div>
    <details class="pf-text"><summary>Dạng chữ</summary><code>${esc(side.range)}</code></details>
  </div>`;
}

export function initPreflop(ctx) {
  const list = sortScenarios(SCENARIOS);
  const byId = new Map(list.map((sc) => [sc.id, sc]));
  const spots = list.map((sc) => spotOf(sc.id)).filter((x) => !x.sz || x.v === 'rk');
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
    main.innerHTML = `<div class="pf-pair">${rangeCard(sc.id, sc.oop, 'OOP')}${rangeCard(sc.id, sc.ip, 'IP')}</div>`;
  }

  function renderAll() {
    const mates = spots.filter((x) => x.g === cur.g && x.depth === cur.depth && x.v === cur.v);
    const rows = [...new Set(mates.map((x) => x.row))];
    const order = (c) => { const i = POSITIONS.indexOf(c); return i < 0 ? POSITIONS.length : i; };
    const cols = [...new Set(mates.map((x) => x.btn))].sort((a, b) => order(a) - order(b));
    let html = `<p class="hint pf-all-hint">${KIND_LABEL[cur.g]} · ${depthLabel(cur.depth)}: mỗi ô là range của người ở hàng (trái) và người ở cột (phải), kèm % tay bài;
      màu là hành động dẫn tới spot (đỏ raise, xanh lá call/check, cam limp), độ đậm là tần suất. Bấm một ô để xem chi tiết.</p><div class="pf-matrix" style="grid-template-columns:auto repeat(${cols.length}, minmax(0, 1fr))">`;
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
          <span class="pf-minis">${miniHtml(a.cw, onColor(sc.id, l))}${miniHtml(b.cw, onColor(sc.id, r2))}</span>
          <span class="pf-pcts">${a.pct.toFixed(1)}% · ${b.pct.toFixed(1)}%</span></button>`;
      }
    }
    main.innerHTML = html + '</div>';
  }

  function render() {
    const sc = byId.get(cur.id);
    const dup = sameRanges(sc).map((x) => depthLabel(x.depth));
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
        không phải kết quả của solver preflop. Riêng phiên bản <b>Range có rake</b> lấy từ lời giải preflop 6 người 100bb, rake 5% (tối đa 3bb). Các mức stack có <b>ante</b>
        cũng lấy từ lời giải preflop (BB trả ante 1bb, không rake, tính theo chip, không ICM); riêng pot SB mở lấy từ ván SB đấu BB.
        Mỗi bảng là cả quyết định preflop của người chơi, ghép từ các tình huống liên quan
        cùng độ sâu stack: <b style="color:${ACTION_COLORS.raise}">đỏ</b> raise / 3-bet / 4-bet,
        <b style="color:${ACTION_COLORS.call}">xanh lá</b> call / check, <b style="color:${ACTION_COLORS.limp}">cam</b> limp,
        <b style="color:${ACTION_COLORS.fold}">xanh dương</b> fold, <b style="color:${ACTION_COLORS.unknown}">xám</b> phần thư viện chưa có dữ liệu
        (ví dụ 4-bet khi chưa có spot 4-bet tương ứng). Hành động có viền sáng trong chú thích là hành động dẫn tới tình huống này.
        Ô thấp hơn là tay chỉ tới lượt một phần, ô mờ là tay không tới lượt. Rê chuột lên ô để xem tần suất.</p></details>`;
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
