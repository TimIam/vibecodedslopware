// Renders the 16-bit tracks off the main thread for music.js, so a new level's music never costs a frame.
// In: { job, id, stem }. Out: { job, L, R, loopFrames } (buffers transferred) or { job, error }.
import { createBank } from './sfc.js';
import { BANK } from './sfc-bank.js';
import { SFC_TRACKS, renderStem } from './sfc-score.js';

const bank = createBank(BANK, 1);
self.onmessage = e => {
  const { job, id, stem } = e.data;
  try {
    const track = SFC_TRACKS.find(t => t.id === id);
    if (!track) throw new Error('no such track ' + id);
    const { L, R, loopFrames } = renderStem(track, stem, bank);
    self.postMessage({ job, L, R, loopFrames }, [L.buffer, R.buffer]);
  } catch (err) {
    self.postMessage({ job, error: String(err && err.stack || err) });
  }
};
self.postMessage({ ready: true });
