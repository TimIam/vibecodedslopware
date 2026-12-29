// Who is under the pointer, for skills cast on them without selecting them (the rules: js/hover.js). Over an enemy the pointer
// becomes a red reticle, its cross sticking out of the ring; over a friend one of your skills can help, a green ring with a
// fat plus inside it. The skills that can go to them this moment light up on the bar, with the same sign in the corner.
//   init({ G, canvas, look, ok, locked, scale, boxes, slots })
//     look(x, y)   who is at this point of the world: a fighter, another player ({ real }), or null
//     ok()         may the pointer mean anybody (no camera drag, no wheel, no window)
//     locked()     mouse look: the middle of the picture is the pointer
//     boxes()      the frames that lie over the world without taking clicks (js/ui-plates.js)
import { aimAt, ready, steady } from './hover.js';

const url = svg => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const RING = { foe: 9.5, ally: 12 }, CROSS = { foe: 'M17 1.5V32.5M1.5 17H32.5', ally: 'M17 10.5V23.5M10.5 17H23.5' };
const INK = { foe: ['#ff3322', 2.6, 2.6], ally: ['#35e052', 2.6, 5] };      // colour, how thick the ring, how thick the cross
/** One sign, readable on snow and in a cellar: a dark line under a light one under the colour. */
export function sign(kind, size = 34) {
  const [ink, r, c] = INK[kind], line = (col, more) => `<g stroke="${col}" fill="none"><circle cx="17" cy="17" r="${RING[kind]}" stroke-width="${r + more}"/><path d="${CROSS[kind]}" stroke-width="${c + more}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 34 34">${line('#140806', 3.4)}${line('#fff', 1.4)}${line(ink, 0)}</svg>`;
}
const EVERY = 50;      // ms between two looks

export function init({ G, canvas, look, ok, locked = () => false, scale = () => 1, boxes = () => [], slots = () => [] }) {
  const root = document.documentElement, body = document.body; let x = -1, y = -1, touch = false, away = true, at = -1e9, cur = null, mood = null, drawn = 0; const hold = steady();
  const seen = ev => { x = ev.clientX; y = ev.clientY; touch = ev.pointerType === 'touch'; away = false; };
  addEventListener('pointermove', seen, true); addEventListener('pointerdown', seen, true);
  root.addEventListener('mouseleave', () => { away = true; }); addEventListener('blur', () => { away = true; });
  const inside = r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  function raw() {
    if (!G.hero?.alive || !ok()) return null;
    if (locked()) return look(innerWidth / 2, innerHeight / 2);
    if (away || touch) return null;
    const el = document.elementFromPoint(x, y), f = el?.closest('#party .frame'); if (f) return (el.closest('.fpet') ? f._m?.pet : f._m?.ent) || null;      // (a pet's own bar in its owner's frame: the pet)
    if (el !== canvas) return null;
    const me = document.querySelector('#me'); if (me && inside(me.getBoundingClientRect())) return G.hero;
    return boxes().some(b => x >= b.l && x <= b.r && y >= b.t && y <= b.b) ? null : look(x, y);
  }
  const there = e => !!e && (e === G.hero || e.real && e.team == null || G.world?.byId(e.id) === e);
  function scan(now) {
    at = now; const r = raw(); cur = hold(r, now); if (!there(cur)) cur = null;
    if (!r && !ok()) cur = null;
    const m = !cur ? null : cur.team == null ? 'foe' : aimAt(cur, G.hero); if (m !== mood) { mood = m; if (m) body.dataset.aim = m; else delete body.dataset.aim; }
    const l = G.hero && mood && cur.team != null ? G.abilityList() : null, bar = slots();
    for (let i = 0; i < bar.length; i++) { const on = !!l?.[i] && ready(G.world, G.hero, l[i], cur); bar[i].classList.toggle('aim-foe', on && mood === 'foe'); bar[i].classList.toggle('aim-ally', on && mood === 'ally'); }
  }
  return {
    get mood() { return mood; }, get who() { return cur; },
    /** Whom a key pressed now is for, or null. */
    now() { scan(performance.now()); return cur && cur.team != null ? cur : null; },
    frame() {
      const now = performance.now(), size = Math.round(Math.max(28, Math.min(60, 34 * scale())));
      if (size !== drawn) { drawn = size; for (const k of ['foe', 'ally']) { root.style.setProperty('--cur-' + k, `${url(sign(k, size))} ${size >> 1} ${size >> 1}, crosshair`); root.style.setProperty('--sign-' + k, url(sign(k))); } }
      if (now - at >= EVERY) scan(now);
    },
  };
}
