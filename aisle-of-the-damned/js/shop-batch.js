// Everything that stands in rows in a shop, drawn together: Batch puts all copies of a model in the store (every jar of
// slime jelly on every shelf, every shelf) in one InstancedMesh per part, and Tags draws all price tags as one mesh with
// one texture. A full grand store then costs about as many draws as a stall with one of everything.
import * as THREE from 'three';

const m4 = new THREE.Matrix4();
export class Batch {
  constructor(parent) { this.parent = parent; this.lists = new Map(); this.where = new Map(); this.dead = false; this.view = null; }
  /** The part of the floor the camera shows, in screen axes (u right, v up, half sizes): the rest of a big store is left out. */
  look(u, v, hu, hv) {
    const w = this.view;
    if (w && Math.abs(w.u - u) < 1.5 && Math.abs(w.v - v) < 1.5 && Math.abs(w.hu - 1.5 - hu) < 1.5) return;
    this.view = { u, v, hu: hu + 1.5, hv: hv + 1.5 }; for (const L of this.lists.values()) L.dirty = true; this.flush();
  }
  shown(m) { const w = this.view, x = m.elements[12], z = m.elements[14]; return !w || (Math.abs((x - z) * Math.SQRT1_2 - w.u) < w.hu && Math.abs(-(x + z) * Math.SQRT1_2 - w.v) < w.hv); }
  /** Put thing `id` in the batch `key` at these matrices. load(fn) hands over the model (now or later); look: { material(m), shadow, order }. */
  set(id, key, mats, load, look = {}) {
    if (this.where.get(id) !== key) this.drop(id);
    let L = this.lists.get(key);
    if (!L) { this.lists.set(key, L = { ids: new Map(), scene: null, meshes: [], cap: 0, dirty: true, look }); load(scene => { if (!this.dead) { L.scene = scene; L.dirty = true; } }); }
    L.ids.set(id, mats); L.dirty = true; this.where.set(id, key);
  }
  drop(id) { const k = this.where.get(id); if (k === undefined) return; this.where.delete(id); const L = this.lists.get(k); L.ids.delete(id); L.dirty = true; }
  flush() {
    if (this.dead) return;
    for (const L of this.lists.values()) {
      if (!L.dirty || !L.scene) continue;
      L.dirty = false;
      const list = []; for (const a of L.ids.values()) for (const mx of a) if (this.shown(mx)) list.push(mx);
      const n = list.length;
      if (n > L.cap) {
        this.free(L); L.cap = Math.max(8, Math.ceil(n * 1.4)); L.scene.updateMatrixWorld(true);
        L.scene.traverse(m => {
          if (!m.isMesh) return;
          const im = new THREE.InstancedMesh(m.geometry, L.look.material ? L.look.material(m.material) : m.material, L.cap);
          im.userData.at = m.matrixWorld.clone(); im.castShadow = !!L.look.shadow && !/^(glow|glass)/.test(m.material.name); im.receiveShadow = m.receiveShadow; im.frustumCulled = false; im.renderOrder = L.look.order ?? m.renderOrder;
          this.parent.add(im); L.meshes.push(im);
        });
      }
      for (const im of L.meshes) { list.forEach((mx, i) => im.setMatrixAt(i, m4.multiplyMatrices(mx, im.userData.at))); im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; }
    }
  }
  free(L) { for (const im of L.meshes) { this.parent.remove(im); im.dispose(); } L.meshes = []; L.cap = 0; }
  dispose() { this.dead = true; for (const L of this.lists.values()) this.free(L); this.lists.clear(); this.where.clear(); }
}

// ---------------------------------------------------------------- price tags
const CW = 128, CH = 72, SIZE = 2048, COLS = SIZE / CW, ROWS = Math.floor(SIZE / CH);
const W = 0.1, H = 0.05625, corner = [[-W, -H, 0, 0], [W, -H, 1, 0], [W, H, 1, 1], [-W, H, 0, 1]].map(([x, y, u, v]) => [new THREE.Vector3(x, y, 0), u, v]);
export class Tags {
  constructor(parent) {
    const c = this.canvas = document.createElement('canvas'); c.width = c.height = SIZE; this.g = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.cells = new Map(); this.tags = new Map(); this.dirty = false; this.repaint = false;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: this.tex, color: 0xece2cf, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.name = 'price-tags'; parent.add(this.mesh);
  }
  set(id, text, band, matrix) { this.tags.set(id, { key: text + band, text, band, matrix }); this.dirty = true; }
  drop(id) { if (this.tags.delete(id)) this.dirty = true; }
  cell(t) {
    let i = this.cells.get(t.key); if (i !== undefined) return i;
    i = this.cells.size; if (i >= COLS * ROWS) i = COLS * ROWS - 1;          // (448 different tags fit; flush() starts the sheet over before that)
    this.cells.set(t.key, i); this.repaint = true;
    const g = this.g, x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
    g.save(); g.translate(x, y); g.fillStyle = '#2a1a10'; g.fillRect(0, 0, CW, CH);
    g.fillStyle = '#fff4c8'; g.beginPath(); g.roundRect(5, 5, CW - 10, CH - 10, 7); g.fill();
    g.fillStyle = t.band; g.fillRect(5, 5, CW - 10, 14); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(5, 5, CW - 10, 3);
    g.fillStyle = '#2a1a10'; g.beginPath(); g.arc(14, 12, 3.5, 0, 7); g.fill();
    g.fillStyle = '#231510'; g.font = `900 ${t.text.length > 4 ? 37 : 46}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.text, CW / 2, CH / 2 + 11, CW - 16);
    g.restore(); return i;
  }
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    if (this.cells.size > COLS * ROWS - 40) this.cells.clear();
    const n = this.tags.size, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint16Array(n * 6), v = new THREE.Vector3(); let k = 0;
    for (const t of this.tags.values()) {
      const i = this.cell(t), x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
      corner.forEach(([p, a, b], j) => { v.copy(p).applyMatrix4(t.matrix).toArray(pos, k * 12 + j * 3); uv[k * 8 + j * 2] = (x + a * CW) / SIZE; uv[k * 8 + j * 2 + 1] = 1 - (y + (1 - b) * CH) / SIZE; });
      idx.set([0, 1, 2, 0, 2, 3].map(q => q + k * 4), k * 6); k++;
    }
    this.mesh.geometry.dispose(); const g = this.mesh.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (this.repaint) { this.repaint = false; this.tex.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.mesh.parent?.remove(this.mesh); }
}
