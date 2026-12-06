// Saving / loading solutions.
// A solution file is a standard .zip holding one entry "solution.gtos":
//   "GTOS" | u32 format version | u32 header length | header JSON (UTF-8) | strategy bytes
// The strategy is the average strategy of every action node, in tree pre-order,
// quantized to one byte per (action, hand): round(p * 255).

import { NUM_COMBOS } from './cards.js';

export const FORMAT_VERSION = 1;
const MAGIC = [0x47, 0x54, 0x4f, 0x53]; // "GTOS"
const ENTRY_NAME = 'solution.gtos';

// ---------------------------------------------------------------- config (de)serialization

/** Solver config -> plain JSON-safe object (ranges stored sparsely). */
export function cfgToJSON(cfg) {
  const sparse = (w) => {
    const out = [];
    for (let i = 0; i < NUM_COMBOS; i++) if (w[i] > 0) out.push([i, Math.round(w[i] * 1e6) / 1e6]);
    return out;
  };
  return {
    board: cfg.board.slice(),
    ranges: [sparse(cfg.ranges[0]), sparse(cfg.ranges[1])],
    startingPot: cfg.startingPot,
    effectiveStack: cfg.effectiveStack,
    sizes: cfg.sizes,
    addAllIn: !!cfg.addAllIn,
    allInThreshold: cfg.allInThreshold,
    maxRaises: cfg.maxRaises,
  };
}

export function cfgFromJSON(j) {
  const dense = (list) => {
    const w = new Float32Array(NUM_COMBOS);
    for (const [i, x] of list) w[i] = x;
    return w;
  };
  return { ...j, board: j.board.slice(), ranges: [dense(j.ranges[0]), dense(j.ranges[1])] };
}

/** Canonical string identifying a spot: equal strings => identical game tree and ranges. */
export function cfgKeyString(cfg) {
  const j = cfgToJSON(cfg);
  // Flop card order does not matter; turn and river positions do.
  j.board = j.board.slice(0, 3).sort((a, b) => a - b).concat(j.board.slice(3));
  return JSON.stringify(j);
}

/** Short hash of a key string (two FNV-1a 32-bit passes -> 16 hex chars). */
export function hashString(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 15);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------- solution payload

export function encodeSolution(header, strategy) {
  const json = new TextEncoder().encode(JSON.stringify(header));
  const out = new Uint8Array(12 + json.length + strategy.length);
  out.set(MAGIC, 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(4, FORMAT_VERSION, true);
  dv.setUint32(8, json.length, true);
  out.set(json, 12);
  out.set(strategy, 12 + json.length);
  return out;
}

export function decodeSolution(bytes) {
  if (bytes.length < 12 || MAGIC.some((m, i) => bytes[i] !== m)) {
    throw new Error('File không phải lời giải của GTO Solver');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true);
  if (version !== FORMAT_VERSION) throw new Error(`Phiên bản file lời giải không hỗ trợ: ${version}`);
  const len = dv.getUint32(8, true);
  if (12 + len > bytes.length) throw new Error('File lời giải bị hỏng');
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + len)));
  return { header, strategy: bytes.subarray(12 + len) };
}

// ---------------------------------------------------------------- compression + zip

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export const deflateRaw = (bytes) => pipe(bytes, new CompressionStream('deflate-raw'));
export const inflateRaw = (bytes) => pipe(bytes, new DecompressionStream('deflate-raw'));

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Build a .zip with a single deflated entry. */
export async function makeZip(name, data) {
  const nameBytes = new TextEncoder().encode(name);
  const comp = await deflateRaw(data);
  const crc = crc32(data);
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true); // version needed
  lv.setUint16(6, 0x0800, true); // UTF-8 names
  lv.setUint16(8, 8, true); // deflate
  lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true); // time/date (1980-01-01)
  lv.setUint32(14, crc, true);
  lv.setUint32(18, comp.length, true);
  lv.setUint32(22, data.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);

  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true); cv.setUint16(10, 8, true);
  cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, comp.length, true);
  cv.setUint32(24, data.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true); // local header offset
  central.set(nameBytes, 46);

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true); ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, local.length + comp.length, true);

  const out = new Uint8Array(local.length + comp.length + central.length + end.length);
  let o = 0;
  for (const part of [local, comp, central, end]) { out.set(part, o); o += part.length; }
  return out;
}

/** Read the first entry of a .zip (stored or deflated). */
export async function readZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('File không phải .zip hợp lệ');
  const cdOff = dv.getUint32(eocd + 16, true);
  if (dv.getUint32(cdOff, true) !== 0x02014b50) throw new Error('File .zip bị hỏng');
  const method = dv.getUint16(cdOff + 10, true);
  const crc = dv.getUint32(cdOff + 16, true);
  const compSize = dv.getUint32(cdOff + 20, true);
  const nameLen = dv.getUint16(cdOff + 28, true);
  const name = new TextDecoder().decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
  const lh = dv.getUint32(cdOff + 42, true);
  if (dv.getUint32(lh, true) !== 0x04034b50) throw new Error('File .zip bị hỏng');
  const start = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true);
  const raw = bytes.subarray(start, start + compSize);
  let data;
  if (method === 0) data = raw.slice();
  else if (method === 8) data = await inflateRaw(raw);
  else throw new Error(`Kiểu nén .zip không hỗ trợ: ${method}`);
  if (crc32(data) !== crc) throw new Error('File .zip bị hỏng (sai CRC)');
  return { name, data };
}

export async function packSolution(header, strategy) {
  return makeZip(ENTRY_NAME, encodeSolution(header, strategy));
}

export async function unpackSolution(zipBytes) {
  const { data } = await readZip(zipBytes);
  return decodeSolution(data);
}
