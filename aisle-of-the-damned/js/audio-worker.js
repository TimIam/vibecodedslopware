// Aisle of the Damned audio: the render worker. js/audio-engine.js sends { id, kind: 'cue' | 'inst', name, n }
// (a cue and its variant, or an instrument and a pitch) and gets the synthesized sample back as a Float32Array.
import { renderCue } from './audio-sfx.js';
import { renderNote } from './audio-dsp.js';
self.onmessage = e => {
  const { id, kind, name, n } = e.data;
  try { const r = kind === 'cue' ? renderCue(name, n) : renderNote(name, n); self.postMessage({ id, data: r.data, sr: r.sr }, [r.data.buffer]); }
  catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
