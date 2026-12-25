// Preview uses the same skinned heroes and weapon poses as the world.
// Keep one small renderer and stop drawing as soon as the Handbook closes.
import * as THREE from 'three';
import { classLook } from './chars.js';
import { spawn, release } from './models.js';
import { loadLegends, legendModel } from './legend-models.js';

let renderer, active;
function studio() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(464, 500, false);
  }
  return renderer;
}
const angles = {
  leg_velvet_rope: -.05, leg_final_cut: -.78, leg_override_key: .18,
  leg_tagwell_price_gun: -.94, leg_ledger_abridged: -.5, leg_bag_holding_on: 2.82,
  leg_pocket_rocks: -.5, leg_lost_and_found: -.3, leg_corralbreaker: -.7, leg_best_before: -.7,
};
export async function previewLegend(host, id, def, player) {
  const token = active = {};
  const visible = () => active === token && host.isConnected && host.getClientRects().length;
  const stage = host.querySelector('.legend-stage');
  if (!await loadLegends() || !visible()) return;
  const r = studio(), canvas = r.domElement;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1.16,1.16,1.25,-1.25,.01,60);
  const key = new THREE.DirectionalLight(0xffefd6,2.9), rim = new THREE.DirectionalLight(0xbde3ff,2.7);
  key.position.set(3,5,4); rim.position.set(-3,3,-4);
  scene.add(key, rim, new THREE.HemisphereLight(0xfff3eb,0x9587be,1.7));
  const model = legendModel(id);
  if (!model) return;
  const bounds = new THREE.Box3().setFromObject(model.node), size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3()), extent = Math.max(size.y, Math.hypot(size.x,size.z));
  const stand = new THREE.Group();
  model.node.position.copy(center).negate();
  stand.add(model.node);
  scene.add(stand);
  let hero, actor, closeup = def.slot === 'shop_fixture', angle, drag, moved = false, time = 0, last = 0, walk = 0;
  const toggle = host.querySelector('[data-inspect]'), action = host.querySelector('[data-play]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!closeup) {
    const cls = def.class || player?.cls || 'bouncer';
    await new Promise(done => { hero = spawn('hero_' + cls, { race: player?.race, onLoad: done }); });
    if (!visible()) { release(hero); return; }
    actor = hero.userData.char;
    if (actor) {
      const look = classLook(cls, 4, 3);
      if (!def.class) for (const slot of ['main_hand','off_hand','instrument','ranged']) delete look[slot];
      if (def.base) look[def.slot] = { base: def.base, rarity: 'legendary', legendary: id };
      hero.userData.look = look;
      hero.userData.legendBag = def.slot === 'bag';
      actor.update(.016, true);
      scene.add(hero);
    } else closeup = true;
  }
  function frame() {
    angle = closeup ? .37 : angles[id] ?? -.48;
    stand.visible = closeup;
    if (hero) hero.visible = !closeup;
    const h = closeup ? 0 : actor.tall * (id === 'leg_first_morning_chime' ? .65 : .59);
    const reach = id === 'leg_first_morning_chime' ? 1.55 : ['leg_corralbreaker','leg_final_cut','leg_best_before'].includes(id) ? 1.6 : id === 'leg_ledger_abridged' ? 1.5 : 1.38;
    camera.zoom = closeup ? 1.94 / extent : 2.5 / (actor.tall * reach);
    camera.position.set(0,h + (closeup ? 2.1 : 1.2),8);
    camera.lookAt(0,h,0);
    camera.updateProjectionMatrix();
    toggle.hidden = !actor;
    toggle.textContent = closeup ? 'On character' : 'Inspect item';
    action.textContent = closeup ? 'Turn' : def.class ? 'Play action' : 'Walk';
  }
  const play = () => {
    if (closeup) angle += Math.PI / 2;
    else if (!def.class) walk = 2;
    else {
      actor.atkAlt = 1;
      actor.startAttack(id === 'leg_velvet_rope' ? 'bash' : actor.style.attack);
    }
  };
  toggle.onclick = () => { closeup = !closeup; frame(); };
  action.onclick = play;
  stage.onpointerdown = e => { drag = [e.clientX,angle]; moved = false; stage.setPointerCapture(e.pointerId); };
  stage.onpointermove = e => {
    if (!drag) return;
    moved ||= Math.abs(e.clientX - drag[0]) > 3;
    angle = drag[1] + (e.clientX - drag[0]) * .022;
  };
  stage.onpointerup = stage.onpointercancel = () => { drag = null; };
  stage.onclick = e => { if (!moved || !e.detail) play(); };
  stage.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation(); angle += e.key === 'ArrowLeft' ? -.36 : .36;
    }
  };
  frame();
  stage.replaceChildren(canvas);
  host.querySelector('.legend-controls').hidden = false;
  function tick(now) {
    if (!visible()) {
      if (hero) { scene.remove(hero); release(hero); }
      return;
    }
    requestAnimationFrame(tick);
    if (now - last < 32) return;
    const dt = Math.min(.08,(now - last) / 1000);
    last = now;
    if (!reduce) time += dt;
    if (closeup) {
      model.animate(time);
      stand.rotation.y = angle + .23 * Math.sin(time * .8);
    } else {
      hero.rotation.y = angle + .09 * Math.sin(time * .8);
      actor.force = walk > 0 ? { speed: 2.5 } : null;
      if (!reduce || actor.atk < 1 || walk > 0 || actor.speed > .02) actor.update(dt,true);
      walk = Math.max(0,walk - dt);
    }
    r.render(scene,camera);
  }
  tick(performance.now());
}
