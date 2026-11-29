// The soundtrack. Every piece is an original chiptune written for this game, one per track
// (one per movement in the two suites). Each borrows only the feel of its album track (tempo,
// key colour, the punk-trio instrumentation), never its melodies or lyrics. The pieces live
// in tunes/*.js; notation is explained at the top of music.js.
import { compile } from './music.js';
import shell from './tunes/shell.js';
import idiot from './tunes/idiot.js';
import jos from './tunes/jos.js';
import city from './tunes/city.js';
import heart from './tunes/heart.js';
import home from './tunes/home.js';

export const SONGS = Object.assign({}, shell, idiot, jos, city, heart, home);

const cache = new Map();
// Compile (and cache) a song, optionally at another tempo.
export function getSong(id, bpm = null) {
  const k = id + ':' + (bpm || '');
  let c = cache.get(k);
  if (!c) {
    const def = SONGS[id];
    if (!def) throw new Error('no song ' + id);
    c = compile(bpm ? { ...def, bpm } : def);
    c.id = id;
    cache.set(k, c);
  }
  return c;
}

// Sound Test order: album order.
export const JUKEBOX = ['title', 'idiot', 'jos1', 'jos2', 'jos3', 'jos4', 'jos5', 'holiday', 'boulevard', 'waiting', 'jimmy', 'novacaine', 'rebel', 'girl', 'letterbomb', 'september', 'home1', 'home2', 'home3', 'home4', 'home5', 'whatsername', 'ending'];
