// Viewer for the three-handed (multiway) flop library: multiway.html.
import { RANKS, SUITS, COMBO_CARDS, comboToString, classOfCombo, className, CLASS_COMBOS, parseBoard } from './cards.js';
import { actionLabel } from './tree.js';
import { decodeMw, decodeMwNode } from './mwformat.js';
import { inflateRaw } from './storage.js';
import { rangeBreakdown } from './handclass.js';
import { canonicalFlop, flopCode } from './flops.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const pct = (x, d = 1) => (Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '–');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const st = {
  man: null, scIdx: 0, index: null, flops: [], filtered: [], code: null,
  file: null, players: null, nodeCache: new Map(),
  path: [], k: 0, end: null, reach: null,
  view: 'actor', mode: 'strategy', selected: -1, hover: -1,
};

// ---------------------------------------------------------------- helpers
function cardHTML(c, cls = '') {
  const r = RANKS[c >> 2], s = SUITS[c & 3];
  return `<span class="card ${s} ${cls}">${r}${SUIT_SYM[s]}</span>`;
}
const codeCards = (code) => code.match(/../g).map((x) => parseBoard(x)[0]);
const codeHTML = (code) => codeCards(code).map((c) => cardHTML(c, 'mini')).join('');

function comboHTML(idx) {
  const str = comboToString(idx);
  return [0, 2].map((k) => `<span class="suit-${str[k + 1]}">${str[k]}${SUIT_SYM[str[k + 1]]}</span>`).join('');
}

function actionColors(actions) {
  const aggro = actions.map((a, i) => ({ a, i })).filter(({ a }) => a.kind === 'bet' || a.kind === 'raise').sort((x, y) => x.a.to - y.a.to);
  const palette = ['#f2a65a', '#e8793b', '#d9503c', '#bf3a3e', '#a02c40', '#86233f'];
  const colors = actions.map((a) => (a.kind === 'fold' ? '#4a8fd6' : a.kind === 'check' || a.kind === 'call' ? '#3fb68b' : a.kind === 'allin' ? '#6a1b3c' : '#d9503c'));
  aggro.forEach(({ i }, k) => {
    colors[i] = palette[Math.min(palette.length - 1, Math.round((k * (palette.length - 1)) / Math.max(1, aggro.length - 1)))];
  });
  return colors;
}

const heat = (x) => `hsl(${Math.round(Math.max(0, Math.min(1, x)) * 120)}, 55%, 42%)`;
const labels = () => (st.index ? st.index.scenario.players.map((p) => p.label) : ['P1', 'P2', 'P3']);
const pname = (p) => labels()[p];

function miniBar(actions, freq) {
  if (!actions) return '';
  const colors = actionColors(actions);
  return `<div class="mini-bar" title="${actions.map((a, i) => `${actionLabel(a)} ${pct(freq[i])}`).join(' · ')}">`
    + freq.map((f, i) => (f > 0.002 ? `<div style="width:${f * 100}%;background:${colors[i]}"></div>` : '')).join('') + '</div>';
}

function setStatus(msg, isError = false) {
  const el = $('#mwStatus');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

// ---------------------------------------------------------------- loading
async function fetchJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

const scBase = () => {
  const e = st.man.multiway[st.scIdx];
  const url = e.url || `library/${e.path}`;
  return url.replace(/[^/]*$/, '');
};

async function loadScenario(i) {
  st.scIdx = i;
  const e = st.man.multiway[i];
  setStatus('Đang tải danh sách flop…');
  st.index = await fetchJSON(e.url || `library/${e.path}`);
  st.flops = st.index.flops;
  renderInfo();
  renderViewSeg();
  filterFlops();
  const w = st.flops.reduce((s, f) => s + f.weight, 0);
  setStatus(`${st.flops.length} flop đã giải (${(w / 221).toFixed(0)}% số flop thực tế).`);
}

async function openFlop(code, path = []) {
  const f = st.flops.find((x) => x.code === code);
  if (!f) return;
  st.code = code;
  $$('#mwTable tr').forEach((tr) => tr.classList.toggle('cur', tr.dataset.code === code));
  setStatus(`Đang tải ${code}…`);
  const r = await fetch(scBase() + f.file);
  if (!r.ok) { setStatus(`Không tải được ${f.file} (HTTP ${r.status})`, true); return; }
  const bytes = await inflateRaw(new Uint8Array(await r.arrayBuffer()));
  st.file = decodeMw(bytes);
  st.nodeCache = new Map();
  st.players = st.file.players.map((pl) => ({
    ...pl,
    c1: Array.from(pl.combo, (c) => COMBO_CARDS[c * 2]),
    c2: Array.from(pl.combo, (c) => COMBO_CARDS[c * 2 + 1]),
    cls: Array.from(pl.combo, (c) => classOfCombo(c)),
  }));
  st.selected = -1;
  setStatus(`${code}: ${f.iter} vòng · exploitability ${fmt(f.expl, 2)}% pot.`);
  $('#mwPlaceholder').hidden = true;
  $('#mwRes').hidden = false;
  goPath(path);
}

function nodeData(k) {
  if (!st.nodeCache.has(k)) st.nodeCache.set(k, decodeMwNode(st.file, k));
  return st.nodeCache.get(k);
}

/** Walk the actions in `path` from the root: current node (or end), reach of each player. */
function goPath(path) {
  const nodes = st.file.header.nodes;
  const reach = st.players.map((p) => Float64Array.from(p.w));
  let k = 0, end = null;
  const ok = [];
  for (const x of path) {
    const nd = nodes[k];
    if (end || x >= nd.actions.length) break;
    const d = nodeData(k), q = nd.player, n = reach[q].length;
    for (let i = 0; i < n; i++) reach[q][i] *= d.inRange[i] ? d.strategy[x * n + i] : 0;
    ok.push(x);
    const kid = nd.kids[x];
    if (kid.k === 'n') k = kid.i;
    else end = { ...kid, from: k, action: x };
  }
  st.path = ok;
  st.k = k;
  st.end = end;
  st.reach = reach;
  render();
  history.replaceState(null, '', `#${encodeURIComponent(st.man.multiway[st.scIdx].id)}/${st.code}${ok.length ? '/' + ok.join('.') : ''}`);
}

// ---------------------------------------------------------------- picker
function renderInfo() {
  const sc = st.index.scenario;
  const sz = sc.sizes.map((s, i) => `<li>${['Flop', 'Turn', 'River'][i]}: bet ${esc(s.bet)}% pot${s.raise ? `, raise ${esc(s.raise)}% pot` : ''}</li>`).join('');
  $('#mwSummary').textContent = sc.name;
  $('#mwInfo').innerHTML = `<p>${esc(sc.desc)}</p>`
    + sc.players.map((p) => `<p><b>${esc(p.label)}</b>: <span class="hint">${esc(p.range)}</span></p>`).join('')
    + `<p>Size cược (giống nhau cho cả 3 người, tối đa ${sc.maxRaises} raise mỗi street):</p><ul>${sz}</ul>`
    + `<p class="hint">Cách giải: Discounted CFR cho 3 người. Để cây vừa bộ nhớ, turn và river chỉ chia mẫu
      ${sc.sample ? `${sc.sample[0]} lá turn × ${sc.sample[1]} lá river` : ''} trải đều theo hạng và chất (thay vì mọi lá),
      có hệ số bù để trung bình không lệch. Với 3 người không có đảm bảo cân bằng Nash như heads-up; exploitability là
      mức trung bình một người có thể khai thác thêm. Thư viện chỉ lưu chiến lược flop.</p>`;
}

function filterFlops() {
  const q = $('#mwFind').value.trim();
  let list = st.flops;
  if (q) {
    const compact = q.replace(/\s+/g, '');
    if (/^([2-9TJQKA][shdc]){3}$/i.test(compact)) {
      const cards = parseBoard(compact.match(/../g).map((x) => x[0].toUpperCase() + x[1].toLowerCase()).join(' '));
      const code = flopCode(canonicalFlop(cards));
      list = list.filter((f) => f.code === code);
    } else {
      const want = compact.toUpperCase().split('').filter((ch) => RANKS.includes(ch)).sort().join('');
      list = list.filter((f) => {
        const ranks = f.code.match(/../g).map((x) => x[0]);
        const pool = ranks.slice();
        return want.split('').every((ch) => { const j = pool.indexOf(ch); if (j < 0) return false; pool.splice(j, 1); return true; });
      });
    }
  }
  st.filtered = list;
  const L = labels();
  const head = `<thead><tr><th>Flop</th><th title="${L[0]} đi đầu">${L[0]}</th><th title="${L[1]} sau khi ${L[0]} check">${L[1]}</th>`
    + `<th title="${L[2]} sau khi hai người check">${L[2]}</th><th class="num" title="EV đầu flop (bb) của ${L.join(' / ')}">EV</th></tr></thead>`;
  $('#mwTable').innerHTML = head + '<tbody>' + list.map((f) => `<tr data-code="${f.code}"${f.code === st.code ? ' class="cur"' : ''}>`
    + `<td>${codeHTML(f.code)}</td><td>${miniBar(f.root?.actions, f.root?.freq)}</td><td>${miniBar(f.afterCheck?.actions, f.afterCheck?.freq)}</td>`
    + `<td>${miniBar(f.afterCheck2?.actions, f.afterCheck2?.freq)}</td><td class="num" title="Exploitability ${fmt(f.expl, 2)}% pot">${f.ev.map((x) => fmt(x, 1)).join('/')}</td></tr>`).join('') + '</tbody>';
}

function stepFlop(dir) {
  const list = st.filtered.length ? st.filtered : st.flops;
  if (!list.length) return;
  let i = list.findIndex((f) => f.code === st.code);
  i = i < 0 ? 0 : (i + dir + list.length) % list.length;
  openFlop(list[i].code);
  const tr = $(`#mwTable tr[data-code="${list[i].code}"]`);
  if (tr) tr.scrollIntoView({ block: 'nearest' });
}

// ---------------------------------------------------------------- node view
function render() {
  renderCrumbs();
  const nd = st.file.header.nodes[st.k];
  const board = st.file.header.board;
  const potOf = (n) => n.pot;
  if (st.end) {
    const from = st.file.header.nodes[st.end.from];
    const a = from.actions[st.end.action];
    let who;
    if (st.end.k === 'f') who = `${pname(st.end.w)} thắng pot`;
    else if (st.end.k === 'c') who = 'Hết flop – vào turn';
    else who = 'Showdown';
    $('#mwNodeinfo').innerHTML = `<div class="board">${board.map((c) => cardHTML(c)).join('')}</div><span class="who">${who}</span>`
      + `<span class="kv">sau ${pname(from.player)} ${esc(actionLabel(a))}</span>`;
    $('#mwChoices').innerHTML = st.end.k === 'c'
      ? '<span class="hint">Thư viện 3 người chỉ lưu chiến lược flop. Range của cả ba người khi vào turn hiển thị bên dưới.</span>'
      : '<span class="hint">Hết ván. Bấm vào đường đi phía trên để quay lại.</span>';
    $('#mwSum').innerHTML = statsHTML(null);
  } else {
    const stacks = [0, 1, 2].map((p) => (nd.folded[p] ? '–' : fmt(st.index.scenario.stack - nd.inv[p], 1))).join(' / ');
    $('#mwNodeinfo').innerHTML = `<div class="board">${board.map((c) => cardHTML(c)).join('')}</div>`
      + `<span class="who">${pname(nd.player)} hành động</span><span class="kv">Pot <b>${fmt(potOf(nd))}</b></span>`
      + `<span class="kv">Stack ${labels().join('/')} <b>${stacks}</b></span>`;
    const colors = actionColors(nd.actions);
    $('#mwChoices').innerHTML = nd.actions.map((a, i) => `<button type="button" class="act" style="--c:${colors[i]}" data-i="${i}">${esc(actionLabel(a))}<small>${pct(nd.freq[i])}</small></button>`).join('');
    $$('#mwChoices button').forEach((b) => b.addEventListener('click', () => goPath(st.path.concat([+b.dataset.i]))));
    $('#mwSum').innerHTML = '<div class="freqbar">' + nd.freq.map((f, i) => (f > 0.0005
      ? `<div style="width:${f * 100}%;background:${colors[i]}" title="${esc(actionLabel(nd.actions[i]))}: ${pct(f)}">${f > 0.08 ? esc(actionLabel(nd.actions[i])) + ' ' + pct(f, 0) : ''}</div>` : '')).join('') + '</div>'
      + statsHTML(nd);
  }
  renderViewSeg();
  renderGrid();
  renderDetail();
}

function statsHTML(nd) {
  const ref = nd || st.file.header.nodes[st.end.from];
  return '<div class="stats">' + [0, 1, 2].map((p) => {
    const folded = ref.folded[p] || (st.end && ref.player === p && ref.actions[st.end.action].kind === 'fold');
    const combos = st.reach[p].reduce((a, b) => a + b, 0);
    const ev = nd ? ` · EV <b>${fmt(nd.ev[p])}</b>` : '';
    return `<span>${pname(p)}: ${folded ? '<i>đã fold</i>' : `<b>${fmt(combos, 1)}</b> combo${ev}`}</span>`;
  }).join('') + '</div>';
}

function renderCrumbs() {
  const nodes = st.file.header.nodes;
  let html = `<span class="pb-street"><b>Flop</b>${st.file.header.board.map((c) => cardHTML(c, 'mini')).join('')}</span>`;
  let k = 0;
  st.path.forEach((x, i) => {
    const nd = nodes[k];
    html += `<button type="button" class="pb-act" data-i="${i}" title="Quay lại điểm quyết định này"><i>${pname(nd.player)}</i>${esc(actionLabel(nd.actions[x]))}</button>`;
    if (nd.kids[x].k === 'n') k = nd.kids[x].i;
  });
  html += `<span class="pb-cur">${st.end ? (st.end.k === 'c' ? 'Turn' : 'Kết thúc') : `${pname(nodes[st.k].player)} ?`}</span>`;
  $('#mwCrumbs').innerHTML = html;
  $$('#mwCrumbs button').forEach((b) => b.addEventListener('click', () => goPath(st.path.slice(0, +b.dataset.i))));
}

function renderViewSeg() {
  const L = labels();
  const views = [['actor', 'Người hành động'], ...L.map((l, p) => [String(p), l])];
  $('#mwView').innerHTML = views.map(([v, t]) => `<button type="button" data-view="${v}"${String(st.view) === v ? ' class="on"' : ''}>${esc(t)}</button>`).join('');
  $$('#mwView button').forEach((b) => b.addEventListener('click', () => {
    st.view = b.dataset.view === 'actor' ? 'actor' : +b.dataset.view;
    renderViewSeg(); renderGrid(); renderDetail();
  }));
}

/** The player whose range is shown. */
function viewer() {
  if (st.view !== 'actor') return st.view;
  return st.end ? 0 : st.file.header.nodes[st.k].player;
}

/** Acting data for player p at the current node, or null when p does not act here. */
function acting(p) {
  if (st.end) return null;
  const nd = st.file.header.nodes[st.k];
  return nd.player === p ? { nd, d: nodeData(st.k) } : null;
}

function classStats(p, cls, act) {
  const pl = st.players[p], r = st.reach[p], n = r.length;
  const nA = act ? act.nd.actions.length : 0;
  const a = new Array(nA).fill(0);
  let reach = 0, evS = 0, evW = 0;
  const hands = [];
  for (let i = 0; i < n; i++) {
    if (pl.cls[i] !== cls) continue;
    hands.push(i);
    const w = r[i];
    if (!(w > 0)) continue;
    reach += w;
    if (act) {
      for (let x = 0; x < nA; x++) a[x] += w * act.d.strategy[x * n + i];
      const ev = act.d.ev[i];
      if (Number.isFinite(ev)) { evS += w * ev; evW += w; }
    }
  }
  return { reach, hands, act: a.map((x) => (reach > 0 ? x / reach : 0)), ev: evW > 0 ? evS / evW : NaN };
}

function boardFree(cls) {
  const board = st.file.header.board;
  return CLASS_COMBOS[cls].filter((c) => !board.includes(COMBO_CARDS[c * 2]) && !board.includes(COMBO_CARDS[c * 2 + 1])).length;
}

function renderGrid() {
  const p = viewer();
  const act = acting(p);
  const colors = act ? actionColors(act.nd.actions) : [];
  const pot = act ? act.nd.pot : st.index.scenario.pot;
  let html = '';
  for (let cls = 0; cls < 169; cls++) {
    const s = classStats(p, cls, act);
    const free = boardFree(cls);
    const h = free > 0 ? Math.min(1, s.reach / free) : 0;
    let inner = '';
    if (s.reach > 1e-9) {
      let segs;
      if (st.mode === 'strategy' && act) segs = s.act.map((f, k) => (f > 0.001 ? `<div style="width:${f * 100}%;background:${colors[k]}"></div>` : '')).join('');
      else if (st.mode === 'ev' && act) segs = `<div style="width:100%;background:${heat(s.ev / pot)}"></div>`;
      else segs = '<div style="width:100%;background:#4f6b84"></div>';
      inner = `<div class="fill" style="height:${(h * 100).toFixed(1)}%">${segs}</div>`;
    }
    html += `<div class="cell${s.reach > 1e-9 ? '' : ' dim'}${cls === st.selected ? ' sel' : ''}" data-cls="${cls}">${inner}<span class="lbl">${className(cls)}</span></div>`;
  }
  $('#mwGrid').innerHTML = html;
}

function renderDetail() {
  const p = viewer();
  const act = acting(p);
  const cls = st.hover >= 0 ? st.hover : st.selected;
  const el = $('#mwDetail');
  const colors = act ? actionColors(act.nd.actions) : [];
  const head = act ? act.nd.actions.map((a, k) => `<th><span class="sw" style="background:${colors[k]}"></span>${esc(actionLabel(a))}</th>`).join('') : '';
  if (cls >= 0) {
    const s = classStats(p, cls, act);
    const pl = st.players[p], n = st.reach[p].length;
    const rows = s.hands.filter((i) => st.reach[p][i] > 1e-9).map((i) => {
      const cells = act ? act.nd.actions.map((_, x) => `<td>${pct(act.d.strategy[x * n + i], 0)}</td>`).join('') + `<td>${fmt(act.d.ev[i])}</td>` : '';
      return `<tr><td>${comboHTML(pl.combo[i])}</td><td>${fmt(st.reach[p][i], 2)}</td>${cells}</tr>`;
    }).join('');
    el.innerHTML = `<h4>${className(cls)} · ${pname(p)}</h4>`
      + (rows ? `<table><thead><tr><th>Combo</th><th>Trọng số</th>${head}${act ? '<th>EV</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`
        : '<p class="hint">Không còn trong range ở điểm này.</p>');
    return;
  }
  const pl = st.players[p], r = st.reach[p];
  const nA = act ? act.nd.actions.length : 0;
  const bd = rangeBreakdown(pl, r, st.file.header.board, act ? act.d.strategy : null, nA);
  const row = (x) => (x.combos > 0.05
    ? `<tr><td>${esc(x.label)}</td><td>${fmt(x.combos, 1)}</td><td>${pct(x.share, 0)}</td>${x.act.map((f) => `<td>${pct(f, 0)}</td>`).join('')}</tr>` : '');
  el.innerHTML = `<h4>Range ${pname(p)} · ${fmt(bd.total, 1)} combo</h4>`
    + `<table><thead><tr><th>Loại bài</th><th>Combo</th><th>Tỉ lệ</th>${head}</tr></thead><tbody>`
    + bd.made.map(row).join('') + `<tr><td colspan="${3 + nA}" class="hint">Draw (tính chồng lên loại bài)</td></tr>`
    + bd.draws.map(row).join('') + '</tbody></table>'
    + '<p class="hint">Rê chuột hoặc bấm vào một ô để xem từng combo.</p>';
}

// ---------------------------------------------------------------- events
function init() {
  $('#mwFind').addEventListener('input', filterFlops);
  $('#mwRandom').addEventListener('click', () => {
    const list = st.filtered.length ? st.filtered : st.flops;
    if (list.length) openFlop(list[Math.floor(Math.random() * list.length)].code);
  });
  $('#mwPrev').addEventListener('click', () => stepFlop(-1));
  $('#mwNext').addEventListener('click', () => stepFlop(1));
  $('#mwTable').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-code]');
    if (tr) openFlop(tr.dataset.code);
  });
  $$('#mwMode button').forEach((b) => b.addEventListener('click', () => {
    st.mode = b.dataset.mode;
    $$('#mwMode button').forEach((x) => x.classList.toggle('on', x === b));
    renderGrid();
  }));
  const grid = $('#mwGrid');
  grid.addEventListener('mouseover', (e) => {
    const c = e.target.closest('.cell');
    if (c) { st.hover = +c.dataset.cls; renderDetail(); }
  });
  grid.addEventListener('mouseleave', () => { st.hover = -1; renderDetail(); });
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.cell');
    if (!c) return;
    st.selected = st.selected === +c.dataset.cls ? -1 : +c.dataset.cls;
    renderGrid(); renderDetail();
  });
  $('#mwScenario').addEventListener('change', async (e) => { await loadScenario(+e.target.value); if (st.flops.length) openFlop(st.flops[0].code); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea') || !st.file) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); stepFlop(-1); } else if (e.key === 'ArrowDown') { e.preventDefault(); stepFlop(1); } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      if (st.path.length) { e.preventDefault(); goPath(st.path.slice(0, -1)); }
    } else if (/^[1-9]$/.test(e.key) && !st.end) {
      const nd = st.file.header.nodes[st.k];
      const x = +e.key - 1;
      if (x < nd.actions.length) goPath(st.path.concat([x]));
    }
  });
}

async function main() {
  init();
  try {
    st.man = await fetchJSON('library/index.json');
    if (!st.man.multiway || !st.man.multiway.length) { setStatus('Chưa có tình huống 3 người nào trong thư viện.'); return; }
    const sel = $('#mwScenario');
    sel.innerHTML = st.man.multiway.map((s, i) => `<option value="${i}">${esc(s.name)} (${s.count} flop)</option>`).join('');
    sel.closest('label').hidden = st.man.multiway.length < 2;
    const [hid, hcode, hpath] = decodeURIComponent(location.hash.slice(1)).split('/');
    const i = Math.max(0, st.man.multiway.findIndex((s) => s.id === hid));
    sel.value = String(i);
    await loadScenario(i);
    const code = st.flops.some((f) => f.code === hcode) ? hcode : st.flops[0]?.code;
    if (code) await openFlop(code, hpath ? hpath.split('.').map(Number) : []);
  } catch (err) {
    setStatus(`Lỗi: ${err.message}`, true);
  }
}

main();
