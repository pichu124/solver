// Web Worker: range equity per next card (see equity.js), off the UI thread.
import { equityByCard } from './equity.js';

self.onmessage = (e) => {
  const { id, board, w0, w1 } = e.data;
  try {
    self.postMessage({ id, stats: equityByCard(board, w0, w1) });
  } catch (err) {
    self.postMessage({ id, error: err.message || String(err) });
  }
};
