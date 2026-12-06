// Pre-solved library: one file per flop holding every decision on the flop street.
// "GTFL" | u32 version | u32 header length | header JSON | node data
// Per node, at header.nodes[i].off:
//   strategy  u8  [nA * nActor]   round(p * 255)
//   ev        i16 [n0] then [n1]  EV (share of current pot) * evScale; -32768 = n/a
//   equity    u8  [n0] then [n1]  round(eq * 250); 255 = n/a
//   actionEv  i16 [nA * nActor]   EV of each action for the acting player * evScale

export const LIB_VERSION = 1;
const MAGIC = [0x47, 0x54, 0x46, 0x4c]; // "GTFL"

function nodeBytes(nA, nActor, n0, n1) {
  return nA * nActor + 2 * (n0 + n1) + (n0 + n1) + 2 * nA * nActor;
}

/**
 * header: { board, hands:[n0,n1], evScale, nodes:[{path, player, actions, inv, pot, stacks, summary, kids}], ... }
 * data: per node { strategy, ev:[a0,a1], eq:[a0,a1], actionEv } (Float32Arrays)
 */
export function encodeFlopFile(header, data) {
  const [n0, n1] = header.hands;
  const scale = header.evScale;
  let size = 0;
  header.nodes.forEach((nd) => {
    nd.off = size;
    size += nodeBytes(nd.actions.length, header.hands[nd.player], n0, n1);
  });
  const json = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(12 + json.length + size);
  out.set(MAGIC, 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(4, LIB_VERSION, true);
  dv.setUint32(8, json.length, true);
  out.set(json, 12);
  const base = 12 + json.length;
  const i16 = (o, x) => {
    const v = Number.isFinite(x) ? Math.max(-32767, Math.min(32767, Math.round(x * scale))) : -32768;
    dv.setInt16(o, v, true);
  };
  header.nodes.forEach((nd, k) => {
    const d = data[k];
    let o = base + nd.off;
    for (let i = 0; i < d.strategy.length; i++) out[o++] = Math.round(d.strategy[i] * 255);
    for (const p of [0, 1]) for (let i = 0; i < d.ev[p].length; i++) { i16(o, d.ev[p][i]); o += 2; }
    for (const p of [0, 1]) {
      for (let i = 0; i < d.eq[p].length; i++) {
        const e = d.eq[p][i];
        out[o++] = Number.isFinite(e) ? Math.round(Math.max(0, Math.min(1, e)) * 250) : 255;
      }
    }
    for (let i = 0; i < d.actionEv.length; i++) { i16(o, d.actionEv[i]); o += 2; }
  });
  return out;
}

export function decodeFlopHeader(bytes) {
  if (bytes.length < 12 || MAGIC.some((m, i) => bytes[i] !== m)) throw new Error('File thư viện không hợp lệ');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== LIB_VERSION) throw new Error(`Phiên bản thư viện không hỗ trợ: ${version}`);
  const len = dv.getUint32(8, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + len)));
  return { header, base: 12 + len, dv };
}

/** Decode node k of a flop file into Float32Arrays. */
export function decodeFlopNode(file, k) {
  const { header, base, dv } = file;
  const nd = header.nodes[k];
  const [n0, n1] = header.hands;
  const nA = nd.actions.length, nAct = header.hands[nd.player];
  const scale = header.evScale;
  let o = base + nd.off;
  const strategy = new Float32Array(nA * nAct);
  for (let i = 0; i < strategy.length; i++) strategy[i] = dv.getUint8(o++);
  // Normalize per hand (quantization keeps sums near 255).
  for (let i = 0; i < nAct; i++) {
    let s = 0;
    for (let a = 0; a < nA; a++) s += strategy[a * nAct + i];
    for (let a = 0; a < nA; a++) strategy[a * nAct + i] = s > 0 ? strategy[a * nAct + i] / s : 1 / nA;
  }
  const rd16 = () => { const v = dv.getInt16(o, true); o += 2; return v === -32768 ? NaN : v / scale; };
  const ev = [new Float32Array(n0), new Float32Array(n1)];
  for (const p of [0, 1]) for (let i = 0; i < ev[p].length; i++) ev[p][i] = rd16();
  const eq = [new Float32Array(n0), new Float32Array(n1)];
  for (const p of [0, 1]) {
    for (let i = 0; i < eq[p].length; i++) { const b = dv.getUint8(o++); eq[p][i] = b === 255 ? NaN : b / 250; }
  }
  const actionEv = new Float32Array(nA * nAct);
  for (let i = 0; i < actionEv.length; i++) actionEv[i] = rd16();
  return { strategy, ev, eq, actionEv };
}

// Transport form for hosting (web-export.mjs): the header region stays as is, then
// every u8 field of every node, then the i16 fields as per-array deltas split into
// a low-byte plane and a high-byte plane. The result is deflate-raw compressed,
// which shrinks a flop file to roughly 40% (plain deflate gets about 49%).
function nodeLayout(header) {
  const [n0, n1] = header.hands;
  return header.nodes.map((nd) => {
    const nSA = nd.actions.length * header.hands[nd.player];
    return { off: nd.off, nSA, nH: n0 + n1 };
  });
}

function countI16(layout) {
  return layout.reduce((s, l) => s + l.nH + l.nSA, 0);
}

export function flopToTransport(bytes) {
  const { header, base, dv } = decodeFlopHeader(bytes);
  const layout = nodeLayout(header);
  const nI = countI16(layout);
  const nU = bytes.length - base - 2 * nI;
  const out = new Uint8Array(bytes.length);
  out.set(bytes.subarray(0, base), 0);
  let u = base, lo = base + nU, hi = base + nU + nI;
  const i16s = (o, n) => {
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const v = dv.getInt16(o + 2 * i, true);
      const d = (v - prev) & 0xffff;
      out[lo++] = d & 255; out[hi++] = d >> 8;
      prev = v;
    }
    return o + 2 * n;
  };
  for (const l of layout) {
    let o = base + l.off;
    out.set(bytes.subarray(o, o + l.nSA), u); u += l.nSA; o += l.nSA;
    o = i16s(o, l.nH);
    out.set(bytes.subarray(o, o + l.nH), u); u += l.nH; o += l.nH;
    i16s(o, l.nSA);
  }
  return out;
}

export function flopFromTransport(t) {
  const { header, base } = decodeFlopHeader(t);
  const layout = nodeLayout(header);
  const nI = countI16(layout);
  const nU = t.length - base - 2 * nI;
  const out = new Uint8Array(t.length);
  const dv = new DataView(out.buffer);
  out.set(t.subarray(0, base), 0);
  let u = base, lo = base + nU, hi = base + nU + nI;
  const i16s = (o, n) => {
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const v = (prev + (t[lo++] | (t[hi++] << 8))) & 0xffff;
      dv.setUint16(o + 2 * i, v, true);
      prev = v;
    }
    return o + 2 * n;
  };
  for (const l of layout) {
    let o = base + l.off;
    out.set(t.subarray(u, u + l.nSA), o); u += l.nSA; o += l.nSA;
    o = i16s(o, l.nH);
    out.set(t.subarray(u, u + l.nH), o); u += l.nH; o += l.nH;
    i16s(o, l.nSA);
  }
  return out;
}

/** True when bytes start with the plain flop-file magic (not compressed). */
export function isPlainFlopFile(bytes) {
  return bytes.length >= 4 && MAGIC.every((m, i) => bytes[i] === m);
}
