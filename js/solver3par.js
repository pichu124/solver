// Multi-threaded driver for Solver3 (Node only, worker_threads).
//
// Below a "top" chance node (the end of the first street) the subtrees of different
// cards share no decision node, so W worker threads each walk every top chance node with
// their own share of the cards (cards k, k + W, …). Regret tables live in one
// SharedArrayBuffer. A traversal for player p runs in two phases:
//   1. the workers walk the later streets, update regrets there and write, for every top
//      chance node, the value of their cards for p's hands into a shared slot;
//   2. the main thread walks the first street, reads the summed slots at the top chance
//      nodes and updates the first-street regrets.
// Values are linear in the chance children, so the result is the same as one thread's
// (up to float rounding).
import { Worker } from 'node:worker_threads';
import { Solver3 } from './solver3.js';
import { NP } from './tree3.js';

export class ParallelSolver3 {
  /** Build the tree in this thread and in `threads` workers (resolves once they are ready). */
  static async create(cfg, threads) {
    const ps = new ParallelSolver3();
    const s = new Solver3(cfg);
    ps.s = s;
    ps.W = Math.max(1, Math.min(threads, Math.max(...s.topChance.map((c) => c.cards.length), 1)));
    const tables = new SharedArrayBuffer(s.tableSize() * 2 * 4);
    s.allocate(tables);
    const nTop = s.topChance.length, N = s._maxN;
    const slots = new SharedArrayBuffer(Math.max(1, ps.W * nTop * N) * 4);
    const views = (w) => s.topChance.map((_, c) => new Float32Array(slots, ((w * nTop + c) * N) * 4, N));
    s.gather = { W: ps.W, views: Array.from({ length: ps.W }, (_, w) => views(w)) };
    ps.workers = [];
    const ready = [];
    for (let k = 0; k < ps.W; k++) {
      const wk = new Worker(new URL('./solver3-worker.js', import.meta.url), { workerData: { cfg, tables, slots, k, W: ps.W } });
      ps.workers.push(wk);
      ready.push(new Promise((res, rej) => { wk.once('message', res); wk.once('error', rej); }));
    }
    await Promise.all(ready);
    return ps;
  }

  _run(kind, p) {
    const t = this.s.iteration;
    return Promise.all(this.workers.map((wk) => new Promise((res, rej) => {
      const onErr = (e) => rej(e);
      wk.once('error', onErr);
      wk.once('message', (m) => { wk.off('error', onErr); res(m); });
      wk.postMessage({ kind, p, t });
    })));
  }

  get iteration() { return this.s.iteration; }

  async iterate() {
    const s = this.s;
    s.setDiscount(s.iteration);
    for (let p = 0; p < NP; p++) {
      await this._run(0, p);
      s.traverse(p);
    }
    s.iteration++;
  }

  async _rootValue(p, kind) {
    await this._run(kind, p);
    return this.s._rootValue(p, kind);
  }

  async rootEv() {
    const ev = [];
    for (let p = 0; p < NP; p++) ev.push(await this._rootValue(p, 2));
    return ev;
  }

  async exploitability() {
    const ev = await this.rootEv();
    const br = [];
    for (let p = 0; p < NP; p++) br.push(await this._rootValue(p, 1));
    return this.s.gainsOf(ev, br);
  }

  async close() {
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}
