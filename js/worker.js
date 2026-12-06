// Web Worker: owns the Solver so the UI thread stays responsive.
import { Solver } from './solver.js';

const MAX_BYTES = 2e9;

let solver = null;
let running = false;
let stopRequested = false;

function post(type, data = {}, transfer = []) {
  self.postMessage({ type, ...data }, transfer);
}

function build(cfg) {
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
  post('built', {
    ms: performance.now() - t0,
    bytes,
    stats: s.stats,
    hands: s.hands.map((h) => ({ combo: Array.from(h.combo), w: Array.from(h.w) })),
  });
}

function run({ maxIterations, targetPct, checkEvery }) {
  if (!solver) return;
  running = true;
  stopRequested = false;
  const t0 = performance.now();
  let lastExpl = null;
  const step = () => {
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
    if (stopRequested && !done) {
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
      post('done', { iteration: solver.iteration, exploitability: lastExpl, ev, elapsed: performance.now() - t0 });
    } else {
      setTimeout(step, 0);
    }
  };
  step();
}

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'build') build(m.cfg);
    else if (m.type === 'run') { if (!running) run(m); }
    else if (m.type === 'stop') stopRequested = true;
    else if (m.type === 'query') {
      if (!solver) throw new Error('Chưa có lời giải');
      const q = solver.query(m.path);
      post('node', { id: m.id, path: m.path, node: q });
    }
  } catch (err) {
    running = false;
    post('error', { message: err.message || String(err), stage: m.type });
  }
};
