// Worker thread of solver3par.js: walks its share of the cards below the top chance nodes.
import { parentPort, workerData } from 'node:worker_threads';
import { Solver3 } from './solver3.js';

const { cfg, tables, slots, k, W } = workerData;
const s = new Solver3(cfg);
s.allocate(tables);
const nTop = s.topChance.length, N = s._maxN;
s.part = { k, W, views: s.topChance.map((_, c) => new Float32Array(slots, ((k * nTop + c) * N) * 4, N)) };
parentPort.on('message', ({ kind, p, t }) => {
  s.setDiscount(t);
  s.runPart(kind, p);
  parentPort.postMessage(1);
});
parentPort.postMessage('ready');
