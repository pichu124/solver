// Spot picker shared by the library and the preflop range tab: stack depth and pot type
// as two button rows, then one row per first raiser with a button per opponent.
import { scenarioSpot, POSITIONS } from './scenarios.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const KIND_LABEL = { srp: 'SRP', '3bet': '3-bet', sqz: 'Squeeze', '4bet': '4-bet', c4b: 'Cold 4-bet', limp: 'Limp' };
export const KIND_HINT = {
  srp: 'Hàng: người mở raise · nút: người call',
  '3bet': 'Hàng: người mở raise · nút: người 3-bet (người mở call)',
  sqz: 'Hàng: người mở raise (có người call) · nút: người squeeze (người mở call)',
  '4bet': 'Hàng: người mở raise rồi 4-bet · nút: người 3-bet và call 4-bet',
  c4b: 'Hàng: người 3-bet (người mở fold) · nút: người cold 4-bet (người 3-bet call)',
  limp: 'SB limp · nút: BB check hoặc BB raise (SB call)',
};

/** Picker fields of a scenario id: pot type group, stack depth, multi-size flag, row and button. */
export function spotOf(id) {
  const p = id.split('-');
  const k = p[0];
  const s = scenarioSpot(id);
  let row = s.opener, btn = s.other;
  if (k === 'limp') { row = 'SB'; btn = 'BB check'; }
  if (k === 'iso') { row = 'SB'; btn = 'BB raise'; }
  return { id, g: k === 'iso' ? 'limp' : k, depth: p[3] || '100', sz: p[4] === 'sz', row, btn };
}

/** The id of the first spot in `spots` matching `pred`, trying the `prefer` tests in order. */
function pickSpot(spots, pred, ...prefer) {
  const cands = spots.filter(pred);
  for (const f of prefer) { const m = cands.find(f); if (m) return m.id; }
  return cands.length ? cands[0].id : null;
}

/**
 * Picker HTML for `spots` (from spotOf) with `cur` selected. Every enabled button carries
 * data-id, the spot it switches to; the caller handles the clicks. With `sizes` false the
 * multi-size variants are left out and no "Size flop" row is drawn.
 */
export function pickerHtml(spots, cur, { sizes = true, name = '' } = {}) {
  if (!sizes) spots = spots.filter((x) => !x.sz);
  const pick = (...a) => pickSpot(spots, ...a);
  const same = (a, b) => a.row === b.row && a.btn === b.btn;
  const btn = (id, label, on, title = '') => `<button type="button" data-id="${esc(id || '')}" class="${on ? 'on' : ''}"${id ? '' : ' disabled'}${title ? ` title="${esc(title)}"` : ''}>${label}</button>`;
  const depths = [...new Set(spots.map((x) => x.depth))].sort((a, b) => b - a);
  const depthBtns = depths.map((d) => btn(
    pick((x) => x.depth === d, (x) => x.g === cur.g && same(x, cur) && x.sz === cur.sz, (x) => x.g === cur.g && same(x, cur), (x) => x.g === cur.g && !x.sz, (x) => !x.sz),
    `${d}bb`, d === cur.depth)).join('');
  const kinds = ['srp', '3bet', 'sqz', '4bet', 'c4b', 'limp'].filter((g) => spots.some((x) => x.g === g && x.depth === cur.depth));
  const kindBtns = kinds.map((g) => btn(
    pick((x) => x.g === g && x.depth === cur.depth, (x) => same(x, cur) && !x.sz, (x) => x.row === cur.row && !x.sz, (x) => !x.sz),
    KIND_LABEL[g], g === cur.g)).join('');
  const mates = spots.filter((x) => x.g === cur.g && x.depth === cur.depth && !x.sz);
  const rows = POSITIONS.filter((r) => mates.some((x) => x.row === r)).map((r) => {
    const bs = mates.filter((x) => x.row === r).map((x) => {
      const id = cur.sz ? pick((y) => y.g === x.g && y.depth === x.depth && same(y, x), (y) => y.sz) : x.id;
      return btn(id, esc(x.btn), same(x, cur));
    }).join('');
    return `<div class="pk-row"><span class="pk-lbl">${cur.g === 'limp' ? 'SB limp' : cur.g === 'c4b' ? `${r} 3-bet` : `${r} mở`}</span><span class="seg">${bs}</span></div>`;
  }).join('');
  const other = sizes && pick((x) => x.g === cur.g && x.depth === cur.depth && same(x, cur) && x.sz !== cur.sz);
  const variant = other || (sizes && cur.sz)
    ? `<div class="pk-line"><span class="pk-lbl">Size flop</span><span class="seg">${btn(cur.sz ? other : cur.id, 'Chuẩn', !cur.sz)}${btn(cur.sz ? cur.id : other, 'Nhiều size', cur.sz)}</span></div>`
    : '';
  return `<div class="pk-line"><span class="seg">${depthBtns}</span><span class="seg">${kindBtns}</span></div>`
    + `<div class="pk-hint">${KIND_HINT[cur.g]}</div><div class="pk-rows">${rows}</div>${variant}`
    + (name ? `<div class="pk-name">${esc(name)}</div>` : '');
}
