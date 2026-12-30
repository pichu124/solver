// UI for the in-browser GTO solver.
import {
  RANKS, SUITS, NUM_COMBOS, COMBO_CARDS, CLASS_COMBOS, className, parseBoard, comboToString, comboIndex,
} from './cards.js';
import { parseRange, formatRange, countCombos, PRESETS } from './range.js';
import { parseSizes, actionLabel, STREET_NAMES } from './tree.js';
import { cfgKeyString, hashString, cfgFromJSON, inflateRaw } from './storage.js';
import * as library from './library.js';
import { texture, canonicalFlop, flopCode } from './flops.js';
import { decodeFlopHeader, decodeFlopNode, flopFromTransport, isPlainFlopFile } from './libformat.js';
import { scenarioUi, sortScenarios } from './scenarios.js';
import { classifyHand, rangeBreakdown, MADE, DRAWS } from './handclass.js';
import { initTrainer } from './trainer.js';
import { initPreflop } from './preflop.js';
import { spotOf, pickerHtml } from './spotpicker.js';
import { libIndexUrl, libBaseUrl, fetchManifest as fetchLibManifest } from './libpath.js';
import { LOOKUP_KINDS, lookupOf, findSpot, suitMaps, mapCard } from './lookup.js';
import { POSITIONS, depthLabel, compareDepths } from './scenarios.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const PLAYER = ['OOP', 'IP'];
const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const pct = (x, d = 1) => (Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '–');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- state
const state = {
  worker: null,
  solving: false,
  hands: null, // [{combo:[], w:[]}, ...]
  handIndex: null, // [Int32Array(1326)] combo -> hand index per player
  cfg: null, // {pot, stack, board}
  path: [],
  crumbs: [],
  node: null,
  queryId: 0,
  view: 'actor',
  mode: 'strategy',
  selected: -1,
  history: [],
  pending: new Map(),
};

// ---------------------------------------------------------------- helpers
// A library flop is stored under one suit naming (As Kh 9d); a board looked up with other
// suits (Ah Kd 9c) is shown in the user's suits. lib.look.toUser maps library -> user suit.
function dispMap() {
  return (state.libFile || state.sub) && lib.look ? lib.look.toUser : null;
}
const showCard = (c) => { const m = dispMap(); return m ? mapCard(c, m) : c; };
function cardText(c) {
  const d = showCard(c);
  return `${RANKS[d >> 2]}${SUIT_SYM[SUITS[d & 3]]}`;
}
function comboText(ci) {
  const a = showCard(COMBO_CARDS[ci * 2]), b = showCard(COMBO_CARDS[ci * 2 + 1]);
  const [x, y] = a > b ? [a, b] : [b, a];
  return RANKS[x >> 2] + SUITS[x & 3] + RANKS[y >> 2] + SUITS[y & 3];
}

function cardHTML(c, cls = '') {
  c = showCard(c);
  const r = RANKS[c >> 2], s = SUITS[c & 3];
  return `<span class="card ${s} ${cls}">${r}${SUIT_SYM[s]}</span>`;
}

function comboHTML(idx) {
  const str = comboText(idx);
  return [0, 2].map((k) => {
    const s = str[k + 1];
    return `<span class="suit-${s}">${str[k]}${SUIT_SYM[s]}</span>`;
  }).join('');
}

function actionColors(actions) {
  const aggro = actions
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.kind === 'bet' || a.kind === 'raise')
    .sort((x, y) => x.a.to - y.a.to);
  const palette = ['#f2a65a', '#e8793b', '#d9503c', '#bf3a3e', '#a02c40', '#86233f'];
  const colors = actions.map((a) => {
    if (a.kind === 'fold') return '#4a8fd6';
    if (a.kind === 'check' || a.kind === 'call') return '#3fb68b';
    if (a.kind === 'allin') return '#6a1b3c';
    return '#d9503c';
  });
  aggro.forEach(({ i }, k) => {
    colors[i] = palette[Math.min(palette.length - 1, Math.round((k * (palette.length - 1)) / Math.max(1, aggro.length - 1)))];
  });
  return colors;
}

function heat(x) {
  // x in [0,1] -> red..yellow..green
  const v = Math.max(0, Math.min(1, x));
  return `hsl(${Math.round(v * 120)}, 55%, 42%)`;
}

// Player names: the scenario's seats (BB, BTN...) when looking at a library spot.
function pname(p) {
  const sc = (state.libFile || state.sub) && lib.index ? lib.index.scenario : null;
  return sc ? (p ? sc.ip.label : sc.oop.label).split(' ')[0] : PLAYER[p];
}

/** True if seat p of the library spot is the seat chosen as "Bạn" in the quick lookup. */
function isHero(p) {
  return !!(lib.look && lib.look.hero && (state.libFile || state.sub) && lib.index && pname(p) === lib.look.hero);
}

function setStatus(msg, isError = false) {
  const el = $('#status');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

// ---------------------------------------------------------------- setup panel
function initRangeBlocks() {
  const defaults = ['BB call vs BTN', 'BTN open (~45%)'];
  $$('.range-block').forEach((block) => {
    const p = +block.dataset.player;
    const sel = $('.preset', block);
    const ta = $('textarea', block);
    sel.innerHTML = '<option value="">— Range mẫu —</option>' +
      Object.keys(PRESETS).map((k) => `<option>${esc(k)}</option>`).join('');
    sel.value = defaults[p];
    ta.value = PRESETS[defaults[p]];
    sel.addEventListener('change', () => {
      if (sel.value) { ta.value = PRESETS[sel.value]; updateComboCount(block); }
    });
    ta.addEventListener('input', () => { sel.value = ''; updateComboCount(block); });
    $('.edit', block).addEventListener('click', () => openEditor(p));
    updateComboCount(block);
  });
}

function updateComboCount(block) {
  const el = $('.combos', block);
  try {
    const n = countCombos(parseRange($('textarea', block).value));
    el.textContent = `${fmt(n, n % 1 ? 1 : 0)} combo (${((n / NUM_COMBOS) * 100).toFixed(1)}%)`;
    el.style.color = '';
  } catch (e) {
    el.textContent = e.message;
    el.style.color = 'var(--danger)';
  }
}

function updateBoardPreview() {
  const el = $('#board-preview');
  try {
    const b = parseBoard($('#board').value);
    el.innerHTML = b.map((c) => cardHTML(c)).join('');
  } catch (e) {
    el.innerHTML = `<span class="hint" style="color:var(--danger)">${esc(e.message)}</span>`;
  }
}

function randomBoard(n) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  $('#board').value = deck.slice(0, n).map((c) => RANKS[c >> 2] + SUITS[c & 3]).join(' ');
  updateBoardPreview();
}

function readConfig() {
  const board = parseBoard($('#board').value);
  if (board.length < 3 || board.length > 5) throw new Error('Board phải có 3, 4 hoặc 5 lá.');
  const ranges = [parseRange($('#range0').value), parseRange($('#range1').value)];
  if (countCombos(ranges[0]) === 0 || countCombos(ranges[1]) === 0) throw new Error('Range không được để trống.');
  const pot = parseFloat($('#pot').value);
  const stack = parseFloat($('#stack').value);
  if (!(pot > 0)) throw new Error('Pot phải > 0.');
  if (!(stack > 0)) throw new Error('Stack phải > 0.');
  const sizes = [[], []];
  $$('table.sizes tbody tr').forEach((tr) => {
    const street = +tr.dataset.street;
    const inputs = $$('input', tr).map((i) => i.value);
    sizes[0][street] = { bet: parseSizes(inputs[0]), raise: parseSizes(inputs[1]) };
    sizes[1][street] = { bet: parseSizes(inputs[2]), raise: parseSizes(inputs[3]) };
  });
  const thr = parseFloat($('#allInThreshold').value);
  const maxRaises = parseInt($('#maxRaises').value, 10);
  return {
    board, ranges, startingPot: pot, effectiveStack: stack, sizes,
    addAllIn: $('#addAllIn').checked,
    allInThreshold: Math.max(0.1, Math.min(1, (Number.isFinite(thr) ? thr : 100) / 100)),
    maxRaises: Number.isFinite(maxRaises) ? Math.max(0, maxRaises) : 2,
  };
}

// ---------------------------------------------------------------- solving
function uiSnapshot() {
  return {
    range0: $('#range0').value,
    range1: $('#range1').value,
    preset0: $('.range-block[data-player="0"] .preset').value,
    preset1: $('.range-block[data-player="1"] .preset').value,
    board: $('#board').value,
    pot: $('#pot').value,
    stack: $('#stack').value,
    sizes: $$('table.sizes input').map((i) => i.value),
    addAllIn: $('#addAllIn').checked,
    allInThreshold: $('#allInThreshold').value,
    maxRaises: $('#maxRaises').value,
    maxIter: $('#maxIter').value,
    target: $('#target').value,
  };
}

function applySnapshot(ui) {
  if (!ui) return;
  const set = (sel, v) => { if (v !== undefined && v !== null) $(sel).value = v; };
  set('#range0', ui.range0); set('#range1', ui.range1);
  set('.range-block[data-player="0"] .preset', ui.preset0 || '');
  set('.range-block[data-player="1"] .preset', ui.preset1 || '');
  set('#board', ui.board); set('#pot', ui.pot); set('#stack', ui.stack);
  if (Array.isArray(ui.sizes)) $$('table.sizes input').forEach((inp, i) => { if (ui.sizes[i] !== undefined) inp.value = ui.sizes[i]; });
  if (ui.addAllIn !== undefined) $('#addAllIn').checked = !!ui.addAllIn;
  set('#allInThreshold', ui.allInThreshold); set('#maxRaises', ui.maxRaises);
  set('#maxIter', ui.maxIter); set('#target', ui.target);
  $$('.range-block').forEach(updateComboCount);
  updateBoardPreview();
}

function setBusy(busy) {
  state.solving = busy;
  $('#solve').disabled = busy;
  $('#stop').disabled = !busy;
  $('#resolve').hidden = true;
}

function spawnWorker() {
  if (state.worker) state.worker.terminate();
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  state.worker = worker;
  state.pending = new Map();
  worker.onmessage = onWorkerMessage;
  worker.onerror = (e) => {
    setBusy(false);
    setStatus('Lỗi worker: ' + (e.message || 'không rõ (có thể do hết bộ nhớ)') +
      '\nLưu ý: cần mở trang qua http(s) (vd. python3 -m http.server), không mở file trực tiếp.', true);
  };
  return worker;
}

function newWorker() {
  state.libFile = null;
  state.sub = null;
  lib.code = null;
  return spawnWorker();
}

function resetResults() {
  $('#progress-bar').style.width = '0';
  $('#chart').hidden = true;
  $('#res').hidden = true;
  $('#placeholder').hidden = false;
  state.history = [];
}

function showResults() {
  state.path = [];
  state.crumbs = [];
  state.selected = -1;
  $('#placeholder').hidden = true;
  $('#res').hidden = false;
  query();
}

async function solve(force = false) {
  let cfg;
  try {
    cfg = readConfig();
  } catch (e) {
    setStatus(e.message, true);
    return;
  }
  const key = hashString(cfgKeyString(cfg));
  if (!force) {
    try {
      const meta = await library.getMeta(key);
      if (meta) {
        await openFromLibrary(key, { cacheHit: true, applyUi: false });
        return;
      }
    } catch { /* library unavailable: just solve */ }
  }
  const worker = newWorker();
  setBusy(true);
  resetResults();
  state.cfg = { pot: cfg.startingPot, stack: cfg.effectiveStack, board: cfg.board };
  state.source = 'solve';
  state.runParams = {
    maxIterations: Math.max(1, parseInt($('#maxIter').value, 10) || 1000),
    targetPct: Math.max(0, parseFloat($('#target').value) || 0),
    checkEvery: 10,
  };
  setStatus('Đang dựng cây game…');
  worker.postMessage({ type: 'build', cfg, meta: { key, ui: uiSnapshot() } });
}

function onBuilt(m) {
  state.hands = m.hands;
  state.handIndex = m.hands.map((h) => {
    const idx = new Int32Array(NUM_COMBOS).fill(-1);
    h.combo.forEach((c, k) => { idx[c] = k; });
    return idx;
  });
  const s = m.stats;
  state.builtInfo = `Cây: ${s.action.toLocaleString()} nút hành động, ${s.chance.toLocaleString()} nút chia bài · ` +
    `${m.hands[0].combo.length} vs ${m.hands[1].combo.length} combo · RAM ≈ ${(m.bytes / (m.loaded ? 2e6 : 1e6)).toFixed(0)} MB`;
}

function resultText(r) {
  const ex = r.exploitability;
  let t = `${r.iteration} vòng`;
  if (Number.isFinite(r.elapsed)) t += ` trong ${(r.elapsed / 1000).toFixed(1)}s`;
  if (ex) t += ` · exploitability ${ex.pct.toFixed(3)}% pot (${ex.chips.toFixed(3)} chip)`;
  if (r.stopped) t += ' · đã dừng giữa chừng';
  if (r.ev) t += `\nEV OOP ${r.ev[0].toFixed(2)} · EV IP ${r.ev[1].toFixed(2)} (pot ${state.cfg.pot})`;
  return t;
}

function onWorkerMessage(e) {
  const m = e.data;
  if (state.source === 'sub' && onSubMessage(m)) return;
  if (m.type === 'built') {
    onBuilt(m);
    if (!m.loaded) {
      setStatus(state.builtInfo + '\nĐang giải…');
      state.worker.postMessage({ type: 'run', ...state.runParams });
    }
  } else if (m.type === 'progress') {
    $('#progress-bar').style.width = `${Math.min(100, (m.iteration / m.maxIterations) * 100)}%`;
    if (m.exploitability) {
      const last = state.history[state.history.length - 1];
      if (!last || last[0] !== m.iteration) state.history.push([m.iteration, m.exploitability.pct]);
      drawChart();
    }
    const ex = m.exploitability ? `exploitability ${m.exploitability.pct.toFixed(3)}% pot` : '';
    setStatus(`${state.builtInfo}\nVòng ${m.iteration} · ${(m.elapsed / 1000).toFixed(1)}s · ${ex}`);
  } else if (m.type === 'done') {
    setBusy(false);
    $('#progress-bar').style.width = '100%';
    setStatus(`${state.builtInfo}\nXong: ${resultText(m)}`);
    showResults();
    if (!m.stopped && $('#autosave').checked) {
      saveCurrentToLibrary(true).catch((err) => setLibStatus(err.message, true));
    }
  } else if (m.type === 'loaded') {
    const h = m.header;
    const cfgJ = h.cfg;
    state.cfg = { pot: cfgJ.startingPot, stack: cfgJ.effectiveStack, board: cfgJ.board };
    setBusy(false);
    $('#progress-bar').style.width = '100%';
    const pend = state.pending.get(m.id);
    if (pend) { state.pending.delete(m.id); pend.resolve(h); }
    const head = state.loadNote || 'Đã mở lời giải';
    setStatus(`${head} (${(m.ms / 1000).toFixed(1)}s)\n${state.builtInfo}\nĐã giải: ${resultText(h)}`);
    $('#resolve').hidden = false;
    showResults();
  } else if (m.type === 'exported') {
    const pend = state.pending.get(m.id);
    if (pend) { state.pending.delete(m.id); pend.resolve({ header: m.header, bytes: m.bytes }); }
  } else if (m.type === 'node') {
    if (m.id !== state.queryId) return;
    $('#res').classList.remove('loading');
    state.node = m.node;
    renderNode();
  } else if (m.type === 'error') {
    const pend = m.id !== undefined && state.pending.get(m.id);
    if (pend && (m.stage === 'export' || m.stage === 'load')) {
      state.pending.delete(m.id);
      pend.reject(new Error(m.message));
      if (m.stage === 'load') { setBusy(false); setStatus(m.message, true); }
      return;
    }
    if (m.stage === 'query') { $('#res').classList.remove('loading'); setStatus(m.message, true); return; }
    setBusy(false);
    setStatus(m.message, true);
  }
}

let requestSeq = 0;
function workerRequest(msg, transfer = []) {
  const id = ++requestSeq;
  return new Promise((resolve, reject) => {
    state.pending.set(id, { resolve, reject });
    state.worker.postMessage({ ...msg, id }, transfer);
  });
}

// ---------------------------------------------------------------- library & files
const downloadsCap = (window.claude && typeof window.claude.use === 'function')
  ? window.claude.use('downloads').catch(() => null)
  : Promise.resolve(null);

function setLibStatus(msg, isError = false) {
  const el = $('#libStatus');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

function boardText(board) {
  return board.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join('');
}

function rangeLabel(ui, p) {
  const preset = ui && ui[`preset${p}`];
  return preset || `Range tuỳ chỉnh`;
}

function metaFromHeader(h, size) {
  const n = (list) => list.reduce((s, x) => s + x[1], 0);
  return {
    id: h.key,
    createdAt: h.createdAt || Date.now(),
    board: h.cfg.board,
    pot: h.cfg.startingPot,
    stack: h.cfg.effectiveStack,
    labels: [rangeLabel(h.ui, 0), rangeLabel(h.ui, 1)],
    combos: [n(h.cfg.ranges[0]), n(h.cfg.ranges[1])],
    iteration: h.iteration,
    explPct: h.exploitability ? h.exploitability.pct : null,
    stopped: !!h.stopped,
    size,
  };
}

async function exportCurrent() {
  if (state.libFile) throw new Error('Đang xem flop từ thư viện giải sẵn, không cần lưu lại.');
  if (!state.worker || !state.hands) throw new Error('Chưa có lời giải. Hãy bấm Giải trước.');
  if (state.solving) throw new Error('Đang giải, hãy đợi xong hoặc bấm Dừng.');
  return workerRequest({ type: 'export' });
}

async function saveCurrentToLibrary(auto = false) {
  setLibStatus(auto ? 'Đang tự lưu vào thư viện…' : 'Đang lưu…');
  const { header, bytes } = await exportCurrent();
  if (!header.key) throw new Error('Không xác định được spot để lưu');
  await library.put(metaFromHeader(header, bytes.length), bytes);
  setLibStatus(`Đã lưu vào thư viện (${(bytes.length / 1e6).toFixed(2)} MB). Lần sau giải đúng spot này sẽ mở ngay.`);
  await refreshLibrary();
}

function fileName(board) {
  const d = new Date();
  const p2 = (x) => String(x).padStart(2, '0');
  return `gto-${boardText(board)}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.zip`;
}

async function saveFile(name, bytes) {
  const dl = await downloadsCap;
  if (dl) {
    try {
      await dl.save({ filename: name, data: new Blob([bytes]) });
      return true;
    } catch (err) {
      if (err && err.code === 'declined') return false;
      throw new Error('Không tải được file ở chế độ xem này' + (err && err.message ? `: ${err.message}` : ''));
    }
  }
  if (window.claude) throw new Error('Chế độ xem này không cho tải file. Hãy dùng thư viện trong trình duyệt.');
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

async function loadBytes(bytes, note) {
  const worker = newWorker();
  setBusy(true);
  $('#stop').disabled = true;
  resetResults();
  state.source = 'load';
  state.loadNote = note;
  setStatus('Đang mở lời giải…');
  const copy = bytes.slice();
  const header = await workerRequest({ type: 'load', bytes: copy.buffer }, [copy.buffer]);
  return { worker, header };
}

async function openFromLibrary(id, { cacheHit = false, applyUi = true } = {}) {
  const bytes = await library.getBytes(id);
  if (!bytes) throw new Error('Không tìm thấy dữ liệu lời giải trong thư viện');
  const note = cacheHit
    ? '⚡ Spot này đã được giải trước, mở lại từ thư viện thay vì giải lại'
    : 'Đã mở lời giải từ thư viện';
  const { header } = await loadBytes(bytes, note);
  if (applyUi) applySnapshot(header.ui);
}

async function openFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { header } = await loadBytes(bytes, `Đã mở file ${file.name}`);
  applySnapshot(header.ui);
  if (header.key) {
    try {
      await library.put(metaFromHeader(header, bytes.length), bytes);
      await refreshLibrary();
    } catch { /* library unavailable */ }
  }
}

async function refreshLibrary() {
  const el = $('#libList');
  let items;
  try {
    items = await library.list();
  } catch (err) {
    el.innerHTML = `<p class="hint">Trình duyệt này không cho lưu dữ liệu (${esc(err.message)}). Vẫn có thể tải/mở file.</p>`;
    return;
  }
  if (!items.length) {
    el.innerHTML = '<p class="hint">Chưa có lời giải nào. Lời giải sẽ được tự lưu vào đây sau khi giải xong.</p>';
    return;
  }
  const total = items.reduce((s, x) => s + (x.size || 0), 0);
  el.innerHTML = items.map((it) => {
    const date = new Date(it.createdAt);
    const when = `${date.toLocaleDateString('vi-VN')} ${date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    const ex = Number.isFinite(it.explPct) ? `${it.explPct.toFixed(2)}%` : '–';
    return `<div class="lib-item" data-id="${esc(it.id)}">
      <div class="lib-main">
        <div class="lib-board">${it.board.map((c) => cardHTML(c, 'mini')).join('')}</div>
        <div class="lib-desc">${esc(it.labels[0])} <small>(${Math.round(it.combos[0])})</small> vs ${esc(it.labels[1])} <small>(${Math.round(it.combos[1])})</small> · pot ${fmt(it.pot, 1)} · stack ${fmt(it.stack, 1)}</div>
        <div class="lib-sub">${it.iteration} vòng · expl ${ex}${it.stopped ? ' · dừng giữa chừng' : ''} · ${(it.size / 1e6).toFixed(2)} MB · ${when}</div>
      </div>
      <div class="lib-btns">
        <button type="button" class="btn small" data-act="open">Mở</button>
        <button type="button" class="btn small" data-act="dl">Tải</button>
        <button type="button" class="btn small" data-act="del">Xoá</button>
      </div>
    </div>`;
  }).join('') + `<p class="hint">${items.length} lời giải · ${(total / 1e6).toFixed(1)} MB trong trình duyệt này</p>`;
}

function initLibrary() {
  try {
    const v = localStorage.getItem('gto-autosave');
    if (v !== null) $('#autosave').checked = v === '1';
  } catch { /* storage unavailable */ }
  $('#autosave').addEventListener('change', () => {
    try { localStorage.setItem('gto-autosave', $('#autosave').checked ? '1' : '0'); } catch { /* ignore */ }
  });
  const guard = (fn) => async (...args) => {
    try { await fn(...args); } catch (err) { setLibStatus(err.message, true); }
  };
  $('#saveLib').addEventListener('click', guard(() => saveCurrentToLibrary(false)));
  $('#downloadCur').addEventListener('click', guard(async () => {
    setLibStatus('Đang đóng gói lời giải…');
    const { header, bytes } = await exportCurrent();
    const ok = await saveFile(fileName(header.cfg.board), bytes);
    setLibStatus(ok ? `Đã tải file (${(bytes.length / 1e6).toFixed(2)} MB).` : 'Đã huỷ tải file.');
  }));
  $('#openFileBtn').addEventListener('click', () => $('#openFile').click());
  $('#openFile').addEventListener('change', guard(async () => {
    const f = $('#openFile').files[0];
    $('#openFile').value = '';
    if (!f) return;
    setLibStatus('');
    try {
      await openFile(f);
    } catch (err) {
      setBusy(false);
      throw err;
    }
  }));
  $('#libList').addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const item = b.closest('.lib-item');
    const id = item.dataset.id;
    if (b.dataset.act === 'open') {
      setLibStatus('');
      await openFromLibrary(id);
    } else if (b.dataset.act === 'dl') {
      const bytes = await library.getBytes(id);
      const meta = await library.getMeta(id);
      if (!bytes) throw new Error('Không tìm thấy dữ liệu');
      const ok = await saveFile(fileName(meta.board), bytes);
      setLibStatus(ok ? 'Đã tải file.' : 'Đã huỷ tải file.');
    } else if (b.dataset.act === 'del') {
      if (!b.classList.contains('confirm')) {
        b.classList.add('confirm');
        b.textContent = 'Chắc chưa?';
        setTimeout(() => { b.classList.remove('confirm'); b.textContent = 'Xoá'; }, 3000);
        return;
      }
      await library.remove(id);
      setLibStatus('Đã xoá.');
      await refreshLibrary();
    }
  }));
  refreshLibrary();
}

function drawChart() {
  const cv = $('#chart');
  const h = state.history;
  if (h.length < 2) return;
  cv.hidden = false;
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
  if (cv.width !== W) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const xs = h.map((p) => p[0]);
  const ys = h.map((p) => Math.log10(Math.max(1e-3, p[1])));
  const xMax = Math.max(...xs), yMin = Math.min(...ys, -1), yMax = Math.max(...ys, 1);
  const pad = 26 * dpr;
  const X = (x) => pad + ((x - xs[0]) / Math.max(1, xMax - xs[0])) * (W - pad - 8 * dpr);
  const Y = (y) => 8 * dpr + (1 - (y - yMin) / Math.max(1e-9, yMax - yMin)) * (H - 22 * dpr);
  ctx.strokeStyle = '#2c3845';
  ctx.fillStyle = '#8b98a5';
  ctx.font = `${10 * dpr}px system-ui`;
  ctx.lineWidth = 1;
  for (let e = Math.ceil(yMin); e <= Math.floor(yMax); e++) {
    ctx.beginPath(); ctx.moveTo(pad, Y(e)); ctx.lineTo(W, Y(e)); ctx.stroke();
    ctx.fillText(`${10 ** e}%`, 2, Y(e) + 3 * dpr);
  }
  ctx.fillText(`vòng ${xMax}`, W - 60 * dpr, H - 4 * dpr);
  ctx.strokeStyle = '#3fb68b';
  ctx.lineWidth = 2 * dpr;
  ctx.beginPath();
  h.forEach((p, i) => { const x = X(p[0]), y = Y(ys[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.stroke();
}

function query() {
  if (state.libFile) {
    state.node = libNode(state.path);
    renderNode();
    return;
  }
  if (!state.worker) return;
  state.queryId++;
  // Block further clicks until the node arrives, so labels always match the path.
  $('#choices').innerHTML = '<span class="hint">Đang tính…</span>';
  $('#res').classList.add('loading');
  state.worker.postMessage({ type: 'query', path: state.path, id: state.queryId });
}

function navigate(step, label) {
  state.catFilter = null;
  state.path = state.path.concat([step]);
  state.crumbs = state.crumbs.concat([label]);
  state.selected = -1;
  query();
}

// ---------------------------------------------------------------- results
function viewer() {
  const n = state.node;
  if (state.view === 'actor') return n.type === 'action' ? n.player : 0;
  return +state.view;
}

function renderNode() {
  const n = state.node;
  renderCrumbs();
  $('.toolbar').hidden = n.type === 'libend' && n.kind !== 'c';
  if (n.type === 'libend') { renderLibEnd(n); updateHash(); return; }
  renderInfo(n);
  renderChoices(n);
  renderSummary(n);
  renderGrid();
  renderDetail();
  updateHash();
}

// Path bar: the decisions taken so far, grouped by street. Clicking a decision goes back
// to the node where it was made; clicking a street card goes back to choose another card.
function renderCrumbs() {
  const el = $('#crumbs');
  const sub = state.sub;
  const rootBoard = sub ? lib.cfg.board : state.cfg.board;
  const entries = [];
  if (sub) {
    sub.libCrumbs.forEach((c, i) => entries.push({ c, go: () => exitSubgame(i) }));
    entries.push({ c: { t: 'c', street: rootBoard.length - 2, c: sub.card }, go: () => exitSubgame(sub.libPath.length) });
  }
  state.crumbs.forEach((c, i) => entries.push({
    c,
    go: () => {
      state.path = state.path.slice(0, i);
      state.crumbs = state.crumbs.slice(0, i);
      state.selected = -1;
      query();
    },
  }));
  let html = `<span class="pb-street"><b>${STREET_NAMES[rootBoard.length - 3]}</b>${rootBoard.map((c) => cardHTML(c, 'mini')).join('')}</span>`;
  entries.forEach((e, k) => {
    if (e.c.t === 'c') {
      html += `<button type="button" class="pb-street" data-k="${k}" title="Chọn lá khác"><b>${STREET_NAMES[e.c.street]}</b>${cardHTML(e.c.c, 'mini')}</button>`;
    } else {
      html += `<button type="button" class="pb-act" data-k="${k}" title="Quay lại điểm quyết định này"><i>${pname(e.c.p)}</i>${esc(e.c.text)}</button>`;
    }
  });
  const n = state.node;
  let cur = '';
  if (n.type === 'action') cur = `${pname(n.player)} ?`;
  else if (n.type === 'chance') cur = `Chọn lá ${STREET_NAMES[n.street].toLowerCase()}`;
  else if (n.type === 'libend') cur = n.kind === 'c' ? 'Chọn lá turn' : 'Hết phần thư viện';
  else cur = 'Kết thúc';
  html += `<span class="pb-cur">${cur}</span>`;
  el.innerHTML = html;
  $$('button', el).forEach((b) => b.addEventListener('click', () => entries[+b.dataset.k].go()));
}

/** Colour and label for one card of a picker, from per-card stats and the colouring mode. */
// Equity/EV colours are relative to the average over all cards (±15% spans the scale),
// so that good and bad cards stand out even when every card is close to the average.
function cardStatStyle(st, mean) {
  if (!st) return { bg: '', txt: '' };
  const rel = (x, m) => heat(0.5 + (x - m) / 0.3);
  const p = viewer();
  const eq = p === 0 ? st.eq : 1 - st.eq;
  const ev = Number.isFinite(st.ev) ? (p === 0 ? st.ev : 1 - st.ev) : NaN;
  if (state.mode === 'strategy' && Number.isFinite(st.agg)) {
    return { bg: `rgba(217, 80, 60, ${(0.12 + 0.88 * st.agg).toFixed(2)})`, txt: pct(st.agg, 0) };
  }
  if (state.mode === 'ev' && Number.isFinite(ev)) return { bg: rel(ev, mean.ev), txt: pct(ev, 0) };
  if (Number.isFinite(eq)) return { bg: rel(eq, mean.eq), txt: pct(eq, 0) };
  return { bg: '', txt: '' };
}

function cardPickerLegend(stats) {
  const p = viewer();
  if (state.mode === 'strategy' && stats.some((x) => Number.isFinite(x.agg))) {
    const actor = stats.find((x) => x.actor >= 0);
    return `Màu đậm = ${actor ? pname(actor.actor) : 'người đi trước'} cược/raise nhiều ở lá đó (số = tần suất cược).`;
  }
  if (state.mode === 'ev' && stats.some((x) => Number.isFinite(x.ev))) {
    return `Số = phần pot ${pname(p)} kỳ vọng thu về nếu lá đó ra (xanh = tốt cho ${pname(p)}).`;
  }
  return `Số = equity của range ${pname(p)} nếu lá đó ra (xanh = tốt cho ${pname(p)}).`;
}

/** 52-card picker; `stats` = [{c, eq, ev?, agg?, actor?}] (optional) colours the cards. */
function cardPickerHTML(valid, stats, want = -1) {
  const map = new Map((stats || []).map((x) => [x.c, x]));
  const p = viewer();
  const avgOf = (f) => {
    const v = (stats || []).map(f).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  };
  const mean = {
    eq: avgOf((x) => (p === 0 ? x.eq : 1 - x.eq)),
    ev: avgOf((x) => (Number.isFinite(x.ev) ? (p === 0 ? x.ev : 1 - x.ev) : NaN)),
  };
  let html = '<div class="pickwrap"><div class="cardpick">';
  const dm = dispMap();
  for (const s of [3, 2, 1, 0]) {
    for (let r = 12; r >= 0; r--) {
      const c = dm ? mapCard(r * 4 + s, lib.look.toLib) : r * 4 + s;
      const sc = SUITS[s];
      const ok = valid.has(c);
      const { bg, txt } = ok ? cardStatStyle(map.get(c), mean) : { bg: '', txt: '' };
      html += `<button type="button" class="card ${sc}${txt ? ' stat' : ''}${c === want ? ' want' : ''}" data-c="${c}" ${ok ? '' : 'disabled'}${bg ? ` style="--bg:${bg}"` : ''}>${RANKS[r]}${SUIT_SYM[sc]}${txt ? `<small>${txt}</small>` : ''}</button>`;
    }
  }
  html += '</div>';
  if (stats && stats.length) {
    html += `<p class="hint">${cardPickerLegend(stats)} Equity trung bình của ${pname(p)}: ${pct(mean.eq)}`
      + `${Number.isFinite(mean.ev) ? ` · EV trung bình ${pct(mean.ev)} pot` : ''}. Màu so với mức trung bình.</p>`;
  }
  return html + '</div>';
}

function renderInfo(n) {
  let who = '';
  if (n.type === 'action') who = `${pname(n.player)}${isHero(n.player) ? ' (bạn)' : ''} hành động`;
  else if (n.type === 'chance') who = `Chia lá ${STREET_NAMES[n.street].toLowerCase()}`;
  else if (n.type === 'fold') who = `${pname(1 - n.winner)} fold – ${pname(n.winner)} thắng pot`;
  else who = 'Showdown';
  const pot = n.pot ?? state.cfg.pot;
  const stacks = n.stacks ? ` · <span class="kv">Stack <b>${fmt(n.stacks[0])}</b> / <b>${fmt(n.stacks[1])}</b></span>` : '';
  $('#nodeinfo').innerHTML = `<div class="board">${n.board.map((c) => cardHTML(c)).join('')}</div>` +
    `<span class="who">${who}</span><span class="kv">Pot <b>${fmt(pot)}</b></span>${stacks}`;
}

function rangeTotals(n, p) {
  const r = n.reach[p];
  let tot = 0;
  for (let i = 0; i < r.length; i++) tot += r[i];
  return tot;
}

function actionFreqs(n) {
  const p = n.player, r = n.reach[p], len = r.length, nA = n.actions.length;
  const f = new Array(nA).fill(0);
  let tot = 0;
  for (let i = 0; i < len; i++) {
    tot += r[i];
    for (let a = 0; a < nA; a++) f[a] += r[i] * n.strategy[a * len + i];
  }
  return f.map((x) => (tot > 0 ? x / tot : 0));
}

function renderChoices(n) {
  const el = $('#choices');
  if (n.type === 'action') {
    const colors = actionColors(n.actions);
    const freqs = actionFreqs(n);
    el.innerHTML = n.actions.map((a, i) =>
      `<button type="button" class="act" style="--c:${colors[i]}" data-i="${i}">${actionLabel(a)}<small>${pct(freqs[i])}</small></button>`,
    ).join('');
    $$('button', el).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      navigate(i, { t: 'a', p: n.player, text: actionLabel(n.actions[i]) });
    }));
  } else if (n.type === 'chance') {
    const w = state.sub && lib.look && lib.look.turn === state.sub.card ? lib.look.river : -1;
    el.innerHTML = cardPickerHTML(new Set(n.cards), n.cardStats, w);
    $$('.cardpick button', el).forEach((b) => b.addEventListener('click', () => {
      navigate(+b.dataset.c, { t: 'c', street: n.street, c: +b.dataset.c });
    }));
    // The river of a looked-up board is dealt once per line by itself.
    const key = state.sub && `${state.sub.key}|${state.path.join(',')}`;
    if (w >= 0 && n.cards.includes(w) && !lib.look.dealt.has(key)) {
      lib.look.dealt.add(key);
      navigate(w, { t: 'c', street: n.street, c: w });
    }
  } else {
    el.innerHTML = '<span class="hint">Nút kết thúc. Bấm vào đường đi phía trên để quay lại.</span>';
  }
}

function renderSummary(n) {
  let html = '';
  if (n.type === 'action') {
    const colors = actionColors(n.actions);
    const freqs = actionFreqs(n);
    html += '<div class="freqbar">' + freqs.map((f, i) =>
      f > 0.0005 ? `<div style="width:${f * 100}%;background:${colors[i]}" title="${actionLabel(n.actions[i])}: ${pct(f)}">${f > 0.08 ? actionLabel(n.actions[i]) + ' ' + pct(f, 0) : ''}</div>` : '',
    ).join('') + '</div>';
  }
  html += '<div class="stats">' + [0, 1].map((p) => {
    const s = n.summary[p];
    return `<span>${pname(p)}: <b>${fmt(s.combos, 1)}</b> combo · Equity <b>${pct(s.eq)}</b> · EV <b>${fmt(s.ev)}</b></span>`;
  }).join('') + '</div>';
  $('#summary').innerHTML = html;
}

function classStats(n, p, cls) {
  const combos = CLASS_COMBOS[cls];
  const idx = state.handIndex[p];
  const board = n.board;
  const isAction = n.type === 'action' && n.player === p;
  const len = n.reach[p].length;
  const nA = isAction ? n.actions.length : 0;
  let maxW = 0, reach = 0, eqS = 0, eqW = 0, evS = 0, evW = 0;
  const act = new Array(nA).fill(0);
  const rows = [];
  for (const ci of combos) {
    const a = COMBO_CARDS[ci * 2], b = COMBO_CARDS[ci * 2 + 1];
    if (board.includes(a) || board.includes(b)) continue;
    maxW++;
    if (state.catFilter && !catMatch(a, b, board)) continue;
    const h = idx[ci];
    if (h < 0) continue;
    const r = n.reach[p][h];
    if (!(r > 0)) continue;
    reach += r;
    const eq = n.eq[p][h], ev = n.ev[p][h];
    if (Number.isFinite(eq)) { eqS += r * eq; eqW += r; }
    if (Number.isFinite(ev)) { evS += r * ev; evW += r; }
    const strat = [];
    const aev = [];
    for (let k = 0; k < nA; k++) {
      const f = n.strategy[k * len + h];
      act[k] += r * f;
      strat.push(f);
      aev.push(n.actionEv[k * len + h]);
    }
    rows.push({ ci, r, eq, ev, strat, aev });
  }
  return {
    maxW, reach, rows,
    eq: eqW > 0 ? eqS / eqW : NaN,
    ev: evW > 0 ? evS / evW : NaN,
    act: act.map((x) => (reach > 0 ? x / reach : 0)),
  };
}

// ---------------------------------------------------------------- hand categories
const catCache = { board: '', map: new Map() };
function catOf(a, b, board) {
  const key = board.join(',');
  if (catCache.board !== key) { catCache.board = key; catCache.map = new Map(); }
  const k = a * 64 + b;
  let v = catCache.map.get(k);
  if (!v) { v = classifyHand(a, b, board); catCache.map.set(k, v); }
  return v;
}
function catMatch(a, b, board) {
  const f = state.catFilter;
  const c = catOf(a, b, board);
  return f.type === 'm' ? c.made === f.idx : c.draws.includes(f.idx);
}

function handCards(p) {
  const h = state.hands[p];
  if (!h.c1) {
    h.c1 = Array.from(h.combo, (ci) => COMBO_CARDS[ci * 2]);
    h.c2 = Array.from(h.combo, (ci) => COMBO_CARDS[ci * 2 + 1]);
  }
  return h;
}

/** Range by hand category (set, top pair, draws…), with the actor's action mix per row. */
function breakdownHTML(n, p, isAction, colors) {
  const h = handCards(p);
  const bd = rangeBreakdown(h, n.reach[p], n.board, isAction ? n.strategy : null, isAction ? n.actions.length : 0);
  if (!(bd.total > 0)) return '';
  const f = state.catFilter;
  const row = (r, type, i) => {
    if (r.combos < 0.05) return '';
    const on = f && f.type === type && f.idx === i;
    const bar = isAction
      ? r.act.map((x, k) => (x > 0.004 ? `<span style="width:${(x * 100).toFixed(1)}%;background:${colors[k]}" title="${actionLabel(n.actions[k])} ${pct(x)}"></span>` : '')).join('')
      : `<span style="width:100%;background:#4f6b84"></span>`;
    return `<tr data-cat="${type}:${i}" class="${on ? 'on' : ''}"><td>${r.label}</td><td class="num">${pct(r.share, 0)}</td>`
      + `<td class="num">${fmt(r.combos, 1)}</td><td class="catbar"><div>${bar}</div></td></tr>`;
  };
  let html = '<h4 class="cat-h">Theo nhóm tay bài <small>(bấm một dòng để lọc lưới)</small></h4><table class="cats">';
  html += '<tr><th>Tay đã thành</th><th class="num">% range</th><th class="num">combo</th><th></th></tr>';
  html += bd.made.map((r, i) => row(r, 'm', i)).join('');
  const dr = bd.draws.map((r, i) => row(r, 'd', i)).join('');
  if (dr) html += `<tr><th>Draw</th><th></th><th></th><th></th></tr>${dr}`;
  html += '</table>';
  if (f) html += `<p class="hint">Đang lọc: <b>${(f.type === 'm' ? MADE : DRAWS)[f.idx].label}</b> · bấm lại dòng đó để bỏ lọc.</p>`;
  return html;
}

/** 4x4 suit matrix for one hand class: one small bar per combo. */
function suitMatrixHTML(n, p, cls, st, isAction, colors) {
  const row = Math.floor(cls / 13), col = cls % 13;
  const pair = row === col, suited = row < col;
  const hi = 12 - Math.min(row, col), lo = 12 - Math.max(row, col);
  const byCi = new Map(st.rows.map((r) => [r.ci, r]));
  const suitsOrder = [3, 2, 1, 0];
  const lu = dispMap() ? lib.look.toLib : [0, 1, 2, 3]; // shown suit -> library suit
  const pot = n.pot ?? state.cfg.pot;
  let html = `<div class="suitmx"><span></span>${suitsOrder.map((s) => `<b class="suit-${SUITS[s]}">${RANKS[pair ? hi : lo]}${SUIT_SYM[SUITS[s]]}</b>`).join('')}`;
  for (const s1 of suitsOrder) {
    html += `<b class="suit-${SUITS[s1]}">${RANKS[hi]}${SUIT_SYM[SUITS[s1]]}</b>`;
    for (const s2 of suitsOrder) {
      let ci = -1;
      const u1 = lu[s1], u2 = lu[s2];
      if (pair) { if (s1 > s2) ci = comboIndex(hi * 4 + u1, hi * 4 + u2); }
      else if (suited) { if (s1 === s2) ci = comboIndex(hi * 4 + u1, lo * 4 + u2); }
      else if (s1 !== s2) ci = comboIndex(hi * 4 + u1, lo * 4 + u2);
      if (ci < 0) { html += '<i class="na"></i>'; continue; }
      const r = byCi.get(ci);
      if (!r) { html += '<i class="dead"></i>'; continue; }
      let segs;
      if (state.mode === 'strategy' && isAction) segs = r.strat.map((x, k) => (x > 0.004 ? `<span style="width:${x * 100}%;background:${colors[k]}"></span>` : '')).join('');
      else if (state.mode === 'ev') segs = `<span style="width:100%;background:${heat(r.ev / pot)}"></span>`;
      else segs = `<span style="width:100%;background:${heat(r.eq)}"></span>`;
      const tip = `${comboText(ci)}: ${isAction ? r.strat.map((x, k) => `${actionLabel(n.actions[k])} ${pct(x, 0)}`).join(', ') + ' · ' : ''}equity ${pct(r.eq)}`;
      html += `<i title="${tip}"><span class="fill" style="height:${Math.min(100, r.r * 100).toFixed(0)}%">${segs}</span></i>`;
    }
  }
  return html + '</div>';
}

function renderGrid() {
  const n = state.node;
  const p = viewer();
  const el = $('#grid');
  const isAction = n.type === 'action' && n.player === p;
  const colors = isAction ? actionColors(n.actions) : [];
  const pot = n.pot ?? state.cfg.pot;
  let html = '';
  for (let cls = 0; cls < 169; cls++) {
    const st = classStats(n, p, cls);
    const h = st.maxW > 0 ? Math.min(1, st.reach / st.maxW) : 0;
    let inner = '';
    if (st.reach > 0) {
      let segs;
      if (state.mode === 'strategy' && isAction) {
        segs = st.act.map((f, k) => (f > 0.001 ? `<div style="width:${f * 100}%;background:${colors[k]}"></div>` : '')).join('');
      } else if (state.mode === 'equity') {
        segs = `<div style="width:100%;background:${heat(st.eq)}"></div>`;
      } else if (state.mode === 'ev') {
        segs = `<div style="width:100%;background:${heat(st.ev / pot)}"></div>`;
      } else {
        segs = '<div style="width:100%;background:#4f6b84"></div>';
      }
      inner = `<div class="fill" style="height:${(h * 100).toFixed(1)}%">${segs}</div>`;
    }
    html += `<div class="cell${st.reach > 0 ? '' : ' dim'}${cls === state.selected ? ' sel' : ''}" data-cls="${cls}">${inner}<span class="lbl">${className(cls)}</span></div>`;
  }
  el.innerHTML = html;
}

function renderDetail(hoverCls = -1) {
  const n = state.node;
  const p = viewer();
  const el = $('#detail');
  const cls = hoverCls >= 0 ? hoverCls : state.selected;
  const isAction = n.type === 'action' && n.player === p;
  const colors = isAction ? actionColors(n.actions) : [];
  if (cls < 0) {
    let html = `<h4>Range ${pname(p)}</h4>`;
    if (isAction) {
      const len = n.reach[p].length;
      html += '<table><tr><th>Hành động</th><th>Tần suất</th><th>EV TB</th></tr>';
      const freqs = actionFreqs(n);
      n.actions.forEach((a, k) => {
        let s = 0, w = 0;
        for (let i = 0; i < len; i++) {
          const x = n.reach[p][i] * n.strategy[k * len + i];
          const v = n.actionEv[k * len + i];
          if (x > 0 && Number.isFinite(v)) { s += x * v; w += x; }
        }
        html += `<tr><td><span class="sw" style="background:${colors[k]}"></span>${actionLabel(a)}</td><td>${pct(freqs[k])}</td><td>${fmt(w > 0 ? s / w : NaN)}</td></tr>`;
      });
      html += '</table>';
    }
    html += breakdownHTML(n, p, isAction, colors);
    html += '<p class="hint">Di chuột vào một ô để xem chi tiết từng combo; bấm để ghim. ' +
      'Chiều cao phần tô = tỷ lệ combo còn trong range. EV = phần pot hiện tại kỳ vọng thu về.</p>';
    el.innerHTML = html;
    return;
  }
  const st = classStats(n, p, cls);
  let html = `<h4>${className(cls)} · ${pname(p)} · ${fmt(st.reach, 2)}/${st.maxW} combo</h4>`;
  if (!st.rows.length) {
    el.innerHTML = html + '<p class="hint">Không có combo nào của nhóm này trong range ở nút này.</p>';
    return;
  }
  html += suitMatrixHTML(n, p, cls, st, isAction, colors);
  html += '<table><tr><th>Combo</th><th>Trọng số</th>';
  if (isAction) html += n.actions.map((a, k) => `<th><span class="sw" style="background:${colors[k]}"></span>${actionLabel(a)}</th>`).join('');
  html += '<th>Equity</th><th>EV</th></tr>';
  const row = (label, r, strat, aev, eq, ev) => {
    let t = `<tr><td>${label}</td><td>${pct(r, 0)}</td>`;
    if (isAction) t += strat.map((f, k) => `<td title="EV ${fmt(aev ? aev[k] : NaN)}">${pct(f, 0)}${aev ? `<br><small class="hint">${fmt(aev[k])}</small>` : ''}</td>`).join('');
    return t + `<td>${pct(eq)}</td><td>${fmt(ev)}</td></tr>`;
  };
  html += row('<b>Tổng</b>', st.reach / Math.max(1, st.rows.length), st.act, null, st.eq, st.ev);
  for (const r of st.rows) html += row(comboHTML(r.ci), r.r, r.strat, r.aev, r.eq, r.ev);
  html += '</table>';
  if (isAction) html += '<p class="hint">Số nhỏ dưới mỗi tần suất là EV của hành động đó.</p>';
  el.innerHTML = html;
}

function initResults() {
  const grid = $('#grid');
  grid.addEventListener('mouseover', (e) => {
    const cell = e.target.closest('.cell');
    if (cell && state.node) renderDetail(+cell.dataset.cls);
  });
  grid.addEventListener('mouseleave', () => { if (state.node) renderDetail(); });
  $('#detail').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-cat]');
    if (!tr || !state.node) return;
    const [type, idx] = tr.dataset.cat.split(':');
    const same = state.catFilter && state.catFilter.type === type && state.catFilter.idx === +idx;
    state.catFilter = same ? null : { type, idx: +idx };
    renderGrid();
    renderDetail();
  });
  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    const cls = +cell.dataset.cls;
    state.selected = state.selected === cls ? -1 : cls;
    renderGrid();
    renderDetail();
  });
  for (const [segId, key] of [['#viewSeg', 'view'], ['#modeSeg', 'mode']]) {
    $$(`${segId} button`).forEach((b) => b.addEventListener('click', () => {
      $$(`${segId} button`).forEach((x) => x.classList.toggle('on', x === b));
      state[key] = b.dataset[key];
      if (state.node) renderNode();
    }));
  }
}

// ---------------------------------------------------------------- range editor
const editor = { player: 0, weights: null, painting: false, paintW: 1 };

function openEditor(p) {
  editor.player = p;
  try {
    editor.weights = parseRange($(`#range${p}`).value);
  } catch {
    editor.weights = new Float32Array(NUM_COMBOS);
  }
  $('#modal-title').textContent = `Sửa range ${PLAYER[p]}`;
  $('#modal').hidden = false;
  renderEditor(true);
}

function classWeight(cls) {
  const combos = CLASS_COMBOS[cls];
  let s = 0;
  for (const i of combos) s += editor.weights[i];
  return s / combos.length;
}

function renderEditor(updateText) {
  const el = $('#editGrid');
  if (!el.children.length) {
    el.innerHTML = Array.from({ length: 169 }, (_, cls) =>
      `<div class="cell" data-cls="${cls}"><div class="fill"></div><span class="lbl">${className(cls)}</span></div>`,
    ).join('');
  }
  $$('.cell', el).forEach((cell) => {
    const w = classWeight(+cell.dataset.cls);
    cell.firstChild.style.height = `${w * 100}%`;
    cell.classList.toggle('dim', w === 0);
  });
  const n = countCombos(editor.weights);
  $('#editCombos').textContent = `${fmt(n, n % 1 ? 1 : 0)} combo (${((n / NUM_COMBOS) * 100).toFixed(1)}%)`;
  if (updateText) $('#editText').value = formatRange(editor.weights);
}

function paintCell(cls) {
  for (const i of CLASS_COMBOS[cls]) editor.weights[i] = editor.paintW;
  renderEditor(true);
}

function initEditor() {
  const grid = $('#editGrid');
  const slider = $('#weight');
  slider.addEventListener('input', () => { $('#wval').textContent = `${slider.value}%`; });
  grid.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    e.preventDefault();
    const cls = +cell.dataset.cls;
    const w = slider.value / 100;
    editor.paintW = Math.abs(classWeight(cls) - w) < 1e-6 ? 0 : w;
    editor.painting = true;
    editor.last = cls;
    paintCell(cls);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!editor.painting) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('#editGrid .cell');
    if (!cell) return;
    const cls = +cell.dataset.cls;
    if (cls !== editor.last) { editor.last = cls; paintCell(cls); }
  });
  window.addEventListener('pointerup', () => { editor.painting = false; });
  $('#editText').addEventListener('input', () => {
    try {
      editor.weights = parseRange($('#editText').value);
      renderEditor(false);
      $('#editText').style.borderColor = '';
    } catch {
      $('#editText').style.borderColor = 'var(--danger)';
    }
  });
  $('#editAll').addEventListener('click', () => { editor.weights.fill(1); renderEditor(true); });
  $('#editClear').addEventListener('click', () => { editor.weights.fill(0); renderEditor(true); });
  $('#editCancel').addEventListener('click', () => { $('#modal').hidden = true; });
  $('#editOk').addEventListener('click', () => {
    const block = $(`.range-block[data-player="${editor.player}"]`);
    $('textarea', block).value = formatRange(editor.weights);
    $('.preset', block).value = '';
    updateComboCount(block);
    $('#modal').hidden = true;
  });
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#modal').hidden = true; });
}

// ---------------------------------------------------------------- pre-solved flop library
const lib = { manifest: null, entry: null, index: null, base: '', weights: null, file: null, code: null, sort: { key: 'rank', dir: 1 } };

function setPsStatus(msg, isError = false) {
  const el = $('#psStatus');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

let trainer = null;
function switchTab(tab, prefId = null, openFirst = true) {
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#setup').hidden = tab !== 'setup';
  $('#presolved').hidden = tab !== 'presolved';
  $('#trainer').hidden = tab !== 'trainer';
  $('#preflop').hidden = tab !== 'preflop';
  const solo = tab === 'trainer' || tab === 'preflop';
  $('#results').hidden = solo;
  $('main').classList.toggle('solo', solo);
  $('main').classList.toggle('wide', tab === 'preflop');
  $('main').classList.toggle('lib', tab === 'presolved');
  $('#resTabs').hidden = tab !== 'presolved';
  $('#resTitle').hidden = tab === 'presolved';
  if (tab !== 'presolved') setResPane('strategy');
  $('#placeholder').innerHTML = tab === 'presolved'
    ? 'Chọn một flop ở cột bên trái.'
    : 'Nhập range, board và size cược rồi bấm <b>Giải</b>.<br>Mẹo: spot river giải trong vài giây; turn mất từ vài chục giây; flop chỉ nên giải với cây cược rất đơn giản.';
  updateHash();
  if (tab === 'presolved' && !lib.manifest) return loadManifest(prefId, openFirst);
  if (tab === 'trainer') trainer.show();
  return Promise.resolve();
}

/** From the trainer: open a library flop at the given line (scenario index, flop code, path). */
async function openInLibrary(scIdx, code, path, look = null) {
  await switchTab('presolved');
  if (!lib.manifest) return;
  if (lib.manifest.scenarios[scIdx] !== lib.entry) {
    await loadScenario(scIdx, { open: false });
  }
  await openLibFlop(code, { look });
  const H = state.libFile.header;
  const crumbs = [];
  let k = 0;
  for (const a of path) {
    const nd = H.nodes[k];
    if (!(a < nd.actions.length)) break;
    crumbs.push({ t: 'a', p: nd.player, text: actionLabel(nd.actions[a]) });
    const kid = nd.kids[a];
    if (kid.k !== 'n') break;
    k = kid.i;
  }
  state.path = path.slice(0, crumbs.length);
  state.crumbs = crumbs;
  state.selected = -1;
  state.catFilter = null;
  query();
  if (!$('main').classList.contains('lib') || window.innerWidth < 1100) {
    $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Không tải được ${url} (${r.status})`);
  return r.json();
}

/** The library manifest, its scenarios in display order (by opener position). */
async function fetchManifest() {
  const m = await fetchLibManifest(fetchJSON);
  m.scenarios = sortScenarios(m.scenarios);
  return m;
}

async function loadManifest(prefId = null, openFirst = true) {
  setPsStatus('Đang tải danh sách thư viện…');
  try {
    lib.manifest = await fetchManifest();
  } catch (err) {
    setPsStatus('Chưa có thư viện giải sẵn. Tạo bằng: node scripts/build-library.mjs', true);
    return;
  }
  const sel = $('#psScenario');
  sel.innerHTML = lib.manifest.scenarios.map((s, i) => `<option value="${i}">${esc(s.name)} · ${s.count} flop</option>`).join('');
  lib.spots = lib.manifest.scenarios.map((e) => spotOf(e.id));
  renderLookupForm();
  let want = prefId;
  try { want = want || localStorage.getItem('gto.libScenario'); } catch (e) { /* storage off */ }
  const i = Math.max(0, lib.manifest.scenarios.findIndex((e) => e.id === want));
  await loadScenario(i, { open: openFirst });
}

async function loadScenario(i, { open = true } = {}) {
  const entry = lib.manifest.scenarios[i];
  lib.entry = entry;
  $('#psScenario').value = String(i);
  try { localStorage.setItem('gto.libScenario', entry.id); } catch (e) { /* storage off */ }
  renderPicker();
  lib.base = libBaseUrl(entry);
  setPsStatus('Đang tải chỉ mục…');
  lib.index = await fetchJSON(libIndexUrl(entry));
  // Each solved flop stands for its texture group's share of all 22,100 flops.
  const perGroup = {};
  for (const f of lib.index.flops) perGroup[f.group] = (perGroup[f.group] || 0) + 1;
  lib.weights = new Map(lib.index.flops.map((f) => [f.code, lib.index.groups[f.group] / perGroup[f.group]]));
  const coveredRaw = Object.keys(perGroup).reduce((s, g) => s + lib.index.groups[g], 0);
  const sc = lib.index.scenario;
  const sizes = sc.sizes.map((s, k) => `${STREET_NAMES[k]}: bet ${esc(s.bet)} / raise ${esc(s.raise)}`).join(' · ');
  $('#psSummary').innerHTML = `Pot <b>${fmt(sc.pot, 1)}</b>bb · stack <b>${fmt(sc.stack, 1)}</b>bb · flop bet ${esc(sc.sizes[0].bet)}% <small>· xem range &amp; size</small>`;
  $('#psInfo').innerHTML = `${esc(sc.desc)}<br>` +
    `<b>OOP</b> ${esc(sc.oop.label)}: <code>${esc(sc.oop.range)}</code><br>` +
    `<b>IP</b> ${esc(sc.ip.label)}: <code>${esc(sc.ip.range)}</code><br>` +
    `Size: ${sizes}${sc.addAllIn ? ' · luôn có all-in' : ''} · tối đa ${sc.maxRaises} raise/đường<br>` +
    `<b>${lib.index.flops.length}</b>/${lib.index.totalFlops} flop đã giải (nhóm kết cấu phủ ${((coveredRaw / lib.index.totalWeight) * 100).toFixed(0)}% số flop) · ` +
    `exploitability ${lib.index.settings ? '≤ ' + lib.index.settings.target : '?'}% pot` +
    (lib.index.settings && lib.index.settings.solver === 'texassolver' ? ' · giải bằng TexasSolver' : '');
  setPsStatus('');
  renderPsTable();
  updateHash();
  if (open) {
    // Keep the same flop when switching spots, so two spots can be compared quickly.
    const code = lib.code && lib.index.flops.some((f) => f.code === lib.code) ? lib.code : lib.list[0];
    if (code) await openLibFlop(code, { look: lib.look, keep: true });
  }
}

/** Ranks typed in the flop finder ("AK9", "t98", "Ah Kd 9c"), as a count per rank. */
function findRanks() {
  const q = $('#psFind').value.toUpperCase().replace(/10/g, 'T').replace(/[SHDC]/g, '');
  const need = new Map();
  for (const ch of q) if (RANKS.includes(ch)) need.set(ch, (need.get(ch) || 0) + 1);
  return need;
}

function psFiltered() {
  const fs = $('#psSuit').value, fp = $('#psPair').value, fh = $('#psHigh').value;
  const need = findRanks();
  return lib.index.flops.filter((f) => {
    if (need.size) {
      const have = new Map();
      for (const c of f.cards) { const r = RANKS[c >> 2]; have.set(r, (have.get(r) || 0) + 1); }
      for (const [r, n] of need) if ((have.get(r) || 0) < n) return false;
    }
    const t = texture(f.cards);
    if (fs !== 'all' && t.suit !== fs) return false;
    if (fp === 'unpaired' && t.pair !== 'unpaired') return false;
    if (fp === 'paired' && t.pair === 'unpaired') return false;
    if (fh !== 'all' && t.high !== fh) return false;
    return true;
  });
}

function miniBar(actions, freq) {
  const colors = actionColors(actions);
  return `<div class="mini-bar" title="${actions.map((a, i) => `${actionLabel(a)} ${pct(freq[i])}`).join(' · ')}">` +
    freq.map((f, i) => (f > 0.002 ? `<div style="width:${f * 100}%;background:${colors[i]}"></div>` : '')).join('') + '</div>';
}

function aggBar(title, actions, freq) {
  const colors = actionColors(actions);
  return `<div><span class="lbl">${title}</span><div class="freqbar">` + freq.map((f, i) =>
    f > 0.002 ? `<div style="width:${f * 100}%;background:${colors[i]}" title="${actionLabel(actions[i])}: ${pct(f)}">${f > 0.1 ? actionLabel(actions[i]) + ' ' + pct(f, 0) : ''}</div>` : '',
  ).join('') + '</div></div>';
}

// ---------------------------------------------------------------- texture report
const chart = { group: 'high', metric: 'oop' };
const CH_GROUPS = {
  high: { label: 'Lá cao nhất', key: (t, f) => RANKS[Math.max(...f.cards.map((c) => c >> 2))], order: 'AKQJT98765432'.split('') },
  suit: { label: 'Chất', key: (t) => t.suit, order: ['rainbow', 'twotone', 'monotone'], names: { rainbow: '3 chất', twotone: '2 chất', monotone: '1 chất' } },
  pair: { label: 'Đôi', key: (t) => t.pair, order: ['unpaired', 'paired', 'trips'], names: { unpaired: 'Không đôi', paired: 'Có đôi', trips: 'Sám' } },
  conn: {
    label: 'Liên kết',
    key: (t) => (t.pair !== 'unpaired' ? 'paired' : t.connected ? 'conn' : 'disc'),
    order: ['conn', 'disc', 'paired'],
    names: { conn: 'Liên kết', disc: 'Rời rạc', paired: 'Có đôi' },
  },
};
const CH_METRICS = {
  oop: 'OOP đi đầu',
  ip: 'IP sau check',
  eq: 'Equity OOP',
  ev: 'EV OOP',
};

function renderPsChart() {
  const el = $('#psChart');
  if (!el || !lib.index) return;
  const rows = psFiltered();
  const W = lib.weights;
  const G = CH_GROUPS[chart.group];
  const groups = new Map();
  for (const f of rows) {
    const k = G.key(texture(f.cards), f);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  const keys = G.order.filter((k) => groups.has(k));
  if (!keys.length) { el.innerHTML = '<p class="hint">Không có flop nào khớp bộ lọc.</p>'; return; }
  const wavg = (list, get) => {
    let s = 0, w = 0;
    for (const f of list) { const v = get(f); if (Number.isFinite(v)) { s += W.get(f.code) * v; w += W.get(f.code); } }
    return w > 0 ? s / w : NaN;
  };
  const name = (k) => (G.names ? G.names[k] : k);
  let html = '';
  if (chart.metric === 'oop' || chart.metric === 'ip') {
    const pick = (f) => (chart.metric === 'oop' ? f.root : f.ipCheck);
    const first = rows.find((f) => pick(f));
    if (!first) { el.innerHTML = '<p class="hint">Không có dữ liệu.</p>'; return; }
    const acts = pick(first).actions, colors = actionColors(acts);
    html += '<div class="chlegend">' + acts.map((a, i) => `<span><i style="background:${colors[i]}"></i>${actionLabel(a)}</span>`).join('') + '</div>';
    for (const k of keys) {
      const list = groups.get(k).filter((f) => pick(f));
      const fr = acts.map((_, i) => wavg(list, (f) => pick(f).freq[i]));
      html += `<div class="chrow"><span class="chlbl">${name(k)}</span><div class="chbar">`
        + fr.map((x, i) => (x > 0.003 ? `<span style="width:${(x * 100).toFixed(2)}%;background:${colors[i]}" title="${name(k)} · ${actionLabel(acts[i])}: ${pct(x)} (${list.length} flop)">${x > 0.12 ? pct(x, 0) : ''}</span>` : '')).join('')
        + `</div><span class="chn">${list.length}</span></div>`;
    }
  } else {
    const pot = lib.index.scenario.pot;
    const get = chart.metric === 'eq' ? (f) => f.eq[0] : (f) => f.ev[0] / pot;
    const mean = wavg(rows, get);
    const vals = keys.map((k) => wavg(groups.get(k), get));
    const maxDev = Math.max(0.01, ...vals.map((v) => Math.abs(v - mean)));
    html += `<div class="chlegend"><span>Trung bình tất cả flop đang lọc: <b>${pct(mean)}</b>. Thanh lệch phải = cao hơn trung bình, lệch trái = thấp hơn.</span></div>`;
    keys.forEach((k, j) => {
      const v = vals[j], d = v - mean, w = (Math.abs(d) / maxDev) * 50;
      const bar = `<span class="dev ${d >= 0 ? 'pos' : 'neg'}" style="width:${w.toFixed(1)}%;${d >= 0 ? 'left:50%' : `left:${(50 - w).toFixed(1)}%`}" title="${name(k)}: ${pct(v)} (${groups.get(k).length} flop)"></span>`;
      html += `<div class="chrow"><span class="chlbl">${name(k)}</span><div class="chbar diverge">${bar}<span class="mid"></span></div><span class="chn">${pct(v)}</span></div>`;
    });
  }
  html += `<p class="hint">Trung bình có trọng số theo số flop thực tế mỗi dạng đại diện · số bên phải = ${chart.metric === 'eq' || chart.metric === 'ev' ? 'giá trị' : 'số flop'} của nhóm.</p>`;
  el.innerHTML = html;
}

function initPsChart() {
  const box = $('#psCharts');
  box.innerHTML = `<div class="ch-ctl"><div class="seg" id="chGroup">${Object.entries(CH_GROUPS).map(([k, g]) => `<button type="button" data-g="${k}" class="${k === chart.group ? 'on' : ''}">${g.label}</button>`).join('')}</div>`
    + `<div class="seg" id="chMetric">${Object.entries(CH_METRICS).map(([k, l]) => `<button type="button" data-m="${k}" class="${k === chart.metric ? 'on' : ''}">${l}</button>`).join('')}</div></div><div id="psChart"></div>`;
  $$('#chGroup button').forEach((b) => b.addEventListener('click', () => {
    chart.group = b.dataset.g;
    $$('#chGroup button').forEach((x) => x.classList.toggle('on', x === b));
    renderPsChart();
  }));
  $$('#chMetric button').forEach((b) => b.addEventListener('click', () => {
    chart.metric = b.dataset.m;
    $$('#chMetric button').forEach((x) => x.classList.toggle('on', x === b));
    renderPsChart();
  }));
}

function renderPsTable() {
  const rows = psFiltered();
  const W = lib.weights;
  const aggressive = (s) => s.freq.reduce((acc, f, i) => acc + (s.actions[i].kind === 'check' ? 0 : f), 0);
  // Weighted aggregates over the filtered flops.
  let html = '';
  if (rows.length) {
    const sumW = rows.reduce((s, f) => s + W.get(f.code), 0);
    const avg = (get) => rows.reduce((s, f) => s + W.get(f.code) * get(f), 0) / sumW;
    const rootActs = rows[0].root.actions;
    const rootF = rootActs.map((_, i) => avg((f) => f.root.freq[i]));
    html += aggBar(`OOP (${esc(lib.index.scenario.oop.label)}) hành động đầu tiên, trung bình ${rows.length} flop:`, rootActs, rootF);
    const withIp = rows.filter((f) => f.ipCheck);
    if (withIp.length) {
      const ipActs = withIp[0].ipCheck.actions;
      const sw = withIp.reduce((s, f) => s + W.get(f.code), 0);
      const ipF = ipActs.map((_, i) => withIp.reduce((s, f) => s + W.get(f.code) * f.ipCheck.freq[i], 0) / sw);
      html += aggBar(`IP (${esc(lib.index.scenario.ip.label)}) khi OOP check:`, ipActs, ipF);
    }
    html += `<div class="lbl">Equity OOP trung bình <b>${pct(avg((f) => f.eq[0]))}</b> · EV OOP <b>${fmt(avg((f) => f.ev[0]))}</b> / pot ${fmt(lib.index.scenario.pot, 1)}</div>`;
  } else {
    html = '<span class="hint">Không có flop nào khớp bộ lọc.</span>';
  }
  $('#psAgg').innerHTML = html;

  const keyFns = {
    rank: (f) => f.rank,
    board: (f) => -(f.cards[0] * 2704 + f.cards[1] * 52 + f.cards[2]),
    check: (f) => f.root.freq[0],
    bet: (f) => aggressive(f.root),
    ip: (f) => (f.ipCheck ? aggressive(f.ipCheck) : -1),
    eq: (f) => f.eq[0],
    ev: (f) => f.ev[0],
  };
  const { key, dir } = lib.sort;
  const sorted = rows.slice().sort((a, b) => (keyFns[key](a) - keyFns[key](b)) * dir);
  lib.list = sorted.map((f) => f.code);
  const th = (k, label) => `<th data-k="${k}" class="${key === k ? 'sorted' : ''}">${label}${key === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  $('#psTable').innerHTML = `<thead><tr>${th('board', 'Flop')}${th('bet', 'OOP')}${th('check', 'Check')}${th('ip', 'IP vs check')}${th('eq', 'Eq OOP')}${th('ev', 'EV')}</tr></thead><tbody>` +
    sorted.map((f) => `<tr data-code="${esc(f.code)}" class="${f.code === lib.code ? 'cur' : ''}">
      <td><span class="ps-flop">${f.cards.map((c) => cardHTML(c, 'mini')).join('')}</span></td>
      <td>${miniBar(f.root.actions, f.root.freq)}</td>
      <td class="num">${pct(f.root.freq[0], 0)}</td>
      <td>${f.ipCheck ? miniBar(f.ipCheck.actions, f.ipCheck.freq) : '–'}</td>
      <td class="num">${pct(f.eq[0])}</td>
      <td class="num">${fmt(f.ev[0])}</td></tr>`).join('') + '</tbody>';
  renderPsChart();
  scrollCurRow();
}

function scrollCurRow() {
  const tr = $('#psTable tr.cur');
  if (tr) tr.scrollIntoView({ block: 'nearest' });
}

function buildHandsFor(sparseRange, board) {
  const combo = [], w = [];
  for (const [idx, weight] of sparseRange) {
    const a = COMBO_CARDS[idx * 2], b = COMBO_CARDS[idx * 2 + 1];
    if (weight > 0 && !board.includes(a) && !board.includes(b)) { combo.push(idx); w.push(weight); }
  }
  return { combo, w };
}

// Library files come in three forms: flops/CODE.bin; flops/CODE.b64.txt (base64, for
// hosts that only serve text); and "flops/zpack-007.txt#CODE", a text pack with one
// "CODE base64" line per flop (web-export.mjs packs flops so a host needs few files).
// Any of them may hold the compressed transport form (see libformat.js), as the
// flops/CODE.zbin files of web-export.mjs --binary do.
const packCache = new Map();
const unpackFlop = async (raw) => (isPlainFlopFile(raw) ? raw : flopFromTransport(await inflateRaw(raw)));
const b64bytes = (t) => unpackFlop(Uint8Array.from(atob(t.trim()), (c) => c.charCodeAt(0)));
async function fetchLibText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Không tải được ${url}`);
  return r.text();
}
async function fetchLibBytes(base, file) {
  const hash = file.indexOf('#');
  if (hash >= 0) {
    const url = base + file.slice(0, hash), code = file.slice(hash + 1);
    if (!packCache.has(url)) {
      const p = fetchLibText(url).then((t) => new Map(t.split('\n').filter(Boolean).map((l) => l.split(' '))));
      packCache.set(url, p);
      p.catch(() => packCache.delete(url));
    }
    const line = (await packCache.get(url)).get(code);
    if (!line) throw new Error(`Không thấy ${code} trong ${file}`);
    return b64bytes(line);
  }
  if (file.endsWith('.txt')) return b64bytes(await fetchLibText(base + file));
  const r = await fetch(base + file);
  if (!r.ok) throw new Error(`Không tải được ${file}`);
  return unpackFlop(new Uint8Array(await r.arrayBuffer()));
}

async function openLibFlop(code, { look = null, keep = false } = {}) {
  const f = lib.index.flops.find((x) => x.code === code);
  const seq = (lib.openSeq = (lib.openSeq || 0) + 1);
  setPsStatus(`Đang mở ${code}…`);
  const bytes = await fetchLibBytes(lib.base, f.file);
  if (seq !== lib.openSeq) return;
  const file = decodeFlopHeader(bytes);
  const board = file.header.board;
  const cfgJ = lib.index.scenario.cfg;
  const hands = [buildHandsFor(cfgJ.ranges[0], board), buildHandsFor(cfgJ.ranges[1], board)];
  if (hands[0].combo.length !== file.header.hands[0] || hands[1].combo.length !== file.header.hands[1]) {
    throw new Error('File flop không khớp với range của tình huống');
  }
  if (state.sub) leaveSubgame();
  if (state.worker && state.solving) throw new Error('Solver đang chạy, hãy dừng trước');
  file.cache = new Map();
  if (!keep || lib.code !== code) lib.look = look;
  else if (lib.look) lib.look.dealt = new Set();
  lib.file = file;
  lib.code = code;
  state.libFile = file;
  state.hands = hands;
  state.handIndex = hands.map((h) => {
    const idx = new Int32Array(NUM_COMBOS).fill(-1);
    h.combo.forEach((c, k) => { idx[c] = k; });
    return idx;
  });
  state.cfg = { pot: lib.index.scenario.pot, stack: lib.index.scenario.stack, board };
  lib.hands = state.hands; lib.handIndex = state.handIndex; lib.cfg = state.cfg;
  const shown = lib.look ? lib.look.board.slice(0, 3).map(cardText).join(' ') : code;
  setPsStatus(`${shown}: ${f.iter} vòng, exploitability ${f.expl.toFixed(2)}% pot. `
    + 'Flop có sẵn; tới turn thì chọn lá để giải tiếp ngay trong trình duyệt.');
  $$('#psTable tr').forEach((tr) => tr.classList.toggle('cur', tr.dataset.code === code));
  scrollCurRow();
  setResPane('strategy');
  showResults();
}

function libDecoded(k) {
  const file = state.libFile;
  if (!file.cache.has(k)) file.cache.set(k, decodeFlopNode(file, k));
  return file.cache.get(k);
}

function libNode(path) {
  const file = state.libFile, H = file.header;
  const reach = state.hands.map((h) => Float32Array.from(h.w));
  let k = 0;
  for (let s = 0; s < path.length; s++) {
    const nd = H.nodes[k];
    const d = libDecoded(k);
    const n = reach[nd.player].length;
    const a = path[s];
    for (let i = 0; i < n; i++) reach[nd.player][i] *= d.strategy[a * n + i];
    const kid = nd.kids[a];
    if (kid.k !== 'n') {
      const inv = nd.inv.slice();
      inv[nd.player] += nd.actions[a].add;
      return { type: 'libend', kind: kid.k, winner: kid.w, actor: nd.player, board: H.board, reach, inv };
    }
    k = kid.i;
  }
  const nd = H.nodes[k];
  const d = libDecoded(k);
  return {
    type: 'action', board: H.board, reach, inv: nd.inv, pot: nd.pot, stacks: nd.stacks,
    ev: d.ev, eq: d.eq, summary: nd.summary, player: nd.player, street: nd.street,
    actions: nd.actions, strategy: d.strategy, actionEv: d.actionEv,
  };
}

function renderLibEnd(n) {
  const pot = lib.index.scenario.pot + n.inv[0] + n.inv[1];
  const stack = lib.index.scenario.stack - Math.max(n.inv[0], n.inv[1]);
  let msg;
  if (n.kind === 'f') msg = `${pname(1 - n.winner)} fold – ${pname(n.winner)} thắng pot.`;
  else if (n.kind === 'c') {
    msg = `Lượt flop kết thúc · pot ${fmt(pot)} · stack ${fmt(stack)}. `
      + 'Chọn lá turn: turn và river sẽ được giải ngay trong trình duyệt từ range hai bên tại đây.';
  } else msg = 'Hai bên all-in, chia bài tới showdown.';
  $('#nodeinfo').innerHTML = `<div class="board">${n.board.map((c) => cardHTML(c)).join('')}</div>`
    + `<span class="who">${n.kind === 'c' ? 'Chia lá turn' : 'Kết thúc'}</span><span class="kv">Pot <b>${fmt(pot)}</b></span>`;
  let html = `<div class="libend">${msg}</div>`;
  if (n.kind === 'c') {
    const valid = new Set();
    for (let c = 0; c < 52; c++) if (!n.board.includes(c)) valid.add(c);
    const key = `${lib.code}|${state.path.join(',')}`;
    const stats = eqCache.get(key);
    const want = lib.look && lib.look.turn >= 0 && valid.has(lib.look.turn) ? lib.look.turn : -1;
    html += `<div id="turnPick">${cardPickerHTML(valid, stats, want)}</div>`;
    if (!stats) {
      html += '<p class="hint" id="eqWait">Đang tính equity theo từng lá turn…</p>';
      turnEquity(key, n).then(() => {
        if (state.node === n) renderLibEnd(n);
      }).catch(() => { const w = $('#eqWait'); if (w) w.textContent = ''; });
    }
  }
  html += `<p class="hint"><button type="button" class="btn small" id="libToSolver">Mở spot này trong tab Tự giải</button>
    (giải lại toàn bộ cây từ flop, rất chậm)</p>`;
  $('#choices').innerHTML = html;
  $('#libToSolver').addEventListener('click', libToSolver);
  $$('#turnPick .cardpick button').forEach((b) => b.addEventListener('click', () => {
    startSubgame(n, +b.dataset.c).catch((err) => setPsStatus(err.message, true));
  }));
  $('#summary').innerHTML = '';
  $('#grid').innerHTML = '';
  $('#detail').innerHTML = '';
  // The turn of a looked-up board is dealt (and solved) once per flop line by itself.
  const key = `${lib.code}|${state.path.join(',')}`;
  if (n.kind === 'c' && lib.look && lib.look.turn >= 0 && !n.board.includes(lib.look.turn) && !lib.look.dealt.has(key)) {
    lib.look.dealt.add(key);
    startSubgame(n, lib.look.turn).catch((err) => setPsStatus(err.message, true));
  }
}

// ---------------------------------------------------------------- turn/river from the library
// When a library line reaches the turn, the turn + river subgame is solved in the browser
// from the two ranges at that point (the flop strategy stays the library's).
const eqCache = new Map();
const subCache = new Map(); // key -> packed solution bytes (this session only)
let eqWorker = null, eqSeq = 0;
const eqPending = new Map();

function rangeArrays(n) {
  return [0, 1].map((p) => {
    const w = new Float32Array(NUM_COMBOS);
    lib.hands[p].combo.forEach((ci, k) => { w[ci] = n.reach[p][k]; });
    return w;
  });
}

function turnEquity(key, n) {
  if (!eqWorker) {
    eqWorker = new Worker(new URL('./eqworker.js', import.meta.url), { type: 'module' });
    eqWorker.onmessage = (e) => {
      const pend = eqPending.get(e.data.id);
      if (!pend) return;
      eqPending.delete(e.data.id);
      if (e.data.error) pend.reject(new Error(e.data.error));
      else pend.resolve(e.data.stats);
    };
  }
  const [w0, w1] = rangeArrays(n);
  const id = ++eqSeq;
  return new Promise((resolve, reject) => {
    eqPending.set(id, { resolve, reject });
    eqWorker.postMessage({ id, board: n.board, w0, w1 }, [w0.buffer, w1.buffer]);
  }).then((stats) => { eqCache.set(key, stats); return stats; });
}

async function startSubgame(n, card) {
  const sc = lib.index.scenario;
  const base = cfgFromJSON(sc.cfg);
  const [w0, w1] = rangeArrays(n);
  const inv = n.inv;
  const cfg = {
    ...base,
    board: n.board.concat([card]),
    ranges: [w0, w1],
    startingPot: sc.pot + inv[0] + inv[1],
    effectiveStack: sc.stack - Math.max(inv[0], inv[1]),
  };
  const key = `${lib.index.scenario.id}|${lib.code}|${state.path.join(',')}|${card}`;
  state.sub = { key, card, libPath: state.path.slice(), libCrumbs: state.crumbs.slice(), done: false };
  state.libFile = null;
  state.source = 'sub';
  state.cfg = { pot: cfg.startingPot, stack: cfg.effectiveStack, board: cfg.board };
  state.history = [];
  const worker = spawnWorker();
  setBusy(true);
  const label = cardText(card);
  $('#choices').innerHTML = `<div class="libend">Đang giải turn ${label} + river… <span id="subProg"></span></div>`;
  $('#grid').innerHTML = '';
  $('#detail').innerHTML = '';
  if (subCache.has(key)) {
    state.loadNote = `Turn ${label}: mở lại lời giải đã tính`;
    const bytes = subCache.get(key).slice();
    await workerRequest({ type: 'load', bytes: bytes.buffer }, [bytes.buffer]);
    return;
  }
  state.runParams = { maxIterations: 400, targetPct: 0.5, checkEvery: 10 };
  setPsStatus(`Đang dựng cây turn ${label} + river…`);
  worker.postMessage({ type: 'build', cfg, meta: { key, ui: null } });
}

/** Messages from the worker while it holds a library subgame; true if handled. */
function onSubMessage(m) {
  const sub = state.sub;
  if (!sub) return false;
  const label = cardText(sub.card);
  if (m.type === 'built') {
    onBuilt(m);
    if (!m.loaded) state.worker.postMessage({ type: 'run', ...state.runParams });
    return true;
  }
  if (m.type === 'progress') {
    const ex = m.exploitability ? ` · exploitability ${m.exploitability.pct.toFixed(2)}% pot` : '';
    const txt = `vòng ${m.iteration}${ex} · ${(m.elapsed / 1000).toFixed(1)}s`;
    setPsStatus(`Turn ${label}: ${txt}`);
    const el = $('#subProg');
    if (el) el.textContent = txt;
    return true;
  }
  if (m.type === 'done' || m.type === 'loaded') {
    setBusy(false);
    sub.done = true;
    const r = m.type === 'done' ? m : m.header;
    const ex = r.exploitability ? `, exploitability ${r.exploitability.pct.toFixed(2)}% pot` : '';
    setPsStatus(`Turn ${label}: ${r.iteration} vòng${ex}${m.type === 'loaded' ? ' (đã tính trước đó)' : ''}. Chiến lược turn/river là lời giải nhanh trong trình duyệt.`);
    if (m.type === 'loaded') {
      const pend = state.pending.get(m.id);
      if (pend) { state.pending.delete(m.id); pend.resolve(m.header); }
    }
    showResults();
    if (m.type === 'done' && !subCache.has(sub.key)) {
      workerRequest({ type: 'export' }).then(({ bytes }) => {
        subCache.set(sub.key, bytes);
        if (subCache.size > 12) subCache.delete(subCache.keys().next().value);
      }).catch(() => {});
    }
    return true;
  }
  if (m.type === 'error') {
    if (m.stage === 'export') return false;
    const pend = m.id !== undefined && state.pending.get(m.id);
    if (pend) { state.pending.delete(m.id); pend.reject(new Error(m.message)); }
    setBusy(false);
    setPsStatus(m.message, true);
    return m.stage !== 'query' ? true : false;
  }
  return false;
}

/** Back from a subgame to the library line, at decision i of it. */
function leaveSubgame() {
  if (state.worker) { state.worker.terminate(); state.worker = null; }
  setBusy(false);
  state.sub = null;
  state.source = 'library';
  state.libFile = lib.file;
  state.hands = lib.hands;
  state.handIndex = lib.handIndex;
  state.cfg = lib.cfg;
}

function exitSubgame(i) {
  const sub = state.sub;
  leaveSubgame();
  state.path = sub.libPath.slice(0, i);
  state.crumbs = sub.libCrumbs.slice(0, i);
  state.selected = -1;
  query();
}

function libToSolver() {
  const sc = lib.index.scenario;
  applySnapshot(scenarioUi(sc, boardText(state.cfg.board.map(showCard)).replace(/(..)(?=.)/g, '$1 ')));
  switchTab('setup');
  setStatus('Đã điền spot từ thư viện vào form. Lưu ý: giải cả cây từ flop sẽ mất nhiều phút.');
}

let manifestP = null;
function initPresolved() {
  initPsChart();
  trainer = initTrainer({
    getManifest: () => {
      if (!manifestP) { manifestP = fetchManifest(); manifestP.catch(() => { manifestP = null; }); }
      return manifestP;
    },
    fetchJSON, fetchLibBytes, buildHandsFor, actionColors, openInLibrary,
  });
  initPreflop({
    openLibrary: async (id) => {
      await switchTab('presolved');
      if (!lib.manifest) return;
      const i = lib.manifest.scenarios.findIndex((e) => e.id === id);
      if (i < 0) { setPsStatus('Tình huống này chưa có trong thư viện.', true); return; }
      if (lib.manifest.scenarios[i] !== lib.entry) {
        $('#psScenario').value = String(i);
        await loadScenario(i);
      }
    },
    useInSolver: (sc) => {
      applySnapshot(scenarioUi(sc, $('#board').value));
      switchTab('setup');
      setStatus(`Đã điền range, pot, stack và size cược của tình huống "${sc.name}" vào form. Board giữ nguyên.`);
    },
  });
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#psScenario').addEventListener('change', (e) => loadScenario(+e.target.value).catch((err) => setPsStatus(err.message, true)));
  for (const id of ['#psSuit', '#psPair', '#psHigh']) $(id).addEventListener('change', () => lib.index && renderPsTable());
  $('#psTable').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-k]');
    if (th) {
      const k = th.dataset.k;
      lib.sort = { key: k, dir: lib.sort.key === k ? -lib.sort.dir : (k === 'board' || k === 'rank' ? 1 : -1) };
      renderPsTable();
      return;
    }
    const tr = e.target.closest('tr[data-code]');
    if (tr) {
      openLibFlop(tr.dataset.code).then(() => {
        // One column on small screens: bring the strategy into view.
        if (window.innerWidth < 1000) $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch((err) => setPsStatus(err.message, true));
    }
  });
}

// ---------------------------------------------------------------- spot picker
// Spots are chosen by stack depth, pot type, then seats, instead of one long list.
function renderPicker() {
  const el = $('#psPicker');
  if (!lib.spots || !lib.entry) { el.innerHTML = ''; return; }
  const cur = lib.spots[lib.manifest.scenarios.indexOf(lib.entry)];
  el.innerHTML = pickerHtml(lib.spots, cur, { name: lib.entry.name });
}

function selectSpot(id) {
  const i = lib.manifest.scenarios.findIndex((e) => e.id === id);
  if (i < 0 || lib.manifest.scenarios[i] === lib.entry) return;
  loadScenario(i).catch((err) => setPsStatus(err.message, true));
}

// ---------------------------------------------------------------- quick lookup
// "Bạn" + "Đối thủ" + pot type + stack + a real board (3–5 cards) -> the solved spot and
// flop, shown in the user's suits; a turn and river given are dealt and solved by themselves.
const lk = { depth: '100', kind: 'srp', hero: 'BTN', villain: 'BB' };
try { Object.assign(lk, JSON.parse(localStorage.getItem('gto.lookup') || '{}')); } catch (e) { /* storage off */ }

function makeLook(cards, hero) {
  const { canon, toLib, toUser } = suitMaps(cards.slice(0, 3));
  const lc = (i) => (cards[i] === undefined ? -1 : mapCard(cards[i], toLib));
  return { board: cards.slice(), canon, hero: hero || null, toLib, toUser, turn: lc(3), river: lc(4), dealt: new Set() };
}

function setLkStatus(msg, isError = false) {
  const el = $('#lkStatus');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

function renderLookupForm() {
  if (!lib.manifest) return;
  const all = lib.manifest.scenarios.map((e) => lookupOf(e.id));
  const depths = [...new Set(all.map((x) => x.depth))].sort(compareDepths);
  if (!depths.includes(lk.depth)) lk.depth = depths.includes('100') ? '100' : depths[0];
  const atD = all.filter((x) => x.depth === lk.depth);
  const kinds = LOOKUP_KINDS.filter((k) => atD.some((x) => x.kind === k.k));
  if (!kinds.some((k) => k.k === lk.kind)) lk.kind = kinds[0].k;
  const atK = atD.filter((x) => x.kind === lk.kind);
  const heroes = POSITIONS.filter((p) => atK.some((x) => x.seats.includes(p)));
  if (!heroes.includes(lk.hero)) lk.hero = heroes[heroes.length - 1];
  const vils = POSITIONS.filter((p) => p !== lk.hero && atK.some((x) => x.seats.includes(p) && x.seats.includes(lk.hero)));
  if (!vils.includes(lk.villain)) lk.villain = vils[0];
  const opts = (list, cur, label = (x) => x) => list.map((x) => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(label(x))}</option>`).join('');
  $('#lkDepth').innerHTML = opts(depths, lk.depth, depthLabel);
  $('#lkKind').innerHTML = kinds.map((k) => `<option value="${k.k}"${k.k === lk.kind ? ' selected' : ''}>${esc(k.label)}</option>`).join('');
  $('#lkHero').innerHTML = opts(heroes, lk.hero);
  $('#lkVil').innerHTML = opts(vils, lk.villain);
  try { localStorage.setItem('gto.lookup', JSON.stringify(lk)); } catch (e) { /* storage off */ }
}

/** Cards typed in the lookup board box so far (invalid text is ignored while typing). */
function lkCardsNow() {
  const out = [];
  const clean = $('#lkBoard').value.replace(/10/g, 'T').replace(/[\s,]+/g, '');
  for (let i = 0; i + 1 < clean.length; i += 2) {
    try { const c = parseBoard(clean.slice(i, i + 2))[0]; if (!out.includes(c)) out.push(c); } catch (e) { /* skip */ }
  }
  return out;
}

function renderLkCards() {
  const el = $('#lkCards');
  if (el.hidden) return;
  const sel = lkCardsNow();
  let html = '<div class="cardpick">';
  for (const s of [3, 2, 1, 0]) {
    for (let r = 12; r >= 0; r--) {
      const c = r * 4 + s, sc = SUITS[s];
      const k = sel.indexOf(c);
      html += `<button type="button" class="card ${sc}${k >= 0 ? ' on' : ''}" data-c="${c}"${k < 0 && sel.length >= 5 ? ' disabled' : ''}>${RANKS[r]}${SUIT_SYM[sc]}${k >= 0 ? `<small>${['flop', 'flop', 'flop', 'turn', 'river'][k]}</small>` : ''}</button>`;
    }
  }
  el.innerHTML = html + '</div>';
}

async function runLookup() {
  if (!lib.manifest) return;
  let cards;
  try { cards = parseBoard($('#lkBoard').value.replace(/10/g, 'T')); } catch (e) { setLkStatus(e.message, true); return; }
  if (cards.length < 3 || cards.length > 5) {
    setLkStatus('Board cần 3–5 lá: 3 lá flop, có thể thêm turn và river (vd: Ah Kd 9c 5s).', true);
    return;
  }
  const ids = lib.manifest.scenarios.map((e) => e.id);
  const id = findSpot(ids, lk);
  if (!id) { setLkStatus(`Thư viện chưa có spot ${lk.hero} vs ${lk.villain} ở loại pot và stack này.`, true); return; }
  const i = ids.indexOf(id);
  setLkStatus('Đang tìm…');
  const moved = lib.manifest.scenarios[i] !== lib.entry;
  if (moved) await loadScenario(i, { open: false });
  const look = makeLook(cards, lk.hero);
  const code = flopCode(look.canon);
  const flopTxt = cards.slice(0, 3).map((c) => RANKS[c >> 2] + SUIT_SYM[SUITS[c & 3]]).join(' ');
  if (!lib.index.flops.some((f) => f.code === code)) {
    // The shown flop belongs to the previous spot: show one of this spot instead.
    if (moved && lib.list && lib.list[0]) await openLibFlop(lib.list[0]);
    setLkStatus(`Flop ${flopTxt} chưa được giải trong spot ${lib.entry.name} (thư viện mới có `
      + `${lib.index.flops.length}/${lib.index.totalFlops} flop). Có thể giải nó ở tab Tự giải.`, true);
    return;
  }
  await openLibFlop(code, { look });
  const sc = lib.index.scenario;
  const ip = sc.ip.label.split(' ')[0] === lk.hero;
  const name = (c) => RANKS[c >> 2] + SUIT_SYM[SUITS[c & 3]];
  let msg = `${lib.entry.name}: bạn là ${lk.hero}, ${ip ? 'IP (hành động sau)' : 'OOP (hành động trước)'}. Flop ${flopTxt}.`;
  if (cards.length > 3) {
    msg += ` Bấm các hành động flop; khi lượt flop kết thúc bằng check hoặc call, app tự chia turn ${name(cards[3])}`
      + `${cards.length > 4 ? ` và river ${name(cards[4])}` : ''} rồi giải tiếp ngay trong trình duyệt.`;
  }
  setLkStatus(msg);
  if (window.innerWidth < 1000) $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Put the looked-up board and seats of the open flop back into the form (after a shared link). */
function syncLookupForm() {
  if (!lib.entry || !lib.look) return;
  const x = lookupOf(lib.entry.id);
  lk.kind = x.kind; lk.depth = x.depth;
  if (lib.look.hero && x.seats.includes(lib.look.hero)) {
    lk.hero = lib.look.hero;
    lk.villain = x.seats.find((s) => s !== lk.hero);
  }
  $('#lkBoard').value = lib.look.board.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join(' ');
  renderLookupForm();
  renderLkCards();
}

function initLookup() {
  const onSel = (key) => (e) => { lk[key] = e.target.value; renderLookupForm(); };
  $('#lkDepth').addEventListener('change', onSel('depth'));
  $('#lkKind').addEventListener('change', onSel('kind'));
  $('#lkHero').addEventListener('change', onSel('hero'));
  $('#lkVil').addEventListener('change', onSel('villain'));
  const run = () => runLookup().catch((err) => setLkStatus(err.message, true));
  $('#lkGo').addEventListener('click', run);
  $('#lkBoard').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  $('#lkBoard').addEventListener('input', renderLkCards);
  $('#lkPick').addEventListener('click', () => {
    const el = $('#lkCards');
    el.hidden = !el.hidden;
    $('#lkPick').classList.toggle('on', !el.hidden);
    renderLkCards();
  });
  $('#lkClear').addEventListener('click', () => { $('#lkBoard').value = ''; renderLkCards(); $('#lkBoard').focus(); });
  $('#lkCards').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    const c = +b.dataset.c;
    let sel = lkCardsNow();
    sel = sel.includes(c) ? sel.filter((x) => x !== c) : sel.concat(sel.length < 5 ? [c] : []);
    $('#lkBoard').value = sel.map((x) => RANKS[x >> 2] + SUITS[x & 3]).join(' ');
    renderLkCards();
  });
}

// ---------------------------------------------------------------- flop browsing
function stepFlop(d) {
  if (!lib.list || !lib.list.length) return;
  const i = lib.list.indexOf(lib.code);
  const code = lib.list[i < 0 ? 0 : Math.min(lib.list.length - 1, Math.max(0, i + d))];
  if (code !== lib.code) openLibFlop(code).catch((err) => setPsStatus(err.message, true));
}

function randomFlop() {
  if (!lib.list || !lib.list.length) return;
  const code = lib.list[Math.floor(Math.random() * lib.list.length)];
  openLibFlop(code).catch((err) => setPsStatus(err.message, true));
}

/** Enter in the finder: an exact flop ("Ah Kd 9c") opens its solved equivalent, else the first match. */
function findEnter() {
  const q = $('#psFind').value.trim();
  let cards = null;
  try { cards = parseBoard(q); } catch (e) { cards = null; }
  if (cards && cards.length === 3) {
    const code = flopCode(canonicalFlop(cards));
    if (lib.index.flops.some((f) => f.code === code)) {
      openLibFlop(code, { look: makeLook(cards, null) }).then(() => {
        if (flopCode(cards) !== code) setPsStatus(`${q}: thư viện lưu flop này dưới tên ${code} (cùng chiến lược, chỉ khác tên chất); bài đang hiện theo chất bạn nhập.`);
      }).catch((err) => setPsStatus(err.message, true));
      return;
    }
  }
  if (lib.list && lib.list.length) openLibFlop(lib.list[0]).catch((err) => setPsStatus(err.message, true));
}

function setResPane(pane) {
  $$('#resTabs button').forEach((b) => b.classList.toggle('on', b.dataset.rt === pane));
  $('#psReport').hidden = pane !== 'report';
  $('#resMain').hidden = pane === 'report';
}

// ---------------------------------------------------------------- shareable address
// #s=<spot>&f=<flop>&p=<action indices>, so a line can be bookmarked or sent to someone.
function updateHash() {
  const on = $('.tabs button.on');
  const tab = on ? on.dataset.tab : 'presolved';
  let h = '';
  if (tab === 'presolved' && lib.entry) {
    h = `#s=${lib.entry.id}`;
    if (lib.code && (state.sub || (state.libFile && state.libFile === lib.file))) {
      h += `&f=${lib.code}`;
      const path = state.sub ? state.sub.libPath : state.path;
      if (path.length) h += `&p=${path.join('.')}`;
      if (lib.look) h += `&b=${boardText(lib.look.board)}${lib.look.hero ? `&me=${lib.look.hero}` : ''}`;
    }
  } else if (tab !== 'presolved') {
    h = `#${tab}`;
  }
  if (h !== location.hash) history.replaceState(null, '', h || location.pathname + location.search);
}

async function initFromHash() {
  const raw = location.hash.slice(1);
  if (['trainer', 'preflop', 'setup'].includes(raw)) { await switchTab(raw); return; }
  const h = new URLSearchParams(raw);
  const id = h.get('s');
  const code = h.get('f');
  await switchTab('presolved', id, !code);
  if (!lib.manifest || !id || !code) return;
  const i = lib.manifest.scenarios.findIndex((e) => e.id === id);
  if (i < 0 || !lib.index.flops.some((f) => f.code === code)) {
    if (!lib.file && lib.list && lib.list[0]) await openLibFlop(lib.list[0]);
    return;
  }
  const path = (h.get('p') || '').split('.').filter((x) => x !== '').map(Number).filter((x) => Number.isInteger(x) && x >= 0);
  let look = null;
  try {
    const b = h.get('b') ? parseBoard(h.get('b')) : null;
    if (b && b.length >= 3 && b.length <= 5 && flopCode(canonicalFlop(b.slice(0, 3))) === code) look = makeLook(b, h.get('me'));
  } catch (e) { look = null; }
  await openInLibrary(i, code, path, look);
  if (look) syncLookupForm();
}

function initLibUi() {
  $('#psPicker').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b && b.dataset.id) selectSpot(b.dataset.id);
  });
  $('#resTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-rt]');
    if (b) setResPane(b.dataset.rt);
  });
  const find = $('#psFind');
  find.addEventListener('input', () => lib.index && renderPsTable());
  find.addEventListener('keydown', (e) => {
    if (!lib.index) return;
    if (e.key === 'Enter') { e.preventDefault(); findEnter(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); stepFlop(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Escape') { find.value = ''; renderPsTable(); }
  });
  $('#psRandom').addEventListener('click', randomFlop);
  $('#psPrev').addEventListener('click', () => stepFlop(-1));
  $('#psNext').addEventListener('click', () => stepFlop(1));
  // Keyboard: ↑/↓ change flop, 1–9 pick an action, ← or Backspace go back one decision.
  document.addEventListener('keydown', (e) => {
    if (!$('#modal').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    const on = $('.tabs button.on');
    const tab = on && on.dataset.tab;
    if (tab !== 'presolved' && tab !== 'setup') return;
    if (tab === 'presolved' && lib.index && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      stepFlop(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if ($('#res').hidden || $('#resMain').hidden) return;
    if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      const bs = $$('#crumbs button');
      if (bs.length) { e.preventDefault(); bs[bs.length - 1].click(); }
      return;
    }
    const num = +e.key;
    if (num >= 1 && num <= 9) {
      const b = $$('#choices .act')[num - 1];
      if (b) { e.preventDefault(); b.click(); }
    }
  });
}

// ---------------------------------------------------------------- init
initRangeBlocks();
initResults();
initEditor();
initLibrary();
initPresolved();
initLibUi();
initLookup();
updateBoardPreview();
$('#board').addEventListener('input', updateBoardPreview);
$$('[data-random]').forEach((b) => b.addEventListener('click', () => randomBoard(+b.dataset.random)));
$('#solve').addEventListener('click', () => solve(false));
$('#resolve').addEventListener('click', () => solve(true));
$('#stop').addEventListener('click', () => {
  if (state.worker && state.solving) { state.worker.postMessage({ type: 'stop' }); setStatus('Đang dừng…'); }
});
initFromHash().catch((err) => setPsStatus(err.message, true));
