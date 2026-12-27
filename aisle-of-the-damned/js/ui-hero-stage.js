// The hero on the character screens: the one you picked from your list, in the gear it wears, or the one you are
// making, in a new hire's kit. It walks on the spot on a turntable of shop floor and turns slowly; drag to turn it.
//
//   const stage = heroStage();          // one per page, made when the first of these screens opens
//   stage.mount(host);                  // move it into this element (the screens redraw their HTML)
//   stage.show({ cls, race, look, bag });      // or fresh: true, a new hire's clothes, or level: n, a guess for that level
//   stage.stop();                       // the world has opened: give the graphics card its memory back
//
// It has a small renderer of its own, because the world's canvas lies under the menu. It draws thirty times a second
// at most, and only while it can be seen.
import * as THREE from 'three';
import { spawn, release } from './models.js';
import { classLook } from './chars.js';

const WALK = 1.7, TURN = 0.34, FACING = 0.42;      // metres a second, radians a second, how it stands when it comes in
const TILE = 0.62, DISC = 1.25;                    // metres

// two tiles by two, light and dark, with a worn grey line between them
function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#2f6a58' : '#e6d9b4'; g.fillRect(x * 64, y * 64, 64, 64); }
  g.strokeStyle = '#1b3a31'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); g.strokeRect(64, -9, 99, 146); g.strokeRect(-9, 64, 146, 99);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function fadeTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, v] of stops) r.addColorStop(at, v);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

let one = null;
export const heroStage = () => (one ||= make());

function make() {
  const el = document.createElement('div');
  el.className = 'hero-stage'; el.setAttribute('role', 'img');
  el.innerHTML = '<p class="hs-cap"><b></b><small></small></p>';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let renderer = null, scene, camera, tiles, hero = null, actor = null, wanted = '', turn = 0, yaw = FACING, drag = null, last = 0, running = false, broken = false, drawn = 0;

  function open() {
    if (renderer || broken) return !!renderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch { broken = true; el.classList.add('none'); return false; }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    const key = new THREE.DirectionalLight(0xffefd6, 2.9), rim = new THREE.DirectionalLight(0xbde3ff, 2.7);
    key.position.set(3, 5, 4); rim.position.set(-3, 3, -4);
    scene.add(key, rim, new THREE.HemisphereLight(0xfff3eb, 0x9587be, 1.7));
    tiles = floorTexture(); tiles.repeat.setScalar(DISC / TILE);
    const disc = new THREE.PlaneGeometry(DISC * 2, DISC * 2).rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: tiles, alphaMap: fadeTexture([[0, '#fff'], [0.72, '#fff'], [0.98, '#000'], [1, '#000']]), transparent: true, depthWrite: false }));
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: fadeTexture([[0, '#0a1512b0'], [0.5, '#0a151266'], [1, '#0a151200']]), transparent: true, depthWrite: false }));
    floor.renderOrder = -2; shade.renderOrder = -1; shade.position.y = 0.004;
    scene.add(floor, shade);
    el.prepend(renderer.domElement);
    return true;
  }
  function frameUp() {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), w = Math.round(box.width * dpr), h = Math.round(box.height * dpr), c = renderer.domElement;
    if (c.width !== w || c.height !== h) renderer.setSize(w, h, false);
    // the whole hero with room for a raised weapon over the head and the name under the feet, and the arms' reach whatever the shape of the box
    const tall = actor?.tall || 1.8, name = Math.min(0.3, el.querySelector('.hs-cap').offsetHeight * 0.74 / (el.offsetHeight || 1)), half = Math.max(tall * 0.62 / (1 - name), 1.02 / (w / h));
    camera.aspect = w / h;
    const far = half / Math.tan(camera.fov * Math.PI / 360) + 0.4, mid = half * (1 - 2 * name) - tall * 0.05;
    camera.position.set(0, mid + far * 0.16, far * 0.987); camera.lookAt(0, mid, 0);
    camera.updateProjectionMatrix();
    return true;
  }
  function draw(dt) {
    if (!frameUp()) return;
    const move = !still.matches;
    if (hero) {
      hero.rotation.y = yaw + turn;
      if (actor) { actor.force = { speed: move ? WALK : 0, life: true }; if (move || drawn < 3) actor.update(Math.max(dt, 0.001), true); }
      if (move) {      // the floor goes by under the feet, the other way
        const d = WALK * dt / (TILE * 2), a = hero.rotation.y;
        tiles.offset.x = (tiles.offset.x + Math.sin(a) * d) % 1; tiles.offset.y = (tiles.offset.y - Math.cos(a) * d) % 1;
        if (!drag) turn += TURN * dt;
      }
    }
    renderer.render(scene, camera);
    drawn++;
  }
  const visible = () => el.isConnected && el.getClientRects().length > 0 && !document.hidden && document.querySelector('#loading')?.classList.contains('hidden') !== false;
  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    if (now - last < 32) return;
    const dt = Math.min(0.08, (now - last) / 1000); last = now;
    if (visible()) draw(dt);
  }
  function drop() { if (hero) { scene.remove(hero); release(hero); } hero = actor = null; }

  el.addEventListener('pointerdown', e => { drag = [e.clientX, yaw]; try { el.setPointerCapture(e.pointerId); } catch { } });
  el.addEventListener('pointermove', e => { if (drag) yaw = drag[1] + (e.clientX - drag[0]) * 0.012; });
  for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => { drag = null; });

  return {
    el,
    caption(name, line) { el.querySelector('b').textContent = name; el.querySelector('small').textContent = line; el.setAttribute('aria-label', name + ', ' + line); },
    mount(host) { if (host && el.parentNode !== host) host.prepend(el); },
    show(who) {
      if (!who?.cls || !open()) return;
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
      const look = who.look || classLook(who.cls, who.fresh ? 0 : Math.min(4, Math.floor((who.level || 1) / 6)), 3);
      const model = who.cls + '|' + (who.race || ''), wear = g => { g.userData.look = look; g.userData.legendBag = !!who.bag; };
      if (hero && hero.userData.stage === model) { wanted = model; el.classList.remove('wait'); wear(hero); drawn = 0; return; }      // the same person, other clothes
      const token = wanted = model + '|' + Math.random();
      el.classList.add('wait');
      // the one on show stays until the next one is ready
      const next = spawn('hero_' + who.cls, { race: who.race, onLoad: async inst => {
        const mine = () => wanted === token && renderer;
        if (!mine()) { release(next); return; }
        next.userData.stage = model; wear(next);
        const a = inst ? next.userData.char : null;
        if (a) { a.force = { speed: WALK, life: true }; a.update(1 / 60, true); }
        try { await renderer.compileAsync(next, camera, scene); } catch { }
        if (!mine()) { release(next); return; }
        drop(); hero = next; actor = a; drawn = 0; scene.add(hero);
        if (!drag) { yaw = FACING; turn = 0; }      // everybody comes in facing you
        el.classList.remove('wait');
        if (visible()) draw(0.001);
      } });
    },
    stop() {
      running = false; wanted = '';
      if (renderer) { drop(); scene.traverse(o => { o.geometry?.dispose?.(); o.material?.map?.dispose(); o.material?.alphaMap?.dispose(); o.material?.dispose?.(); }); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); renderer = null; }
      el.remove();
    },
    // tests: who is up there, what it wears and which way it faces
    state: () => ({ on: running, model: hero?.userData.stage || null, look: hero?.userData.look || null, bag: !!hero?.userData.legendBag, yaw: +(yaw + turn).toFixed(3), walking: +(actor?.speed || 0).toFixed(2), waiting: el.classList.contains('wait'), drawn }),
  };
}
