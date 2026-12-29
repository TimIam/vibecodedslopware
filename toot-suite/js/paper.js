// Card, ink and lamp light: turns rectangles of the sprite sheet into pieces of paper you can see edge-on.
import * as THREE from "../three.module.js";
export const PPU = 170;                       // sheet pixels per world unit
let sheet, atlas, depthMat; const geoms = new Map();
const FACES_LEFT = new Set(["w_jump", "w_fall", "goat", "goat_mad", "goat_open", "p_wheel", "pig", "m_hook", "boatbig"]);
const load = (u) => new Promise((ok, no) => new THREE.TextureLoader().load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, no));
export async function loadPaper() {
  [sheet, atlas] = await Promise.all([fetch("art/cast.json").then((r) => r.json()), load("art/cast.webp")]);
  depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.5, side: THREE.DoubleSide });
}
export const picture = load;
export const rect = (n) => sheet.f[n];
export const sizeOf = (n, s = 1) => [sheet.f[n][2] / PPU * s, sheet.f[n][3] / PPU * s];
export function iconURL(n, size = 68) { const [x, y, w, h] = sheet.f[n], c = document.createElement("canvas"); c.width = c.height = size; const k = size / Math.max(w, h); c.getContext("2d").drawImage(atlas.image, x, y, w, h, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k); return c.toDataURL(); }
function geom(n) {
  if (geoms.has(n)) return geoms.get(n);
  const [x, y, w, h, ax] = sheet.f[n], [W, H] = sheet.size, flip = FACES_LEFT.has(n), g = new THREE.PlaneGeometry(w / PPU, h / PPU, 6, 8), p = g.attributes.position, u = g.attributes.uv, a = flip ? 1 - ax : ax;
  for (let i = 0; i < p.count; i++) { const uu = u.getX(i), v = u.getY(i); p.setX(i, (uu - a) * w / PPU); p.setY(i, v * h / PPU - 0.07); u.setXY(i, (x + (flip ? 1 - uu : uu) * w) / W, 1 - (y + (1 - v) * h) / H); }
  g.computeBoundingSphere(); geoms.set(n, g); return g;
}
// One card material. back is a uniform: 0 = the drawing, 1 = blank card with the drawing showing faintly through.
function cardMaterial(side, back, u) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, side, color: 0xfffaf0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBend = u.uBend; s.uniforms.uBack = back; s.uniforms.uHot = u.uHot;
    s.vertexShader = "uniform float uBend;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed.z += uBend * position.y * position.y * .22; transformed.x += sin(position.y * 2.2) * uBend * .05;");
    s.fragmentShader = "uniform float uBack; uniform float uHot;\n" + s.fragmentShader.replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\n float lum = diffuseColor.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70,.57,.40) * (.86 + .14 * lum), uBack); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), uHot);");
  };
  m.customProgramCacheKey = () => "card"; return m;
}
export class Paper extends THREE.Group {
  constructor(name, { scale = 1, twoSided = false, thick = 0.045, shadow = true } = {}) {
    super(); this.u = { uBend: { value: 0 }, uHot: { value: 0 } }; this.blank = { value: twoSided ? 0 : 1 }; this.spin = new THREE.Group(); this.add(this.spin); this.sheets = []; this.frame = "";
    const put = (mat, z) => { const m = new THREE.Mesh(undefined, mat); m.position.z = z; m.castShadow = shadow; m.customDepthMaterial = depthMat; m.receiveShadow = true; this.spin.add(m); this.sheets.push(m); };
    put(cardMaterial(THREE.FrontSide, { value: 0 }, this.u), thick / 2); put(cardMaterial(THREE.BackSide, this.blank, this.u), -thick / 2);
    const mid = cardMaterial(THREE.DoubleSide, { value: 1 }, this.u); for (const z of [-0.25, 0, 0.25]) put(mid, z * thick); for (let i = 2; i < 5; i++) this.sheets[i].castShadow = false;
    this.scale.setScalar(scale); this.show(name);
  }
  show(n) { if (n !== this.frame) { this.frame = n; const g = geom(n); for (const m of this.sheets) m.geometry = g; } return this; }
  drop() { this.removeFromParent(); for (const m of this.sheets) m.material.dispose(); }
}
export function canvasTexture(w, h, draw, repeat) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// A flat card with its own picture and a cream margin, for backdrops and lettering.
export function board(tex, w, h, { lit = true, margin = 0 } = {}) {
  const g = new THREE.Group(), M = lit ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new M({ map: tex, color: 0xe6dbc6 })); m.receiveShadow = true; g.add(m);
  if (margin) { const b = new THREE.Mesh(new THREE.BoxGeometry(w + margin * 2, h + margin * 2, 0.06), new THREE.MeshLambertMaterial({ color: 0xeadfc6 })); b.position.z = -0.04; b.castShadow = true; g.add(b); } return g;
}
// A shape snipped from plain card (waves, clouds, grass).
export function snip(points, color, { z = 0.05 } = {}) { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: z, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color })); m.castShadow = m.receiveShadow = true; return m; }
export function word(text, size = 1, { ink = "#1c1613", card = "#f3ead6" } = {}) {
  const f = `900 120px "Cooper Black","Rockwell Extra Bold",Rockwell,Georgia,serif`, q = document.createElement("canvas").getContext("2d"); q.font = f; const w = Math.ceil(q.measureText(text).width) + 70;
  const t = canvasTexture(w, 190, (c) => { c.font = f; c.textBaseline = "middle"; c.textAlign = "center"; c.lineJoin = "round"; c.lineWidth = 44; c.strokeStyle = card; c.strokeText(text, w / 2, 98); c.fillStyle = ink; c.fillText(text, w / 2, 98); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w / 190 * size, size), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide })); return m;
}
