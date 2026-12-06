// Training mode: play the flop of a library spot against the solver's strategy.
// A random flop (weighted by how often its texture occurs) and two hands drawn from the
// scenario's ranges are dealt; the villain plays its GTO mix, and every hero decision
// is graded by the EV it gives up against the best action for that exact hand.
import { RANKS, SUITS, COMBO_CARDS, evaluate } from './cards.js';
import { actionLabel } from './tree.js';
import { decodeFlopHeader, decodeFlopNode } from './libformat.js';
import { texture } from './flops.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const pct = (x, d = 0) => (Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '–');
const STATS_KEY = 'gto-trainer-stats-v1';

// Grades by EV given up, as a share of the pot at the decision.
const GRADES = [
  { max: 0.01, key: 'good', label: 'Chuẩn GTO' },
  { max: 0.04, key: 'ok', label: 'Sai nhẹ' },
  { max: Infinity, key: 'bad', label: 'Sai' },
];

const T = {
  ctx: null,
  scIdx: 0,
  index: null,
  base: '',
  hand: null, // the hand being played
  stats: null,
};

function loadStats() {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY));
    if (s && Number.isFinite(s.decisions)) return s;
  } catch { /* storage unavailable */ }
  return { hands: 0, decisions: 0, good: 0, ok: 0, bad: 0, evLoss: 0, potLoss: 0 };
}
function saveStats() {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(T.stats)); } catch { /* ignore */ }
}

function pick(weights) {
  let s = 0;
  for (const w of weights) s += w;
  let r = Math.random() * s;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
  return weights.length - 1;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Card HTML after the hand's display suit permutation (library flops are canonical). */
function cardHTML(c, perm) {
  const s = SUITS[perm ? perm[c & 3] : c & 3], r = RANKS[c >> 2];
  return `<span class="card ${s}">${r}${SUIT_SYM[s]}</span>`;
}

function seat(p) {
  const sc = T.index.scenario;
  return (p ? sc.ip.label : sc.oop.label).split(' ')[0];
}

// ---------------------------------------------------------------- scenario
async function loadScenario(i) {
  const m = await T.ctx.getManifest();
  const entry = m.scenarios[i];
  T.scIdx = i;
  T.base = 'library/' + entry.path.replace(/[^/]*$/, '');
  T.index = await T.ctx.fetchJSON('library/' + entry.path);
  const perGroup = {};
  for (const f of T.index.flops) perGroup[f.group] = (perGroup[f.group] || 0) + 1;
  T.weights = T.index.flops.map((f) => T.index.groups[f.group] / perGroup[f.group]);
}

function textureOk(f, filter) {
  if (filter === 'all') return true;
  const t = texture(f.cards);
  if (filter === 'paired') return t.pair !== 'unpaired';
  return t.pair === 'unpaired' && t.suit === filter;
}

// ---------------------------------------------------------------- dealing
async function deal() {
  const btn = $('#trNew');
  btn.disabled = true;
  try {
    const filter = $('#trTex').value;
    const flops = T.index.flops;
    const w = flops.map((f, k) => (textureOk(f, filter) ? T.weights[k] : 0));
    if (!w.some((x) => x > 0)) throw new Error('Không có flop nào khớp bộ lọc.');
    const f = flops[pick(w)];
    setStatus(`Đang chia bài…`);
    const bytes = await T.ctx.fetchLibBytes(T.base, f.file);
    const file = decodeFlopHeader(bytes);
    file.cache = new Map();
    const board = file.header.board;
    const cfgJ = T.index.scenario.cfg;
    const hands = [T.ctx.buildHandsFor(cfgJ.ranges[0], board), T.ctx.buildHandsFor(cfgJ.ranges[1], board)];
    if (hands[0].combo.length !== file.header.hands[0] || hands[1].combo.length !== file.header.hands[1]) {
      throw new Error('File flop không khớp với range của tình huống');
    }
    const heroSel = $('#trSeat').value;
    const heroP = heroSel === 'random' ? (Math.random() < 0.5 ? 0 : 1) : +heroSel;
    const hi = pick(hands[heroP].w);
    const hc = hands[heroP].combo[hi];
    const used = [COMBO_CARDS[hc * 2], COMBO_CARDS[hc * 2 + 1]];
    const vw = hands[1 - heroP].combo.map((ci, k) => {
      const a = COMBO_CARDS[ci * 2], b = COMBO_CARDS[ci * 2 + 1];
      return used.includes(a) || used.includes(b) ? 0 : hands[1 - heroP].w[k];
    });
    const vi = pick(vw);
    T.hand = {
      code: f.code, file, board, hands, heroP,
      idx: heroP === 0 ? [hi, vi] : [vi, hi],
      perm: shuffle([0, 1, 2, 3]),
      k: 0, path: [], log: [], decisions: [], pending: null, end: null,
    };
    T.stats.hands++;
    saveStats();
    setStatus('');
    advance();
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

function decoded(k) {
  const file = T.hand.file;
  if (!file.cache.has(k)) file.cache.set(k, decodeFlopNode(file, k));
  return file.cache.get(k);
}

/** Plays villain moves until it is the hero's turn or the flop is over. */
function advance() {
  const h = T.hand;
  const H = h.file.header;
  while (!h.end) {
    const nd = H.nodes[h.k];
    if (nd.player === h.heroP) break;
    const d = decoded(h.k);
    const n = h.hands[nd.player].combo.length, i = h.idx[nd.player];
    const a = pick(nd.actions.map((_, j) => d.strategy[j * n + i]));
    step(a);
  }
  render();
}

function step(a) {
  const h = T.hand;
  const nd = h.file.header.nodes[h.k];
  h.log.push({ p: nd.player, a: nd.actions[a] });
  h.path.push(a);
  const kid = nd.kids[a];
  if (kid.k === 'n') { h.k = kid.i; return; }
  const inv = nd.inv.slice();
  inv[nd.player] += nd.actions[a].add;
  h.end = { kind: kid.k, winner: kid.w, inv };
}

function choose(a) {
  const h = T.hand;
  if (h.pending || h.end) return;
  const nd = h.file.header.nodes[h.k];
  const d = decoded(h.k);
  const n = h.hands[h.heroP].combo.length, i = h.idx[h.heroP];
  const freq = nd.actions.map((_, j) => d.strategy[j * n + i]);
  const ev = nd.actions.map((_, j) => d.actionEv[j * n + i]);
  // Ignore EVs of actions the solver never takes with this hand: they are poorly converged.
  const best = Math.max(...ev.filter((v, j) => Number.isFinite(v) && freq[j] > 0.005));
  const loss = Number.isFinite(ev[a]) && Number.isFinite(best) ? Math.max(0, best - ev[a]) : 0;
  const potShare = loss / nd.pot;
  const grade = GRADES.find((g) => potShare <= g.max);
  const rec = { k: h.k, a, freq, ev, loss, potShare, grade: grade.key, pot: nd.pot, actions: nd.actions, street: nd.street };
  h.decisions.push(rec);
  h.pending = rec;
  const s = T.stats;
  s.decisions++;
  s[grade.key]++;
  s.evLoss += loss;
  s.potLoss += potShare;
  saveStats();
  render();
}

function next() {
  const h = T.hand;
  if (!h.pending) return;
  const a = h.pending.a;
  h.pending = null;
  step(a);
  advance();
}

// ---------------------------------------------------------------- equity at the end
function handEquity(h) {
  const cards = (p) => { const ci = h.hands[p].combo[h.idx[p]]; return [COMBO_CARDS[ci * 2], COMBO_CARDS[ci * 2 + 1]]; };
  const hero = cards(h.heroP), vil = cards(1 - h.heroP);
  const dead = new Set([...h.board, ...hero, ...vil]);
  const rest = [];
  for (let c = 0; c < 52; c++) if (!dead.has(c)) rest.push(c);
  let win = 0, tot = 0;
  const a = [...h.board, 0, 0, ...hero], b = [...h.board, 0, 0, ...vil];
  for (let x = 0; x < rest.length; x++) {
    for (let y = x + 1; y < rest.length; y++) {
      a[3] = b[3] = rest[x]; a[4] = b[4] = rest[y];
      const s1 = evaluate(a), s2 = evaluate(b);
      win += s1 > s2 ? 1 : s1 === s2 ? 0.5 : 0;
      tot++;
    }
  }
  return { eq: win / tot, hero, vil };
}

// ---------------------------------------------------------------- rendering
function setStatus(msg, isError = false) {
  const el = $('#trStatus');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

function renderStats() {
  const s = T.stats;
  const acc = s.decisions ? s.good / s.decisions : NaN;
  $('#trStats').innerHTML =
    `<div><b>${s.hands}</b><span>ván</span></div>`
    + `<div><b>${s.decisions}</b><span>quyết định</span></div>`
    + `<div><b>${pct(acc)}</b><span>chuẩn GTO</span></div>`
    + `<div><b>${s.decisions ? fmt(s.evLoss / s.decisions, 2) : '–'}</b><span>bb mất / quyết định</span></div>`
    + `<div><b>${s.decisions ? pct(s.potLoss / s.decisions, 1) : '–'}</b><span>pot mất / quyết định</span></div>`
    + `<div class="grades"><i class="g-good" title="Chuẩn GTO (mất ≤ 1% pot)">${s.good}</i><i class="g-ok" title="Sai nhẹ (mất ≤ 4% pot)">${s.ok}</i><i class="g-bad" title="Sai (mất > 4% pot)">${s.bad}</i></div>`;
}

function logHTML(h) {
  return h.log.map((e) => `<span class="${e.p === h.heroP ? 'me' : ''}">${seat(e.p)} ${actionLabel(e.a)}</span>`).join('<i>›</i>');
}

function feedbackHTML(rec, colors) {
  const g = GRADES.find((x) => x.key === rec.grade);
  const rows = rec.actions.map((a, j) => {
    const isBest = rec.freq[j] > 0.005 && Number.isFinite(rec.ev[j]) && rec.ev[j] >= Math.max(...rec.ev.filter((v, i) => Number.isFinite(v) && rec.freq[i] > 0.005)) - 1e-9;
    return `<tr class="${j === rec.a ? 'mine' : ''}"><td><i class="sw" style="background:${colors[j]}"></i>${actionLabel(a)}${j === rec.a ? ' <small>(bạn chọn)</small>' : ''}</td>`
      + `<td class="num">${pct(rec.freq[j])}</td><td class="fbar"><span style="width:${(rec.freq[j] * 100).toFixed(1)}%;background:${colors[j]}"></span></td>`
      + `<td class="num">${rec.freq[j] > 0.005 ? fmt(rec.ev[j]) : '<small>–</small>'}${isBest ? ' ★' : ''}</td></tr>`;
  }).join('');
  const lossTxt = rec.loss > 0.0005 ? `mất ${fmt(rec.loss)} bb (${pct(rec.potShare, 1)} pot) so với lựa chọn tốt nhất` : 'không mất EV';
  return `<div class="tr-fb g-${g.key}"><div class="tr-grade">${g.label}<small>${lossTxt}</small></div>`
    + `<table class="tr-tab"><tr><th>Hành động</th><th class="num">GTO</th><th></th><th class="num">EV (bb)</th></tr>${rows}</table>`
    + '<p class="hint">Tần suất GTO là chiến lược solver cho đúng tay bài này. EV chỉ tính cho các hành động solver có dùng (★ = cao nhất); '
    + 'hành động có tần suất trộn (vd 50/50) thì EV gần như bằng nhau.</p>'
    + '<button type="button" class="btn primary" id="trNext">Tiếp tục</button></div>';
}

function endHTML(h) {
  const sc = T.index.scenario;
  const pot = sc.pot + h.end.inv[0] + h.end.inv[1];
  const { eq, vil } = handEquity(h);
  let msg;
  if (h.end.kind === 'f') {
    const w = h.end.winner;
    msg = `${seat(1 - w)} fold. ${w === h.heroP ? 'Bạn' : seat(w)} thắng pot ${fmt(pot)} bb.`;
  } else if (h.end.kind === 'c' && sc.stack - Math.max(...h.end.inv) > 0.01) {
    msg = `Hết lượt flop, pot ${fmt(pot)} bb. Bạn có ${pct(eq)} equity với tay thật của đối thủ (hai lá còn lại chia ngẫu nhiên).`;
  } else {
    msg = `All-in, pot ${fmt(pot)} bb. Equity của bạn tới showdown: ${pct(eq)}.`;
  }
  const loss = h.decisions.reduce((s, r) => s + r.loss, 0);
  const good = h.decisions.filter((r) => r.grade === 'good').length;
  return `<div class="tr-end"><p>${msg}</p><p>Tay đối thủ (${seat(1 - h.heroP)}): ${vil.map((c) => cardHTML(c, h.perm)).join('')}</p>`
    + `<p>Ván này: ${h.decisions.length} quyết định, ${good} chuẩn GTO, tổng mất ${fmt(loss)} bb.</p>`
    + '<div class="row"><button type="button" class="btn primary" id="trAgain">Ván mới</button>'
    + '<button type="button" class="btn" id="trReview">Xem flop này trong thư viện</button></div></div>';
}

function render() {
  renderStats();
  const h = T.hand;
  const el = $('#trTable');
  if (!h) { el.innerHTML = '<p class="hint">Bấm <b>Ván mới</b> để bắt đầu.</p>'; return; }
  const H = h.file.header;
  const nd = H.nodes[h.k];
  const sc = T.index.scenario;
  const heroCi = h.hands[h.heroP].combo[h.idx[h.heroP]];
  const inv = h.end ? h.end.inv : nd.inv;
  const pot = sc.pot + inv[0] + inv[1];
  const stacks = [0, 1].map((p) => sc.stack - inv[p]);
  let html = `<div class="tr-head"><div class="tr-board">${h.board.map((c) => cardHTML(c, h.perm)).join('')}</div>`
    + `<div class="tr-pot">Pot <b>${fmt(pot)}</b> bb</div></div>`
    + `<div class="tr-seats">${[0, 1].map((p) => `<div class="tr-seat ${p === h.heroP ? 'hero' : ''} ${!h.end && nd.player === p ? 'turn' : ''}">`
      + `<b>${seat(p)}</b> <small>${p ? 'IP' : 'OOP'}${p === h.heroP ? ' · bạn' : ''}</small><span>stack ${fmt(stacks[p])} · đã cược ${fmt(inv[p])}</span></div>`).join('')}</div>`
    + `<div class="tr-hero">Tay của bạn: ${[COMBO_CARDS[heroCi * 2], COMBO_CARDS[heroCi * 2 + 1]].map((c) => cardHTML(c, h.perm)).join('')}</div>`
    + `<div class="tr-log">${h.log.length ? logHTML(h) : '<small>Chưa ai hành động.</small>'}</div>`;
  const colors = T.ctx.actionColors(nd.actions);
  if (h.end) html += endHTML(h);
  else if (h.pending) html += feedbackHTML(h.pending, T.ctx.actionColors(h.pending.actions));
  else {
    html += `<div class="tr-acts"><span>${seat(h.heroP)} (bạn) hành động:</span>`
      + nd.actions.map((a, j) => `<button type="button" class="act" style="--c:${colors[j]}" data-a="${j}">${actionLabel(a)}</button>`).join('')
      + '</div>';
  }
  el.innerHTML = html;
  $$('.tr-acts button', el).forEach((b) => b.addEventListener('click', () => choose(+b.dataset.a)));
  const nx = $('#trNext', el);
  if (nx) { nx.addEventListener('click', next); nx.focus(); }
  const ag = $('#trAgain', el);
  if (ag) { ag.addEventListener('click', deal); ag.focus(); }
  const rv = $('#trReview', el);
  if (rv) rv.addEventListener('click', () => T.ctx.openInLibrary(T.scIdx, h.code, h.path));
}

// ---------------------------------------------------------------- init
export function initTrainer(ctx) {
  T.ctx = ctx;
  T.stats = loadStats();
  let ready = null;
  const ensure = async () => {
    if (!ready) {
      ready = (async () => {
        const m = await ctx.getManifest();
        $('#trScenario').innerHTML = m.scenarios.map((s, i) => `<option value="${i}">${s.name.replace(/[<&>]/g, '')}</option>`).join('');
        await loadScenario(0);
      })();
      ready.catch(() => { ready = null; });
    }
    return ready;
  };
  $('#trScenario').addEventListener('change', (e) => {
    loadScenario(+e.target.value).then(() => { T.hand = null; render(); }).catch((err) => setStatus(err.message, true));
  });
  $('#trNew').addEventListener('click', () => ensure().then(deal).catch((err) => setStatus(err.message, true)));
  $('#trReset').addEventListener('click', () => {
    T.stats = { hands: 0, decisions: 0, good: 0, ok: 0, bad: 0, evLoss: 0, potLoss: 0 };
    saveStats();
    renderStats();
  });
  document.addEventListener('keydown', (e) => {
    if ($('#trainer').hidden || e.target.closest('input, select, textarea')) return;
    const h = T.hand;
    if (!h) return;
    if ((e.key === 'Enter' || e.key === ' ') && (h.pending || h.end)) return; // focused button handles it
    const num = +e.key;
    if (num >= 1 && !h.pending && !h.end) {
      const b = $$('.tr-acts button')[num - 1];
      if (b) { e.preventDefault(); b.click(); }
    }
  });
  render();
  return { show: () => ensure().catch((err) => setStatus(err.message, true)) };
}
