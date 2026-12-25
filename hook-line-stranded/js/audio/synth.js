// spec -> samples. Shared by the worker and by the synchronous path (offline renders, browsers without module workers).
import { rng, colouredNoise, loopable, rmsNorm } from './dsp.js';
import { VOICES, LOOPS } from './voices.js';
import { INSTRUMENTS } from './instruments.js';
// spec: ['voice', name, seed] | ['loop', name] | ['noise', pink|brown|white] | ['note', instrument, midi, dur]
export function synth([kind, name, a, b], sr) {
  if (kind === 'voice') return VOICES[name](sr, rng(a * 7919 + 13));
  if (kind === 'loop') return LOOPS[name](sr, rng(4242));
  if (kind === 'note') return INSTRUMENTS[name](sr, a, b, rng(a * 131 + 7));
  const R = rng(name.length * 991);
  return rmsNorm(loopable(colouredNoise(sr, 8, R, name), sr), 0.15);
}
