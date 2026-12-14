// Shared camera and instance pool for Summer Shutdown. Keep one context, even
// when cycling between all five games, and fetch only the selected backdrop.
import { T, Stage, v, pi, clamp, ease, white, black, gold } from '../stage.js';
export { T, v, pi, clamp, ease, white, black, gold };
export const { sin, cos, abs, sqrt } = Math;
export const lerp = (a, b, u) => a + (b - a) * u;
export const hash = (n) => {
  const x = sin(n * 135.91 + 8) * 14347.7;
  return x - Math.floor(x);
};
const skies = new Map();
let shared;
function create() {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setSize(896, 504, false);
  const scene = new T.Scene(),
    G = new Stage(scene);
  const sun = new T.DirectionalLight(0xffe6c4, 2.26),
    sky = new T.HemisphereLight(0xfff5fa, 0x786491, 1.27),
    rim = new T.DirectionalLight(0x95dfff, 1.5);
  rim.position.set(5, 4, -7);
  sun.position.set(-5, 9, 5);
  scene.add(sun, sky, rim);
  const ortho = new T.OrthographicCamera(0, 512, 288, 0, 1, 2000);
  ortho.position.set(0, 0, 650);
  const cam = new T.PerspectiveCamera(48, 16 / 9, 0.35, 3200);
  let active;
  return {
    G,
    scene,
    ortho,
    cam,
    sun,
    sky,
    rim,
    start(g, im, { warm = false, fog = null } = {}) {
      scene.fog = fog;
      sun.color.set(warm ? 0xffd796 : 0xfff3d8);
      rim.color.set(warm ? 0xff89ac : 0xafe3ff);
      if (active !== im) {
        active = im;
        sun.position.set(-5, 9, 5);
      }
      g.save();
      g.imageSmoothingEnabled = true;
      if (im) g.drawImage(im, 0, 0, 512, 288);
    },
    end(g, camera = ortho) {
      G.finish();
      renderer.render(scene, camera);
      g.imageSmoothingEnabled = false;
      g.drawImage(renderer.domElement, 0, 0, 512, 288);
      g.restore();
    },
  };
}
export function scenery(id) {
  if (!skies.has(id)) {
    const img = new Image();
    img.src = new URL('../../summer/' + id + '.png', import.meta.url);
    skies.set(id, img);
  }
  return skies.get(id);
}
export function locationArt(id) {
  const im = id ? scenery(id) : null;
  if (shared === undefined)
    try {
      shared = create();
    } catch (e) {
      console.warn('Summer sprites', e);
      shared = null;
    }
  if (!shared) return null;
  return {
    im,
    ...shared,
    get ready() {
      return !im || (im.complete && im.naturalWidth > 0);
    },
  };
}
export function gem(G, c, x, y, z, w, h, d, rz = 0, ry = 0) {
  G.part('gem', c, x, y, z, w, h, d, 0, ry, rz, 'facet');
}
export function cone(G, c, x, y, z, w, h, d, rz = 0, ry = 0) {
  G.part('cone', c, x, y, z, w, h, d, 0, ry, rz, 'facet');
}
export function stroke(g, c, w, ...pts) {
  g.lineWidth = w;
  g.strokeStyle = c;
  g.beginPath();
  g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]);
  g.stroke();
}
export function disc(g, x, y, r, c, sy = 1) {
  g.beginPath();
  g.ellipse(x, y, r, r * sy, 0, 0, pi * 2);
  g.fillStyle = c;
  g.fill();
}
export function sparkle(g, x, y, r, c = '#fff') {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const len = i % 2 ? r * 0.24 : r;
    g.lineTo(x + len * cos((i * pi) / 4), y + len * sin((i * pi) / 4) * 0.74);
  }
  g.fill();
}
// Two-link reach in the shoulder plane with the pole pointing at the outside elbow.
export function reach(G, a, b, pole, len, thick, sleeve, skin) {
  const axis = b.clone().sub(a),
    half = axis.length() / 2;
  axis.normalize();
  const elbow = a
    .clone()
    .lerp(b, 0.5)
    .addScaledVector(
      pole.addScaledVector(axis, -axis.dot(pole)).normalize(),
      sqrt(Math.max(0.01, len * len - half * half)),
    );
  const hem = a.clone().lerp(elbow, 0.7);
  G.link(a, hem, thick * 1.36, sleeve, 'facet');
  gem(G, sleeve, a.x, a.y, a.z, thick * 1.34, thick * 1.36, thick * 1.4);
  G.link(hem, elbow, thick, skin);
  G.link(elbow, b, thick * 0.91, skin);
  gem(G, skin, elbow.x, elbow.y, elbow.z, thick, thick, thick);
  gem(G, skin, b.x, b.y, b.z, thick * 1.15, thick * 1.28, thick * 1.15);
}
