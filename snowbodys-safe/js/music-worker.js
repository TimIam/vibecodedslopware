// Plays every note once into memory, off the main thread.
import { renderNote, renderRoom } from './music-inst.js';
self.onmessage = e => {
  const { key, inst, midi, take } = e.data;
  try { const o = inst === 'room' ? renderRoom() : renderNote(inst, midi, take); self.postMessage({ key, ...o }, o.chans.map(c => c.buffer)); }
  catch (err) { self.postMessage({ key, error: String(err) }); }
};
