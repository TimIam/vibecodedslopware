// A single optional asset, shared across the world, shop and Handbook.
// Local Y points along a haft. Each motion pivot is in the model's own metres.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SIEGE_GEAR } from './siege/art/gear/index.js';
import { siegeModel } from './siege/art/gear/kit.js';
import { standModel } from './siege/art/gear/wear.js';

let parts, pending;
export function loadLegends() {
  return pending ||= new GLTFLoader().loadAsync(new URL('../assets/blockout/legends.glb', import.meta.url).href).then(({ scene }) => {
    parts = new Map();
    scene.traverse(m => {
      if (!m.isMesh) return;
      m.geometry.userData.shared = true;
      m.castShadow = true;
      parts.set(m.name, m);
    });
    return true;
  }).catch(() => false); // retain the normal gear on clients missing this art pack
}

const pivots = {
  leg_velvet_rope: [0,.22,.21], leg_override_key: [0,.52,0],
  leg_five_finger_discount: [0,-.14,0], leg_tagwell_price_gun: [.29,.10,0],
  leg_first_morning_chime: [0,-.09,0], leg_corralbreaker: [0,.62,0],
  leg_best_before: [0,.81,0], leg_ledger_abridged: [.08,-.09,.12],
  leg_bag_holding_on: [0,.05,.2],
};
export function legendModel(id) {
  if (SIEGE_GEAR[id]) return SIEGE_GEAR[id].wear ? standModel(SIEGE_GEAR[id]) : siegeModel(SIEGE_GEAR[id]);
  const a = parts?.get(id + '__body'), b = parts?.get(id + '__motion');
  if (!a || !b) return null;
  const node = new THREE.Group(), pivot = new THREE.Group(), body = a.clone(), detail = b.clone();
  node.name = id;
  // Stealth changes opacity on the wearer. Only geometry is shared.
  body.material = a.material.clone();
  detail.material = b.material.clone();
  detail.material.emissive.setHex(id === 'leg_best_before' ? 0x9133fc : id === 'leg_lost_and_found' ? 0xff143d : 0xff9938);
  if (pivots[id]) pivot.position.fromArray(pivots[id]);
  detail.position.copy(pivot.position).negate();
  pivot.add(detail);
  node.add(body, pivot);
  function animate(t, walk = 0, attack = 1, cast = 0) {
    const hit = Math.max(0, 1 - Math.abs(attack - .43) * 3);
    const power = Math.max(hit, cast);
    const sway = Math.sin(t * 3) * .075 + Math.sin(t * 8) * walk * .18;
    detail.material.emissiveIntensity = .055 + .045 * Math.sin(t * 3) + power * .38;
    switch (id) {
      case 'leg_velvet_rope': pivot.rotation.x = sway * .5 - power * .36; break;
      case 'leg_final_cut': pivot.position.y = .13 * Math.sin(t * 2.8) - .08 * hit; break;
      case 'leg_override_key': pivot.rotation.y = t * 1.3 + power * 1.1; break;
      case 'leg_five_finger_discount': pivot.rotation.z = sway * 1.6 + hit * .72; break;
      case 'leg_tagwell_price_gun': pivot.scale.y = .6 + hit * .64; pivot.rotation.z = sway - hit * .46; break;
      case 'leg_first_morning_chime': pivot.rotation.x = sway + Math.sin(t * 17) * power * .43; break;
      case 'leg_lost_and_found': pivot.position.y = .04 + .031 * Math.sin(t * 3.4) + .1 * power; break;
      case 'leg_corralbreaker': pivot.rotation.y = Math.sin(t * 4) * .21 + walk * .28 + hit * .52; break;
      case 'leg_best_before': pivot.rotation.z = Math.PI * (Math.floor(t / 4) + .5 - .5 * Math.cos(Math.PI * Math.min(1,t % 4)) + cast); break;
      case 'leg_ledger_abridged': pivot.rotation.z = sway * 1.5 - power * .46; break;
      case 'leg_register_first_sale': pivot.position.z = .11 * Math.max(0, Math.sin(t * 1.7)) ** 4; break;
      case 'leg_bag_holding_on': pivot.rotation.z = sway * .9 + hit * .27; break;
      case 'leg_pocket_rocks': pivot.rotation.z = sway * .65 + .15 * power; break;
    }
  }
  animate(0);
  return { node, animate };
}
