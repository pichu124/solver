// Training mode: play a library spot against the solver's strategy, flop to river.
// A random flop (weighted by how often its texture occurs) and two hands drawn from the
// scenario's ranges are dealt. The flop is played from the library; when the flop is
// over, a real turn card is dealt and the turn + river subgame is solved in a worker
// from the two ranges at that point, and play goes on to the river. The villain plays
// its GTO mix; every hero decision is graded by the EV it gives up against the best
// action for that exact hand.
import { RANKS, SUITS, NUM_COMBOS, COMBO_CARDS, CATEGORY_NAMES, evaluate, categoryOf } from './cards.js';
import { actionLabel, STREET_NAMES } from './tree.js';
import { decodeFlopHeader, decodeFlopNode } from './libformat.js';
import { texture } from './flops.js';
import { cfgFromJSON } from './storage.js';
import { libIndexUrl, libBaseUrl } from './libpath.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const pct = (x, d = 0) => (Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '–');
const STATS_KEY = 'gto-trainer-stats-v1';
const SUB_RUN = { maxIterations: 400, targetPct: 0.5, checkEvery: 10 };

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

const holeCards = (h, p) => { const ci = h.hands[p].combo[h.idx[p]]; return [COMBO_CARDS[ci * 2], COMBO_CARDS[ci * 2 + 1]]; };
const heroCombo = (h, p) => h.hands[p].combo[h.idx[p]];

/** A random card not on the board and not in either player's hand. */
function dealCard(h) {
  const dead = new Set([...h.board, ...holeCards(h, 0), ...holeCards(h, 1)]);
  const deck = [];
  for (let c = 0; c < 52; c++) if (!dead.has(c)) deck.push(c);
  return deck[Math.floor(Math.random() * deck.length)];
}

// ---------------------------------------------------------------- scenario
async function loadScenario(i) {
  const m = await T.ctx.getManifest();
  const entry = m.scenarios[i];
  T.scIdx = i;
  T.base = libBaseUrl(entry);
  T.index = await T.ctx.fetchJSON(libIndexUrl(entry));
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
function dropHand() {
  const h = T.hand;
  if (h && h.sub && h.sub.worker) h.sub.worker.terminate();
  T.hand = null;
}

async function deal() {
  const btn = $('#trNew');
  btn.disabled = true;
  try {
    const filter = $('#trTex').value;
    const flops = T.index.flops;
    const w = flops.map((f, k) => (textureOk(f, filter) ? T.weights[k] : 0));
    if (!w.some((x) => x > 0)) throw new Error('Không có flop nào khớp bộ lọc.');
    const f = flops[pick(w)];
    setStatus('Đang chia bài…');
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
    dropHand();
    T.hand = {
      code: f.code, file, flop: board.slice(), board: board.slice(), hands, heroP,
      idx: heroP === 0 ? [hi, vi] : [vi, hi],
      perm: shuffle([0, 1, 2, 3]),
      k: 0, path: [], log: [], decisions: [], pending: null, end: null,
      flopEnd: null, // { inv } once the flop is over
      sub: null, // turn + river subgame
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

/** The decision in front of the actor now: one shape for library and subgame nodes. */
function current(h) {
  if (h.sub) {
    const n = h.sub.node;
    if (!n || n.type !== 'action') return null;
    return { player: n.player, actions: n.actions, strategy: n.strategy, actionEv: n.actionEv,
      n: h.sub.n[n.player], i: h.sub.idx[n.player], pot: n.pot, street: n.street };
  }
  const nd = h.file.header.nodes[h.k];
  const d = decoded(h.k);
  return { player: nd.player, actions: nd.actions, strategy: d.strategy, actionEv: d.actionEv,
    n: h.hands[nd.player].combo.length, i: h.idx[nd.player], pot: nd.pot, street: 0 };
}

/** Plays villain moves on the flop until it is the hero's turn or the flop is over. */
function advance() {
  const h = T.hand;
  if (h.sub) { advanceSub(h); return; }
  while (!h.end && !h.flopEnd) {
    const d = current(h);
    if (d.player === h.heroP) break;
    step(pick(d.actions.map((_, j) => d.strategy[j * d.n + d.i])));
  }
  if (h.flopEnd && !h.end) { startTurn(h); return; }
  render();
}

function step(a) {
  const h = T.hand;
  if (h.sub) {
    const n = h.sub.node;
    h.log.push({ p: n.player, a: n.actions[a] });
    h.sub.path.push(a);
    h.sub.node = null;
    return;
  }
  const nd = h.file.header.nodes[h.k];
  h.log.push({ p: nd.player, a: nd.actions[a] });
  h.path.push(a);
  const kid = nd.kids[a];
  if (kid.k === 'n') { h.k = kid.i; return; }
  const inv = nd.inv.slice();
  inv[nd.player] += nd.actions[a].add;
  if (kid.k === 'f') h.end = { kind: 'f', winner: kid.w, inv, pot: T.index.scenario.pot + inv[0] + inv[1] };
  else h.flopEnd = { inv };
}

function choose(a) {
  const h = T.hand;
  if (h.pending || h.end) return;
  const d = current(h);
  if (!d || d.player !== h.heroP) return;
  const freq = d.actions.map((_, j) => d.strategy[j * d.n + d.i]);
  const ev = d.actions.map((_, j) => d.actionEv[j * d.n + d.i]);
  // Ignore EVs of actions the solver never takes with this hand: they are poorly converged.
  const best = Math.max(...ev.filter((v, j) => Number.isFinite(v) && freq[j] > 0.005));
  const loss = Number.isFinite(ev[a]) && Number.isFinite(best) ? Math.max(0, best - ev[a]) : 0;
  const potShare = loss / d.pot;
  const grade = GRADES.find((g) => potShare <= g.max);
  const rec = { a, freq, ev, loss, potShare, grade: grade.key, pot: d.pot, actions: d.actions, street: d.street };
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
  if (h.sub) render(); // the subgame answers asynchronously: clear the feedback now
  advance();
}

// ---------------------------------------------------------------- turn + river
/**
 * Range weights at the end of the flop line. A step that would leave a range almost
 * empty (an action the solver hardly ever takes) keeps the range as it was, so the
 * subgame stays meaningful after an off-strategy hero choice.
 */
function flopRanges(h) {
  const H = h.file.header;
  const reach = h.hands.map((x) => Float64Array.from(x.w));
  let k = 0;
  for (const a of h.path) {
    const nd = H.nodes[k], d = decoded(k), r = reach[nd.player], n = r.length;
    let before = 0, after = 0;
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) { before += r[i]; next[i] = r[i] * d.strategy[a * n + i]; after += next[i]; }
    if (after > 1e-3 * before) reach[nd.player] = next;
    const kid = nd.kids[a];
    if (kid.k !== 'n') break;
    k = kid.i;
  }
  return [0, 1].map((p) => {
    const w = new Float32Array(NUM_COMBOS);
    h.hands[p].combo.forEach((ci, j) => { w[ci] = reach[p][j]; });
    const mine = heroCombo(h, p); // the real hands must be in the subgame
    if (!(w[mine] > 1e-5)) w[mine] = 1e-5;
    return w;
  });
}

function startTurn(h) {
  const sc = T.index.scenario;
  const inv = h.flopEnd.inv;
  const turn = dealCard(h);
  h.board.push(turn);
  h.log.push({ street: 1, c: turn });
  const pot = sc.pot + inv[0] + inv[1];
  const stack = sc.stack - Math.max(inv[0], inv[1]);
  if (stack <= 0.01) { // all-in on the flop: run it out
    const river = dealCard(h);
    h.board.push(river);
    h.log.push({ street: 2, c: river });
    h.end = { kind: 's', pot };
    render();
    return;
  }
  const cfg = { ...cfgFromJSON(sc.cfg), board: h.board.slice(), ranges: flopRanges(h), startingPot: pot, effectiveStack: stack };
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const sub = { worker, path: [], node: null, idx: null, n: null, seq: 0, pending: new Map(), solving: true, progress: '', start: performance.now() };
  h.sub = sub;
  worker.onmessage = (e) => onSubMessage(h, e.data);
  worker.onerror = (e) => fail(h, e.message || 'Lỗi worker');
  worker.postMessage({ type: 'build', cfg, meta: { key: 'trainer', ui: null } });
  render();
}

function fail(h, msg) {
  if (T.hand !== h) return;
  setStatus(`Không giải được turn/river: ${msg}`, true);
  h.end = { kind: 'err', pot: NaN };
  render();
}

function onSubMessage(h, m) {
  if (T.hand !== h) return;
  const sub = h.sub;
  if (m.type === 'built') {
    sub.n = m.hands.map((x) => x.combo.length);
    sub.idx = [0, 1].map((p) => m.hands[p].combo.indexOf(heroCombo(h, p)));
    if (sub.idx.includes(-1)) { fail(h, 'tay bài không có trong range'); return; }
    sub.worker.postMessage({ type: 'run', ...SUB_RUN });
  } else if (m.type === 'progress') {
    const ex = m.exploitability ? ` · exploitability ${m.exploitability.pct.toFixed(2)}% pot` : '';
    sub.progress = `vòng ${m.iteration}${ex}`;
    const el = $('#trSolving');
    if (el) el.textContent = sub.progress;
  } else if (m.type === 'done') {
    sub.solving = false;
    sub.result = m;
    advanceSub(h);
  } else if (m.type === 'node') {
    const pend = sub.pending.get(m.id);
    if (pend) { sub.pending.delete(m.id); pend.resolve(m.node); }
  } else if (m.type === 'error') {
    const pend = m.id != null && sub.pending.get(m.id);
    if (pend) { sub.pending.delete(m.id); pend.reject(new Error(m.message)); } else fail(h, m.message);
  }
}

function subQuery(sub, path) {
  const id = ++sub.seq;
  return new Promise((resolve, reject) => {
    sub.pending.set(id, { resolve, reject });
    sub.worker.postMessage({ type: 'query', path, id });
  });
}

/** Plays villain moves and deals the river until the hero acts or the hand ends. */
async function advanceSub(h) {
  const sub = h.sub;
  try {
    for (;;) {
      const n = await subQuery(sub, sub.path);
      if (T.hand !== h) return;
      sub.node = n;
      if (n.type === 'action') {
        if (n.player === h.heroP) break;
        const vn = sub.n[n.player], vi = sub.idx[n.player];
        step(pick(n.actions.map((_, j) => n.strategy[j * vn + vi])));
      } else if (n.type === 'chance') {
        const c = dealCard(h);
        h.board.push(c);
        h.log.push({ street: 2, c });
        sub.path.push(c);
      } else {
        h.end = n.type === 'fold' ? { kind: 'f', winner: n.winner, pot: n.pot } : { kind: 's', pot: n.pot };
        break;
      }
    }
  } catch (err) {
    fail(h, err.message);
    return;
  }
  render();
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
  const parts = [`<b class="st">${STREET_NAMES[0]}</b>`];
  for (const e of h.log) {
    if (e.street) parts.push(`<b class="st">${STREET_NAMES[e.street]}</b>${cardHTML(e.c, h.perm).replace('class="card', 'class="card mini')}`);
    else parts.push(`<span class="${e.p === h.heroP ? 'me' : ''}">${seat(e.p)} ${actionLabel(e.a)}</span>`);
  }
  return parts.join(' ');
}

function feedbackHTML(rec, colors) {
  const g = GRADES.find((x) => x.key === rec.grade);
  const used = (j) => rec.freq[j] > 0.005 && Number.isFinite(rec.ev[j]);
  const best = Math.max(...rec.ev.filter((v, i) => used(i)));
  const rows = rec.actions.map((a, j) => {
    const isBest = used(j) && rec.ev[j] >= best - 1e-9;
    return `<tr class="${j === rec.a ? 'mine' : ''}"><td><i class="sw" style="background:${colors[j]}"></i>${actionLabel(a)}${j === rec.a ? ' <small>(bạn chọn)</small>' : ''}</td>`
      + `<td class="num">${pct(rec.freq[j])}</td><td class="fbar"><span style="width:${(rec.freq[j] * 100).toFixed(1)}%;background:${colors[j]}"></span></td>`
      + `<td class="num">${used(j) ? fmt(rec.ev[j]) : '<small>–</small>'}${isBest ? ' ★' : ''}</td></tr>`;
  }).join('');
  const lossTxt = rec.loss > 0.0005 ? `mất ${fmt(rec.loss)} bb (${pct(rec.potShare, 1)} pot) so với lựa chọn tốt nhất` : 'không mất EV';
  const src = rec.street === 0 ? 'thư viện (TexasSolver)' : 'lời giải nhanh trong trình duyệt';
  return `<div class="tr-fb g-${g.key}"><div class="tr-grade">${g.label}<small>${STREET_NAMES[rec.street]} · ${lossTxt}</small></div>`
    + `<table class="tr-tab"><tr><th>Hành động</th><th class="num">GTO</th><th></th><th class="num">EV (bb)</th></tr>${rows}</table>`
    + `<p class="hint">Tần suất GTO là chiến lược cho đúng tay bài này, theo ${src}. EV chỉ tính cho các hành động solver có dùng `
    + '(★ = cao nhất); hành động có tần suất trộn (vd 50/50) thì EV gần như bằng nhau.</p>'
    + '<button type="button" class="btn primary" id="trNext">Tiếp tục</button></div>';
}

function handName(cards) {
  return CATEGORY_NAMES[categoryOf(evaluate(cards))];
}

function endHTML(h) {
  const e = h.end;
  const hero = holeCards(h, h.heroP), vil = holeCards(h, 1 - h.heroP);
  let msg;
  if (e.kind === 'err') msg = 'Ván dừng lại vì không giải được turn/river.';
  else if (e.kind === 'f') {
    const w = e.winner;
    msg = `${seat(1 - w)} fold. ${w === h.heroP ? '<b>Bạn thắng</b>' : `<b>${seat(w)} thắng</b>`} pot ${fmt(e.pot)} bb.`;
  } else {
    const s1 = evaluate([...h.board, ...hero]), s2 = evaluate([...h.board, ...vil]);
    const res = s1 > s2 ? '<b>Bạn thắng</b>' : s1 < s2 ? `<b>${seat(1 - h.heroP)} thắng</b>` : '<b>Chia pot</b>';
    msg = `Showdown, pot ${fmt(e.pot)} bb: ${res}. Bạn: ${handName([...h.board, ...hero])} · đối thủ: ${handName([...h.board, ...vil])}.`;
  }
  const loss = h.decisions.reduce((s, r) => s + r.loss, 0);
  const good = h.decisions.filter((r) => r.grade === 'good').length;
  const byStreet = [0, 1, 2].map((st) => h.decisions.filter((r) => r.street === st))
    .map((list, st) => (list.length ? `${STREET_NAMES[st]} ${list.length} (mất ${fmt(list.reduce((s, r) => s + r.loss, 0))} bb)` : ''))
    .filter(Boolean).join(' · ');
  return `<div class="tr-end"><p class="msg">${msg}</p><p>Tay đối thủ (${seat(1 - h.heroP)}): ${vil.map((c) => cardHTML(c, h.perm)).join('')}</p>`
    + `<p>Ván này: ${h.decisions.length} quyết định, ${good} chuẩn GTO, tổng mất ${fmt(loss)} bb${byStreet ? ` · ${byStreet}` : ''}.</p>`
    + '<div class="row"><button type="button" class="btn primary" id="trAgain">Ván mới</button>'
    + '<button type="button" class="btn" id="trReview">Xem flop này trong thư viện</button></div></div>';
}

/** Pot and stacks now (bb). */
function potState(h) {
  const sc = T.index.scenario;
  if (h.sub) {
    const n = h.sub.node;
    if (n && n.inv) h.sub.last = { pot: n.pot, stacks: n.stacks };
    if (h.sub.last) return h.sub.last;
  }
  const inv = h.flopEnd ? h.flopEnd.inv : h.end && h.end.inv ? h.end.inv : h.file.header.nodes[h.k].inv;
  return { pot: sc.pot + inv[0] + inv[1], stacks: inv.map((x) => sc.stack - x) };
}

function render() {
  renderStats();
  const h = T.hand;
  const el = $('#trTable');
  if (!h) { el.innerHTML = '<p class="hint">Bấm <b>Ván mới</b> để bắt đầu.</p>'; return; }
  const d = !h.end && !h.pending ? current(h) : null;
  const { pot, stacks } = potState(h);
  const toAct = d ? d.player : -1;
  let html = `<div class="tr-head"><div class="tr-board">${h.board.map((c) => cardHTML(c, h.perm)).join('')}</div>`
    + `<div class="tr-pot">Pot <b>${fmt(pot)}</b> bb</div></div>`
    + `<div class="tr-seats">${[0, 1].map((p) => `<div class="tr-seat ${p === h.heroP ? 'hero' : ''} ${toAct === p ? 'turn' : ''}">`
      + `<b>${seat(p)}</b> <small>${p ? 'IP' : 'OOP'}${p === h.heroP ? ' · bạn' : ''}</small><span>stack ${fmt(stacks[p])}</span></div>`).join('')}</div>`
    + `<div class="tr-hero">Tay của bạn: ${holeCards(h, h.heroP).map((c) => cardHTML(c, h.perm)).join('')}</div>`
    + `<div class="tr-log">${logHTML(h)}</div>`;
  if (h.end) html += endHTML(h);
  else if (h.pending) html += feedbackHTML(h.pending, T.ctx.actionColors(h.pending.actions));
  else if (h.sub && !h.sub.solving && (!h.sub.node || h.sub.node.type !== 'action')) {
    html += '<div class="tr-acts"><span>…</span></div>';
  } else if (h.sub && h.sub.solving) {
    const turn = h.board[3];
    html += `<div class="tr-acts"><span>Đang giải turn ${cardHTML(turn, h.perm).replace('class="card', 'class="card mini')} + river từ range hai bên… `
      + `<small id="trSolving">${h.sub.progress}</small></span></div>`;
  } else if (d && d.player === h.heroP) {
    const colors = T.ctx.actionColors(d.actions);
    html += `<div class="tr-acts"><span>${STREET_NAMES[d.street]} · ${seat(h.heroP)} (bạn) hành động:</span>`
      + d.actions.map((a, j) => `<button type="button" class="act" style="--c:${colors[j]}" data-a="${j}">${actionLabel(a)}</button>`).join('')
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
    loadScenario(+e.target.value).then(() => { dropHand(); render(); }).catch((err) => setStatus(err.message, true));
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
