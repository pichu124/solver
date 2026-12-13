// File format of a solved three-handed flop (multiway library, see js/mwbuild.js).
//
//   "MW3F" | u32 version | u32 header length | header JSON | body
//
// header = { scenario, code, board, iter, expl, ev:[3], labels:[3], hands:[n0,n1,n2],
//            pot, stack, evScale, nodes:[{ path, player, actions, inv, pot, kids, freq,
//            combos:[3], ev:[3], cnt }] }
// body:
//   for each player: combo indices (i16 x n), starting weights (u8, weight * 255)
//   for each node (first street only, breadth-first):
//     a bitmask of the acting player's hands still in range there (n bits);
//     for each of those cnt hands, the probability of every action but the last
//     (u8, in steps of 1/QSTEPS; the last action gets the rest);
//     for each of those hands its EV (i16, chips * evScale), all low bytes then all high
//     bytes (deflate packs the two planes better).
// Precision is set for display (1% steps, evScale 20 = 0.05 bb): it keeps a flop near
// 25 KB compressed.
// Hands that no longer reach a node (relative reach under REACH_MIN) are left out: they
// read as out of range, with probability 0 for every action. Files are stored
// deflate-raw compressed (.mw).

export const MW_VERSION = 1;
const MAGIC = [0x4d, 0x57, 0x33, 0x46]; // MW3F
export const REACH_MIN = 1e-3;
const QSTEPS = 100;

export function encodeMw(header, players, nodes) {
  const parts = [];
  let size = 0;
  const push = (u8) => { parts.push(u8); size += u8.length; };
  for (const pl of players) {
    const n = pl.combo.length;
    const b = new Uint8Array(n * 3);
    const dv = new DataView(b.buffer);
    for (let i = 0; i < n; i++) {
      dv.setInt16(i * 2, pl.combo[i], true);
      b[n * 2 + i] = Math.max(1, Math.min(255, Math.round(pl.w[i] * 255)));
    }
    push(b);
  }
  header.nodes.forEach((nd, k) => {
    const d = nodes[k];
    const n = d.inRange.length, nA = nd.actions.length;
    const idx = [];
    for (let i = 0; i < n; i++) if (d.inRange[i]) idx.push(i);
    nd.cnt = idx.length;
    const mask = new Uint8Array((n + 7) >> 3);
    for (const i of idx) mask[i >> 3] |= 1 << (i & 7);
    push(mask);
    const st = new Uint8Array(idx.length * (nA - 1));
    let o = 0;
    for (const i of idx) {
      let used = 0;
      for (let a = 0; a < nA - 1; a++) {
        const q = Math.min(QSTEPS - used, Math.max(0, Math.round(d.strategy[a * n + i] * QSTEPS)));
        st[o++] = q;
        used += q;
      }
    }
    push(st);
    const ev = new Uint8Array(idx.length * 2);
    idx.forEach((i, j) => {
      const v = Math.round(d.ev[i] * header.evScale);
      const u = (Number.isFinite(v) ? Math.max(-32767, Math.min(32767, v)) : -32768) & 0xffff;
      ev[j] = u & 255;
      ev[idx.length + j] = u >> 8;
    });
    push(ev);
  });
  const hb = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(12 + hb.length + size);
  out.set(MAGIC, 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(4, MW_VERSION, true);
  dv.setUint32(8, hb.length, true);
  out.set(hb, 12);
  let o = 12 + hb.length;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Parse a (decompressed) file: header, players' hands and the offset of every node. */
export function decodeMw(bytes) {
  if (bytes.length < 12 || MAGIC.some((m, i) => bytes[i] !== m)) throw new Error('File pot 3 người không hợp lệ');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== MW_VERSION) throw new Error(`Phiên bản file không hỗ trợ: ${version}`);
  const len = dv.getUint32(8, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + len)));
  let o = 12 + len;
  const players = header.hands.map((n) => {
    const combo = new Int16Array(n), w = new Float32Array(n);
    for (let i = 0; i < n; i++) combo[i] = dv.getInt16(o + i * 2, true);
    for (let i = 0; i < n; i++) w[i] = bytes[o + n * 2 + i] / 255;
    o += n * 3;
    return { combo, w };
  });
  const offs = header.nodes.map((nd) => {
    const n = header.hands[nd.player], at = o;
    o += ((n + 7) >> 3) + nd.cnt * (nd.actions.length - 1) + nd.cnt * 2;
    return at;
  });
  return { header, players, offs, bytes, dv };
}

/** Node k: inRange (0/1 per hand), strategy (nA x n, action-major), ev (NaN out of range). */
export function decodeMwNode(file, k) {
  const { header, offs, bytes } = file;
  const nd = header.nodes[k];
  const n = header.hands[nd.player], nA = nd.actions.length;
  let o = offs[k];
  const inRange = new Uint8Array(n);
  for (let i = 0; i < n; i++) inRange[i] = (bytes[o + (i >> 3)] >> (i & 7)) & 1;
  o += (n + 7) >> 3;
  const strategy = new Float32Array(nA * n), ev = new Float32Array(n).fill(NaN);
  const idx = [];
  for (let i = 0; i < n; i++) if (inRange[i]) idx.push(i);
  for (const i of idx) {
    let used = 0;
    for (let a = 0; a < nA - 1; a++) { const q = bytes[o++]; strategy[a * n + i] = q / QSTEPS; used += q; }
    strategy[(nA - 1) * n + i] = (QSTEPS - used) / QSTEPS;
  }
  const m = idx.length;
  idx.forEach((i, j) => {
    const u = bytes[o + j] | (bytes[o + m + j] << 8);
    const v = u >= 32768 ? u - 65536 : u;
    ev[i] = v === -32768 ? NaN : v / header.evScale;
  });
  return { inRange, strategy, ev };
}
