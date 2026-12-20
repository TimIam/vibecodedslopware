// Aisle of the Damned: the opening. A new character's first seconds in the world: the camera comes in over the
// race's starting zone from the far side, past the plaza, down to the hero, with three title cards (the region,
// the zone, who you are). Letterboxed, HUD away, world held still, and skippable at any moment (Esc, Space,
// Enter or the Skip button).
//
//   Intro.play({ G })     from main.js join(), for a character that has never been in the world
//   Intro.cam(dt)         from main.js camFollow(): while the opening runs, the camera state for RIG.follow()
//   Intro.active()        main.js holds the simulation and the story popup while this is true
//
// The path is three points through a Catmull-Rom curve with one ease over the whole move, so the camera never
// stops between cards. The view is given as half its height in metres; main.js's rig turns that into zoom.
// Automated runs (navigator.webdriver without ?fullflow) and ?nointro never see it.
import * as W from './world.js';
import { emit, automated, flag } from './ui-events.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DUR = 13.2, HALF_END = 7.06;       // seconds; the default view's half height (camrig.js: view 24 / zoom 1.7 / 2)
let st = null, el = null;
export const enabled = () => !automated && !flag('nointro');
export const active = () => !!st;

function mount() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'cine'; el.className = 'hidden';
  el.innerHTML = '<i class="cbar top"></i><i class="cbar bot"></i><div class="cine-card"><small></small><h2></h2><p></p></div><button class="cine-skip" type="button"><kbd>Esc</kbd> Skip</button><i class="cine-fade"></i>';
  document.body.appendChild(el);
  el.querySelector('.cine-skip').addEventListener('click', ev => { ev.stopPropagation(); skip(); });
  return el;
}
const first = s => { const m = /^(.*?[.!?])(\s|$)/.exec(String(s || '')); return m ? m[1] : String(s || ''); };

export function play({ G }) {
  if (!enabled() || st || G.mode !== 'field' || !G.zone || !G.hero) return false;
  const h = G.hero, z = G.zone, race = W.RACE[G.char.race], region = W.REGIONS.find(r => r.id === z.region);
  // come in from the far side of the zone: the direction of whatever road leads furthest away from the hero
  const far = z.exits.slice().sort((a, b) => Math.hypot(b.x - h.x, b.z - h.z) - Math.hypot(a.x - h.x, a.z - h.z))[0] || { x: h.x - 30, z: h.z - 30 };
  const fl = Math.hypot(far.x, far.z) || 1, R = Math.min(24, (z.half || 60) - 34);
  const p0 = { x: far.x / fl * R, z: far.z / fl * R };
  const mid = { x: (p0.x + h.x) / 2 + (h.z - p0.z) * 0.22, z: (p0.z + h.z) / 2 - (h.x - p0.x) * 0.22 };     // bow the path a little, so it is a sweep and not a slide
  const cls = G.classes[G.char.cls];
  st = {
    t: 0, G, pts: [p0, mid, { x: h.x, z: h.z }], halves: [15.5, 12.5, HALF_END], shown: -1,
    cards: [
      { at: 0.9, until: 4.5, over: 'The Long Counter', title: region?.name || 'The Long Counter', sub: race ? `Home of the ${race.name}` : '' },
      { at: 5.0, until: 8.7, over: `Levels ${z.levels.join(' to ')}${z.contested ? ' \u00b7 contested' : ''}`, title: z.name, sub: first(z.text) },
      { at: 9.2, until: 12.6, over: `${race?.name || ''} ${cls?.name || ''} \u00b7 ${G.server?.name || ''}`.trim(), title: G.char.name, sub: 'Delve by night. Stock the shelves by day.' },
    ],
  };
  mount().classList.remove('hidden', 'out');
  document.body.classList.add('cine');
  emit('open', { id: 'intro', modal: true });
  return true;
}
function card(i) {
  if (!st || st.shown === i) return;
  st.shown = i;
  const c = el.querySelector('.cine-card');
  if (i < 0) { c.classList.remove('on'); return; }
  const k = st.cards[i];
  c.querySelector('small').textContent = k.over; c.querySelector('h2').textContent = k.title; c.querySelector('p').textContent = k.sub;
  c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
}
function finish(skipped) {
  if (!st) return;
  st = null;
  document.body.classList.remove('cine');
  if (el) { el.classList.add('out'); if (skipped) { el.classList.add('cut'); } setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out', 'cut'); el.querySelector('.cine-card').classList.remove('on'); }, 700); }
  emit('close', { id: 'intro', modal: true, skipped: !!skipped });
}
export function skip() { finish(true); }

const ease = u => u * u * u * (u * (6 * u - 15) + 10);            // smootherstep: no speed at either end
function spline(p, u) {                                          // Catmull-Rom through p[0..n-1], u in 0..1
  const n = p.length - 1, f = Math.min(n - 1e-6, u * n), i = Math.floor(f), t = f - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  const q = k => 0.5 * ((2 * b[k]) + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t);
  return { x: q('x'), z: q('z') };
}
// The camera for this frame, as RIG.follow()'s state: a point to look at and two points that set how much is in view.
export function cam(dt) {
  if (!st) return null;
  st.t += Math.min(0.1, dt || 0);
  if (st.t >= DUR || !st.G.hero) { finish(false); return null; }
  const h = st.G.hero; st.pts[2].x = h.x; st.pts[2].z = h.z;
  const u = ease(Math.min(1, st.t / (DUR - 0.6)));
  const p = spline(st.pts, u);
  const hs = st.halves, f = Math.min(hs.length - 1 - 1e-6, u * (hs.length - 1)), i = Math.floor(f), half = hs[i] + (hs[i + 1] - hs[i]) * (f - i);
  let on = -1; st.cards.forEach((c, k) => { if (st.t >= c.at && st.t < c.until) on = k; });
  card(on);
  const r = half * (innerWidth / innerHeight) * Math.SQRT1_2;     // along the screen's horizontal, which lies on (1, 0, -1) in the world
  return { hero: p, snap: true, frame: { pts: [{ x: p.x + r, y: 0, z: p.z - r }, { x: p.x - r, y: 0, z: p.z + r }], bias: 1, margin: 0, minZoom: 0.2 } };
}
export const state = () => (st ? { t: +st.t.toFixed(2), dur: DUR, card: st.shown } : null);
