// Model files drawn as instances (the dungeon kit, the city kit): which material each part of a GLB gets.
// A part names its material (docs/ART-2.md): srf_* / srfw_* come from the shared surface library (js/surfaces.js
// dress()), glow_* are shared by name and brighten at night, water is the props' water, anything else is painted
// vertex colour (MATS.env). Everything keeps the see-through window round the hero.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MATS, glowMats, seeThrough } from './scenery-scatter.js';

// The library may not be there (an older branch): then srf_* shows as plain vertex colour, as the guide promises.
let dress = null;
const library = import('./surfaces.js').then(m => { dress = m.dress || null; }, () => {});

const byName = new Map();
export function partMaterial(mat) {
  const name = mat?.name || 'env', ds = mat?.side === THREE.DoubleSide, key = name + (ds ? '|2' : '');
  if (name.startsWith('glow_')) { if (!glowMats.has(name)) { mat.userData.base = mat.emissiveIntensity; glowMats.set(name, seeThrough(mat)); } return glowMats.get(name); }
  if (name === 'water') return MATS.water;
  if (byName.has(key)) return byName.get(key);
  let use = null;
  if (/^srfw?_/.test(name) && dress) { try { use = dress(mat, { instanced: true }) || null; } catch (e) { console.warn('scenery: surface', name, e?.message || e); } }
  use = use ? seeThrough(use) : ds || name === 'env_ds' ? MATS.env_ds : MATS.env;
  byName.set(key, use);
  return use;
}

// A GLB as { node name -> [{ geometry, material, glow, src }] }: its top-level nodes are its models, each with its
// parts in the node's own space. src is the material as the file has it.
const files = new Map();
export function loadParts(file) {
  if (files.has(file)) return files.get(file);
  const p = Promise.all([library, new Promise(res => new GLTFLoader().load(new URL(`../assets/blockout/${file}.glb`, import.meta.url).href, res, undefined, () => res(null)))]).then(([, g]) => {
    const out = new Map();
    if (!g) return out;
    for (const node of g.scene.children) {
      const list = [], inv = new THREE.Matrix4();
      node.position.set(0, 0, 0); node.updateMatrixWorld(true); inv.copy(node.matrixWorld).invert();
      node.traverse(m => {
        if (!m.isMesh) return;
        const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const same = local.equals(new THREE.Matrix4()), geometry = same ? m.geometry : m.geometry.clone().applyMatrix4(local);
        geometry.userData.shared = true;
        list.push({ geometry, material: partMaterial(m.material), glow: !!m.material.name?.startsWith('glow_'), src: m.material });
      });
      out.set(node.name, list);
    }
    return out;
  });
  files.set(file, p);
  return p;
}
