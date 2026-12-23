// The eleven reels: Sculta geometry (tools/sculta/gear) + code materials + moving parts.
// Reel space: rod axis at the seat = origin, +x right, +y up, -z forward. Metres.
import * as THREE from 'three';
import { mat } from './gearModels-mats.js';
import { getBin } from './gearModels-bin.js';

const M = (n, o) => () => mat(n, o);
// side: -1 hangs under the rod, 1 sits on it. stem: true = its leg passes between the fingers (seat under the hand).
// spool: axis 'x'|'z', c = centre, r = line radius, w = width of the line. pivot = crank centre, crank = [knob x, arm length].
export const REELS = {
  handline: { side: -1, stem: false, line: 0xe9dcb8, exit: [0, -0.014, -0.012], haul: true, knob: [-0.050, -0.030, 0.012], hand: 'l_knob',
    mats: { wood: M('wood', { color: 0xd8c4a4, clearcoat: 0 }), twine: M('twine') } },
  rusty: { side: -1, stem: true, line: 0xcfd6c0, axis: 'z', c: [0, -0.078, -0.047], r: 0.0215, w: 0.022, exit: [-0.006, -0.050, -0.052], pivot: [0, -0.078, 0.006], crank: [-0.060, 0.048], hand: 'l_knob', gear: 3.5,
    mats: { body: M('rust'), dark: M('rust', { color: 0x8a8078 }), metal: M('rust', { color: 0xffe2c0, metalness: 0.7 }), knob: M('wood'), accent: M('painted', { color: 0x31533f }) } },
  spinning: { side: -1, stem: true, line: 0xd8f0a0, axis: 'z', c: [0, -0.078, -0.049], r: 0.0222, w: 0.024, exit: [-0.006, -0.048, -0.054], pivot: [0, -0.078, 0.006], crank: [-0.062, 0.050], hand: 'l_knob', gear: 5.2,
    mats: { body: M('painted', { color: 0x23272e, metalness: 0.4 }), metal: M('polished', { color: 0xdde1e6 }), dark: M('plastic', { color: 0x16181b }), accent: M('anod', { color: 0x2f7fd0 }), knob: M('rubber', { color: 0x24262b }) } },
  flats: { side: -1, stem: true, line: 0xffa040, exit: [0, -0.076, -0.088], pivot: [0, -0.076, 0.006], crank: [-0.060, 0.047], hand: 'l_knob', gear: 4,
    mats: { body: M('matte', { color: 0x5c6440, metalness: 0.25 }), metal: M('satin', { color: 0x9aa0a4 }), dark: M('plastic', { color: 0x1a1c18 }), accent: M('rubber', { color: 0xe8661a }), knob: M('rubber', { color: 0x2c2f28 }) } },
  baitcaster: { side: 1, stem: false, line: 0x9fd05a, axis: 'x', c: [0, 0.036, 0], r: 0.0165, w: 0.030, exit: [0, 0.033, -0.030], pivot: [0, 0.036, 0], crank: [-0.054, 0.040], hand: 'l_knob', gear: 6,
    mats: { body: M('satin', { color: 0x30333a }), metal: M('polished', { color: 0xdfe2e6 }), dark: M('plastic', { color: 0x141518 }), accent: brassy(), knob: M('wood', { color: 0xe0b080 }) } },
  fly: { side: -1, stem: false, line: 0xf0a040, axis: 'x', c: [0, -0.054, 0], r: 0.030, w: 0.020, exit: [0, -0.020, -0.020], pivot: [0, -0.054, 0], crank: [-0.030, 0.026], hand: 'l_knob', gear: 1,
    mats: { body: M('satin', { color: 0x26292e }), metal: M('polished', { color: 0xd8dce0 }), dark: M('satin', { color: 0x17191c }), accent: brassy(), knob: M('wood', { color: 0xb98a60 }) } },
  arbor: { side: -1, stem: false, line: 0xd6ff5a, axis: 'x', c: [0, -0.062, 0], r: 0.037, w: 0.028, exit: [0, -0.022, -0.026], pivot: [0, -0.062, 0], crank: [-0.036, 0.033], hand: 'l_knob', gear: 1,
    mats: { body: M('anod', { color: 0x1d8f8c }), metal: M('satin', { color: 0xc9cfd4 }), dark: M('satin', { color: 0x2a2d31 }), accent: M('anod', { color: 0xe08a3a }), knob: M('rubber', { color: 0x2a2c30 }) } },
  star_drag: { side: 1, stem: false, line: 0x7fc0d8, axis: 'x', c: [0, 0.047, 0], r: 0.0235, w: 0.044, exit: [0, 0.060, -0.022], pivot: [0, 0.047, 0], crank: [-0.072, 0.054], hand: 'l_ball', gear: 4,
    mats: { body: M('lacquer', { color: 0x5c0f10 }), metal: M('polished', { color: 0xe2e5e9 }), dark: M('plastic', { color: 0x15161a }), accent: brassy(), knob: M('lacquer', { color: 0x1a1010 }) } },
  lever: { side: 1, stem: false, line: 0xf2f2e8, axis: 'x', c: [0, 0.050, 0], r: 0.0255, w: 0.040, exit: [0, 0.064, -0.024], pivot: [0, 0.050, 0], crank: [-0.070, 0.056], hand: 'l_ball', gear: 5,
    mats: { body: M('anod', { color: 0x2456a8 }), metal: M('satin', { color: 0xd4d9df }), dark: M('satin', { color: 0x23262b }), accent: M('anod', { color: 0xd8dde4 }), knob: M('rubber', { color: 0x202226 }) } },
  two_speed: { side: 1, stem: false, line: 0xf4e27a, axis: 'x', c: [0, 0.057, 0], r: 0.031, w: 0.048, exit: [0, 0.074, -0.028], pivot: [0, 0.057, 0], crank: [-0.077, 0.062], hand: 'l_ball', gear: 5,
    mats: { body: M('anod', { color: 0xcf9a35 }), metal: M('satin', { color: 0xe0e3e7 }), dark: M('satin', { color: 0x2b2d32 }), accent: M('anod', { color: 0x1d1f24 }), knob: M('rubber', { color: 0x1e2024 }) } },
  titan: { side: 1, stem: false, line: 0x38e0c0, axis: 'x', c: [0, 0.069, 0], r: 0.0405, w: 0.060, exit: [0, 0.092, -0.036], pivot: [0, 0.069, 0], crank: [-0.090, 0.072], hand: 'l_ball', gear: 5,
    mats: { body: M('turned', { color: 0x4a4e58 }), metal: M('polished', { color: 0xf0c468 }), dark: M('satin', { color: 0x1b1c21 }), accent: M('anod', { color: 0xf0a92c }), knob: M('anod', { color: 0x2a2c33 }) } },
};
function brassy() { return M('polished', { color: 0xcfa04a, roughness: 0.42 }); }

function lineSpool(S) { // wound line, a little proud in the middle
  const n = 14, p = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; p.push(new THREE.Vector2(S.r * (1 + 0.025 * (1 - t * t)) - (Math.abs(t) > 0.98 ? 0.0006 : 0), t * S.w / 2)); }
  const g = new THREE.LatheGeometry(p, 40), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * S.w * 1.2);
  const c = new Float32Array(uv.count * 3).fill(1); for (let i = 0; i < uv.count; i++) { const k = Math.abs(uv.getY(i) / (S.w * 1.2) - 0.5) * 2, v = 1 - 0.55 * k ** 5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (S.axis === 'x') g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2); return g;
}

export function buildReel(id) {
  const S = REELS[id] || REELS.spinning, group = new THREE.Group(), bin = getBin('reel_' + id), own = [];
  const spin = new THREE.Group(), turn = new THREE.Group(), knob = new THREE.Group(); // spool or rotor, crank, knob
  if (S.c) spin.position.set(...S.c); if (S.pivot) turn.position.set(...S.pivot); if (S.crank) knob.position.set(S.crank[0], -S.crank[1], 0);
  group.add(spin, turn); turn.add(knob);
  if (S.r) { const g = lineSpool(S); own.push(g); const l = new THREE.Mesh(g, mat('spool', { color: S.line })); (S.axis === 'x' ? spin : group).add(l); if (S.axis !== 'x') l.position.set(...S.c); }
  if (S.haul) { // string wound round the waist of the winder
    const n = 26, pr = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; pr.push(new THREE.Vector2(0.0175 * Math.pow(1 - Math.abs(t) ** 5, 0.45) + 0.0006, t * 0.029)); }
    const g = new THREE.LatheGeometry(pr, 36), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.11);
    g.scale(1.22, 1, 0.58); g.rotateX(Math.PI / 2); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3)); g.computeVertexNormals(); own.push(g); const m = new THREE.Mesh(g, S.mats.twine()); m.position.y = -0.0185; group.add(m);
  }
  for (const p of bin?.parts || []) {
    const k = p.name.split('_')[0], to = { rotor: spin, spool: S.axis === 'x' ? spin : group, handle: turn, knob }[k] || group, m = new THREE.Mesh(p.geometry, (S.mats[p.mat] || S.mats.body || S.mats.wood)());
    if (to !== group) { const o = new THREE.Vector3(); for (let q = to; q !== group; q = q.parent) o.add(q.position); m.position.copy(o).negate(); }
    to.add(m);
  }
  let a = 0, haul = 0, slip = 0; // slip: the spool giving line while the crank stands still
  const knobAt = new THREE.Vector3();
  const place = () => {
    turn.rotation.x = a; knob.rotation.x = -a;
    if (S.axis === 'x') spin.rotation.x = (a * (S.gear === 1 ? 1 : 1.7)) + slip; else spin.rotation.z = a * 1.9; // slower than life: no strobing
    if (S.crank) knobAt.set(S.pivot[0] + S.crank[0], S.pivot[1] - S.crank[1] * Math.cos(a), S.pivot[2] - S.crank[1] * Math.sin(a));
    else knobAt.set(S.knob[0], S.knob[1], S.knob[2]).add(new THREE.Vector3(-0.02 * haul, -0.05 * haul, 0.10 * haul));
  };
  place();
  return { group, spec: S, knobAt, angle: () => a, advance(d) { if (d < 0 && !S.haul && S.gear !== 1) slip += d * 2.4; else a += d; if (S.haul) haul = 0.5 - 0.5 * Math.cos(a * 0.9); place(); }, dispose() { own.forEach(g => g.dispose()); } };
}
