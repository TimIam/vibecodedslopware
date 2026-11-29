// Stage registry, album order. Each stage loads on its own, so one that fails to load (a syntax
// error, a missing helper file) shows up as a placeholder with its error instead of taking the
// whole game down with it.
import { stub } from './_stub.js';

export const ORDER = ['idiot', 'jos', 'holiday', 'boulevard', 'waiting', 'jimmy', 'novacaine', 'rebel', 'girl', 'letterbomb', 'september', 'homecoming', 'whatsername'];
const TRACK = Object.fromEntries(ORDER.map((id, i) => [id, i + 1]));

const loaded = await Promise.allSettled(ORDER.map(id => import(`./${id}.js`)));
export const STAGES = {};
ORDER.forEach((id, i) => {
  const r = loaded[i];
  if (r.status === 'fulfilled' && r.value.default) { STAGES[id] = r.value.default; return; }
  const why = r.status === 'rejected' ? String(r.reason && r.reason.message || r.reason) : 'no default export';
  console.error(`stage ${id} failed to load: ${why}`);
  STAGES[id] = stub({ id, track: TRACK[id], song: 'title', name: id.toUpperCase(), title: 'FAILED TO LOAD', blurb: why.slice(0, 160) });
});
