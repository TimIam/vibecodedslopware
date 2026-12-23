import { synth } from './synth.js';
onmessage = ({ data: { key, spec, sr } }) => {
  try { const x = synth(spec, sr); postMessage({ key, x }, [x.buffer]); } catch (e) { postMessage({ key, error: String(e) }); }
};
