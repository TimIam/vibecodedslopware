// All sounds in one place, and the one function that turns a name into samples.
import { Syn, finish } from './audio-dsp.js';
import { FX } from './audio-fx.js';
import { AMB, PLACES, NOWHERE, echo } from './audio-amb.js';

export const BOOK = { ...FX, ...AMB };
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export function renderClip(name, v = 0) {
  if (name.startsWith('echo:')) {
    const k = new Syn(44100, seedOf(name)); return { sr: 44100, chans: echo(k, (PLACES[name.slice(5)] || NOWHERE).echo) };
  }
  const s = BOOK[name]; if (!s) throw new Error('no sound ' + name);
  const k = new Syn(s.sr, seedOf(name + '#' + v)); let c = s.gen(k, v); if (!Array.isArray(c)) c = [c];
  return { sr: s.sr, chans: finish(c, s.sr, s.loud, 0.89, !!s.loop) };
}
