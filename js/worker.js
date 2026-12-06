// Web Worker: owns the Solver so the UI thread stays responsive.
import { Solver } from './solver.js';
import { cfgToJSON, cfgFromJSON, packSolution, unpackSolution, FORMAT_VERSION } from './storage.js';

const MAX_BYTES = 2e9;

let solver = null;
let running = false;
let stopRequested = false;
let current = null; // {cfgJSON, meta, result}

function post(type, data = {}, transfer = []) {
  self.postMessage({ type, ...data }, transfer);
}

function postBuilt(s, t0, extra = {}) {
  post('built', {
    ms: performance.now() - t0,
    bytes: s.memoryBytes(),
    stats: s.stats,
    hands: s.hands.map((h) => ({ combo: Array.from(h.combo), w: Array.from(h.w) })),
    ...extra,
  });
}

function build(cfg, meta) {
  solver = null;
  const t0 = performance.now();
  const s = new Solver(cfg);
  const bytes = s.memoryBytes();
  if (bytes > MAX_BYTES) {
    throw new Error(
      `Cây quá lớn: cần khoảng ${(bytes / 1e9).toFixed(2)} GB bộ nhớ. ` +
      'Hãy bớt size cược, giảm số lần raise, thu hẹp range hoặc giải từ turn/river.',
    );
  }
  s.allocate();
  solver = s;
  current = { cfgJSON: cfgToJSON(cfg), meta: meta || {}, result: null };
  postBuilt(s, t0);
}

function run({ maxIterations, targetPct, checkEvery }) {
  if (!solver) return;
  running = true;
  stopRequested = false;
  const t0 = performance.now();
  let lastExpl = null;
  const step = () => {
    try {
      const sliceStart = performance.now();
      let done = false;
      while (performance.now() - sliceStart < 150) {
        solver.iterate();
        const it = solver.iteration;
        if (it % checkEvery === 0 || it >= maxIterations) {
          lastExpl = solver.exploitability();
          if (lastExpl.pct <= targetPct || it >= maxIterations) done = true;
          break;
        }
        if (stopRequested) break;
      }
      const stopped = stopRequested && !done;
      if (stopped) {
        lastExpl = solver.exploitability();
        done = true;
      }
      post('progress', {
        iteration: solver.iteration,
        maxIterations,
        exploitability: lastExpl,
        elapsed: performance.now() - t0,
      });
      if (done) {
        running = false;
        const ev = solver.rootEv();
        current.result = { iteration: solver.iteration, exploitability: lastExpl, ev, elapsed: performance.now() - t0, stopped };
        post('done', current.result);
      } else {
        setTimeout(step, 0);
      }
    } catch (err) {
      running = false;
      post('error', { message: err.message || String(err), stage: 'run' });
    }
  };
  step();
}

async function exportSolution(id) {
  if (!solver || !current) throw new Error('Chưa có lời giải để lưu');
  if (running) throw new Error('Đang giải, hãy đợi xong hoặc bấm Dừng');
  const r = current.result || {};
  const header = {
    app: 'gto-solver',
    format: FORMAT_VERSION,
    createdAt: Date.now(),
    key: current.meta.key,
    ui: current.meta.ui,
    cfg: current.cfgJSON,
    iteration: solver.iteration,
    exploitability: r.exploitability || null,
    ev: r.ev || null,
    elapsed: r.elapsed || null,
    stopped: !!r.stopped,
    hands: solver.n.slice(),
  };
  const bytes = await packSolution(header, solver.exportStrategy());
  post('exported', { id, header, bytes }, [bytes.buffer]);
}

async function loadSolution(id, bytes) {
  if (running) throw new Error('Đang giải, hãy dừng trước khi mở lời giải khác');
  solver = null;
  const t0 = performance.now();
  const { header, strategy } = await unpackSolution(new Uint8Array(bytes));
  const cfg = cfgFromJSON(header.cfg);
  const s = new Solver(cfg);
  if (s.memoryBytes() / 2 > MAX_BYTES) throw new Error('Lời giải quá lớn để mở trên máy này');
  s.importStrategy(strategy, header.iteration || 0);
  solver = s;
  current = {
    cfgJSON: header.cfg,
    meta: { key: header.key, ui: header.ui },
    result: { iteration: header.iteration, exploitability: header.exploitability, ev: header.ev, elapsed: header.elapsed, stopped: header.stopped },
  };
  postBuilt(s, t0, { loaded: true });
  post('loaded', { id, header, ms: performance.now() - t0 });
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'build') build(m.cfg, m.meta);
    else if (m.type === 'run') { if (!running) run(m); }
    else if (m.type === 'stop') stopRequested = true;
    else if (m.type === 'export') await exportSolution(m.id);
    else if (m.type === 'load') await loadSolution(m.id, m.bytes);
    else if (m.type === 'query') {
      if (!solver) throw new Error('Chưa có lời giải');
      const q = solver.query(m.path);
      post('node', { id: m.id, path: m.path, node: q });
    }
  } catch (err) {
    post('error', { message: err.message || String(err), stage: m.type, id: m.id });
  }
};
