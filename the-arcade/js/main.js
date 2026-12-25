// The Arcade: puts the room together and runs the things around it (panel, machine list, playing).
import * as THREE from 'three';
import { loadGames } from './games.js';
import { layout, buildCabinets, SCREEN_CENTER, HITBOX } from './cabinets.js';
import { buildHall, environment, FOG } from './hall.js';
import { createPipeline } from './post.js';
import { createWalker, lookAngles } from './controls.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const touch = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = touch || (navigator.hardwareConcurrency || 8) <= 4;
const NO_FRAME = new Set(['live']); // vercel.json forbids framing these, so they open as a page
const SPOT = 'slop-arcade-spot';

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const progress = (v, note) => {
  $('bar').style.width = `${Math.round(v * 100)}%`;
  if (note) $('loading-note').textContent = note;
};

// Without 3D (or if something broke), the floor is still a list of games.
function fallback(games, why) {
  console.warn('arcade:', why);
  $('loading').hidden = true;
  $('hud').hidden = true;
  const list = $('fallback');
  list.hidden = false;
  list.append(el('h1', '', 'The Arcade'), el('p', '', "This browser can't draw the 3D room, so here is every machine as a list."));
  const ul = el('ul');
  for (const g of games) {
    const a = el('a', '', g.name);
    a.href = g.href;
    const li = el('li');
    li.append(a, el('span', '', g.tag));
    ul.append(li);
  }
  if (!games.length) {
    const a = el('a', '', 'Go to the home page');
    a.href = '/';
    list.append(a);
  }
  list.append(ul);
}

async function boot() {
  let games = [];
  try {
    progress(0.05, 'Wheeling in the machines…');
    games = await loadGames();
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return fallback(games, 'no WebGL2');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    await start(games);
  } catch (err) {
    console.error(err);
    fallback(games, err.message);
  }
}

async function start(games) {
  const plan = layout(games);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.domElement.setAttribute('aria-label', 'A 3D arcade. Use the Machines button for a list of every game.');
  renderer.domElement.tabIndex = 0;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG.color);
  scene.fog = FOG;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 80);
  const envMap = environment(renderer);
  const pipeline = createPipeline(renderer, { lowPower });
  const audio = createAudio();

  // Fonts with a display face should be ready before anything is painted.
  await document.fonts?.ready;
  progress(0.15, 'Plugging them in…');
  const hall = buildHall({ scene, plan, envMap, lowPower });
  const cabinets = await buildCabinets({
    scene, plan, envMap, fog: FOG, lowPower,
    progress: (v) => progress(0.25 + v * 0.75, 'Warming up the screens…'),
  });

  let ratio = Math.min(devicePixelRatio || 1, lowPower ? 1.25 : 1.75);
  function resize() {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    pipeline.setSize(Math.round(w * ratio), Math.round(h * ratio));
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.9 ? 76 : 60;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  // ---------------------------------------------------------------- state
  let mode = 'walk'; // walk, focus, diving, play
  let current = null, fade = 1, fadeTo = 0, playing = null;

  const centre = (m) => new THREE.Vector3(m.x, 0, m.z);
  const ahead = (m, d, y) => centre(m).addScaledVector(m.front, d).setY(y);
  const screenAt = (m) => ahead(m, SCREEN_CENTER.z, SCREEN_CENTER.y);

  // Where to stand so the whole machine fits, above the panel along the bottom.
  function viewOf(m) {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
    const d = THREE.MathUtils.clamp(0.47 / half + 0.15, 1.46, 1.9);
    const to = ahead(m, d, 1.55);
    const target = screenAt(m);
    target.y -= camera.aspect < 0.9 ? 0.3 : 0.1;
    return { to, heading: lookAngles(to, target) };
  }

  const walker = createWalker({
    camera, plan, calm, dom: renderer.domElement,
    on: {
      touched: () => audio.start(),
      moved: () => { audio.start(); if (mode === 'focus') leave(false); hideHint(); },
      pick,
      hover,
      key: onKey,
      button: onButton,
    },
  });

  // ---------------------------------------------------------------- the panel at a machine
  const panel = $('panel');
  function fillPanel(m) {
    const g = m.game;
    panel.style.setProperty('--zone', m.zone.color);
    $('panel-zone').textContent = `${m.zone.name}${g.isNew ? ' · New' : ''}`;
    $('panel-name').textContent = g.name;
    $('panel-blurb').textContent = g.blurb;
    $('panel-tag').textContent = g.tag;
    $('panel-page').href = g.href;
    $('panel-play').textContent = /screensaver|addon|windows/i.test(`${g.tag} ${m.zone.name}`) ? '▶ Take a look' : '▶ Insert coin';
    panel.hidden = false;
  }

  function focus(m, opts) {
    if (mode === 'play' || mode === 'diving') return;
    hideHint();
    const same = current === m && mode === 'focus';
    mode = 'focus';
    current = m;
    $('tip').hidden = true;
    fillPanel(m);
    cabinets.highlight(m);
    cabinets.sharpen(m);
    history.replaceState(history.state, '', `#m=${m.game.slug}`);
    if (!same) audio.select();
    const view = viewOf(m);
    walker.go(view.to, view.heading, opts);
  }

  function leave(step = true) {
    if (mode !== 'focus') return;
    const m = current;
    mode = 'walk';
    panel.hidden = true;
    cabinets.highlight(null);
    cabinets.sharpen(null);
    history.replaceState(history.state, '', location.pathname);
    if (step) {
      audio.back();
      const to = ahead(m, 2.1, 1.62);
      if (walker.solid(to.x, to.z)) to.copy(ahead(m, 1.55, 1.62));
      walker.go(to, { yaw: walker.heading.yaw, pitch: -0.04 }, { duration: 0.6 });
    }
  }

  const step = (by) => {
    const list = plan.machines;
    const i = current ? (current.index + by + list.length) % list.length : 0;
    focus(list[i]);
  };

  // ---------------------------------------------------------------- playing on the machine
  const player = $('player');
  function count(path) {
    // track.js only counts top-level pages, so a game played on a cabinet is counted from here.
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || !navigator.sendBeacon) return;
    try { navigator.sendBeacon('/api/track', new Blob([JSON.stringify({ t: 'v', u: path })], { type: 'text/plain' })); } catch {}
  }
  function saveSpot() {
    const { yaw, pitch } = walker.heading;
    try { sessionStorage.setItem(SPOT, JSON.stringify({ x: walker.pos.x, z: walker.pos.z, yaw, pitch, slug: current?.game.slug })); } catch {}
  }

  async function play(m) {
    if (mode === 'diving' || mode === 'play') return;
    if (mode !== 'focus' || current !== m) focus(m);
    audio.start();
    audio.coin();
    mode = 'diving';
    panel.hidden = true;
    saveSpot();
    const to = ahead(m, 0.66, SCREEN_CENTER.y + 0.02);
    const dive = walker.go(to, lookAngles(to, screenAt(m)), { duration: 0.95 });
    setTimeout(() => { fadeTo = 1; }, calm ? 0 : 500);
    await dive;
    await new Promise((r) => setTimeout(r, calm ? 0 : 260));
    // Phones give a game the whole screen; so do pages that refuse to sit in a frame.
    if (NO_FRAME.has(m.game.slug) || (touch && Math.min(innerWidth, innerHeight) < 700)) {
      location.href = m.game.href;
      return;
    }
    open(m);
  }

  function open(m) {
    mode = 'play';
    playing = m;
    walker.lock(true);
    audio.mute(true);
    $('player-name').textContent = m.game.name;
    $('player-full').href = m.game.href;
    const frame = el('iframe');
    frame.title = m.game.name;
    frame.allow = 'fullscreen; autoplay; gamepad; clipboard-write; camera; microphone';
    frame.addEventListener('load', () => {
      try {
        const doc = frame.contentDocument;
        if (['/', '/the-arcade/'].includes(frame.contentWindow.location.pathname)) return history.back();
        // The game keeps its own top bar, so it lays out as usual; the bar is just slid out of sight.
        const bar = doc.querySelector('.site-topbar')?.offsetHeight || 0;
        frame.style.marginTop = `${-bar}px`;
        frame.style.height = `calc(100% + ${bar}px)`;
        frame.contentWindow.focus();
      } catch {}
    });
    frame.src = m.game.href;
    $('player-screen').replaceChildren(frame);
    player.hidden = false;
    history.pushState({ playing: m.game.slug }, '', `#play=${m.game.slug}`);
    count(m.game.href);
  }

  function close() {
    if (!playing) return;
    const m = playing;
    playing = null;
    $('player-screen').replaceChildren();
    player.hidden = true;
    walker.lock(false);
    audio.mute(false);
    audio.back();
    mode = 'walk';
    fade = 1;
    fadeTo = 0;
    focus(m);
    renderer.domElement.focus({ preventScroll: true });
  }
  $('player-close').addEventListener('click', () => history.back());
  addEventListener('popstate', () => { if (playing) close(); });
  addEventListener('pageshow', (e) => {
    // Back from a full-page game with the page kept alive: fade in where we were.
    if (e.persisted && mode === 'diving') {
      mode = 'focus';
      fadeTo = 0;
      if (current) { const v = viewOf(current); walker.go(v.to, v.heading); panel.hidden = false; }
    }
  });
  addEventListener('pagehide', saveSpot);

  // ---------------------------------------------------------------- pointing at things
  const ray = new THREE.Raycaster();
  const hit = new THREE.Vector3();
  const local = new THREE.Ray();
  function under(ndc) {
    ray.setFromCamera(ndc, camera);
    let best = null, distance = Infinity;
    for (const m of plan.machines) {
      local.copy(ray.ray).applyMatrix4(m.inverse);
      if (local.intersectBox(HITBOX, hit)) {
        const d = hit.distanceTo(local.origin);
        if (d < distance) { best = { machine: m }; distance = d; }
      }
    }
    for (const c of hall.clickables) {
      const [h] = ray.intersectObject(c.mesh);
      if (h && h.distance < distance) { best = { thing: c }; distance = h.distance; }
    }
    if (best) best.distance = distance;
    return best;
  }

  function pick(ndc) {
    if (mode === 'diving' || mode === 'play') return;
    hideHint();
    const found = under(ndc);
    if (found?.machine) {
      // A second click on the machine you are at puts the coin in.
      if (mode === 'focus' && found.machine === current) return play(current);
      return focus(found.machine);
    }
    if (found?.thing) {
      const { thing } = found;
      if (thing.machine) return thing.machine() && focus(thing.machine());
      audio.select();
      saveSpot();
      location.href = thing.href;
      return;
    }
    if (mode === 'focus') return leave();
    const floor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    if (floor && floor.distanceTo(ray.ray.origin) < 22 && !walker.solid(floor.x, floor.z)) {
      walker.go(new THREE.Vector3(floor.x, 1.62, floor.z), walker.heading);
    }
  }

  let hovered = null;
  function hover(ndc, e) {
    const found = ndc && !walker.gliding && mode !== 'play' && mode !== 'diving' ? under(ndc) : null;
    const m = found?.machine && found.distance < 16 ? found.machine : null;
    const thing = found?.thing;
    renderer.domElement.style.cursor = m || thing ? 'pointer' : 'grab';
    const tip = $('tip');
    const label = m && !(mode === 'focus' && m === current) ? m.game.name : thing?.label;
    tip.hidden = !label;
    if (label) {
      tip.textContent = label;
      tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${e.clientY + 16}px`;
    }
    if (m !== hovered) {
      hovered = m;
      if (m) audio.hover();
    }
    cabinets.highlight(m || (mode === 'focus' ? current : null));
  }

  // ---------------------------------------------------------------- machine list
  const directory = $('directory'), search = $('search');
  const rows = [];
  for (const zone of plan.zones) {
    const head = el('h3', '', zone.name);
    head.style.setProperty('--zone', zone.color);
    $('list').append(head);
    for (const m of plan.machines.filter((x) => x.zone === zone)) {
      const b = el('button', 'row');
      b.type = 'button';
      b.append(el('b', '', m.game.name), el('span', '', m.game.tag));
      b.addEventListener('click', () => { toggleList(false); focus(m); });
      $('list').append(b);
      rows.push({ b, head, text: `${m.game.name} ${m.game.tag} ${zone.name} ${m.game.blurb}`.toLowerCase() });
    }
  }
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    const heads = new Set();
    for (const r of rows) {
      r.b.hidden = !r.text.includes(q);
      if (!r.b.hidden) heads.add(r.head);
    }
    for (const h of $('list').querySelectorAll('h3')) h.hidden = !heads.has(h);
    $('none').hidden = heads.size > 0;
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') rows.find((r) => !r.b.hidden)?.b.click();
  });
  function toggleList(open = directory.hidden) {
    if (mode === 'diving' || mode === 'play') return;
    directory.hidden = !open;
    $('btn-list').setAttribute('aria-expanded', String(open));
    if (open) {
      search.value = '';
      search.dispatchEvent(new Event('input'));
      if (!touch) search.focus();
    } else renderer.domElement.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- buttons, keys, gamepad
  const surprise = () => {
    let m;
    do m = plan.machines[Math.floor(Math.random() * plan.machines.length)]; while (m === current && plan.machines.length > 1);
    focus(m);
  };
  $('btn-list').addEventListener('click', () => { audio.start(); toggleList(); });
  $('btn-close-list').addEventListener('click', () => toggleList(false));
  $('btn-surprise').addEventListener('click', () => { audio.start(); surprise(); });
  const soundLabel = () => {
    $('btn-sound').textContent = audio.on ? '🔊' : '🔇';
    $('btn-sound').setAttribute('aria-pressed', String(audio.on));
  };
  soundLabel();
  $('btn-sound').addEventListener('click', () => { audio.toggle(); soundLabel(); });
  const hdLabel = () => $('btn-hd').setAttribute('aria-pressed', String(pipeline.high));
  let chosen = false;
  $('btn-hd').addEventListener('click', () => {
    chosen = true;
    pipeline.setHigh(!pipeline.high);
    ratio = Math.min(devicePixelRatio || 1, pipeline.high ? 1.75 : 1);
    resize();
    hdLabel();
  });
  hdLabel();
  $('panel-play').addEventListener('click', () => current && play(current));
  $('panel-prev').addEventListener('click', () => step(-1));
  $('panel-next').addEventListener('click', () => step(1));
  $('panel-back').addEventListener('click', () => leave());
  $('panel-page').addEventListener('click', saveSpot);

  function onKey(e) {
    if (e.code === 'Escape') {
      if (!directory.hidden) toggleList(false);
      else leave();
      return true;
    }
    if (e.key === '/') { e.preventDefault(); toggleList(true); return true; }
    if (!directory.hidden) return true;
    if (mode === 'diving') return true;
    if (mode === 'focus') {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); step(e.code === 'ArrowLeft' ? -1 : 1); return true; }
      if ((e.code === 'Enter' || e.code === 'Space') && !e.target.closest('button, a')) { e.preventDefault(); play(current); return true; }
    } else if (e.code === 'Enter' && !e.target.closest('button, a')) {
      pick(new THREE.Vector2(0, 0));
      return true;
    }
    return false;
  }
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleList(false); });

  function onButton(i) {
    if (mode === 'play') return;
    audio.start();
    if (i === 0) mode === 'focus' ? play(current) : pick(new THREE.Vector2(0, 0));
    if (i === 1) directory.hidden ? leave() : toggleList(false);
    if (i === 4) step(-1);
    if (i === 5) step(1);
    if (i === 3) toggleList();
  }

  // Thumb stick for touch screens.
  if (touch) {
    const base = $('stick'), nub = base.firstElementChild;
    base.hidden = false;
    let id = null;
    const move = (e) => {
      const r = base.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const len = Math.max(1, Math.hypot(x, y));
      x /= len; y /= len;
      walker.stick.x = x;
      walker.stick.y = -y;
      nub.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
      if (mode === 'focus') leave(false);
    };
    const end = () => { id = null; walker.stick.x = walker.stick.y = 0; nub.style.transform = ''; };
    base.addEventListener('pointerdown', (e) => { id = e.pointerId; base.setPointerCapture(id); audio.start(); hideHint(); move(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  const hint = $('hint');
  hint.textContent = touch
    ? 'Drag to look · Stick to walk · Tap a machine'
    : 'Drag to look · WASD to walk · Click a machine';
  function hideHint() { hint.classList.add('gone'); }

  // ---------------------------------------------------------------- zone sign in the corner
  let zoneShown = null;
  function whereAmI() {
    const p = walker.pos;
    const z = plan.zones.find((n) => Math.sign(p.x || 1) === n.sign && p.z <= n.z0 + 1.2 && p.z >= n.z1 - 0.8);
    if (z === zoneShown) return;
    zoneShown = z;
    const where = $('where');
    where.textContent = z ? z.name : `${plan.machines.length} machines on the floor`;
    where.style.setProperty('--zone', z?.color || '#ff2d95');
  }

  // ---------------------------------------------------------------- loop
  let last = performance.now();
  let time = 0, frames = 0, spent = 0, checks = 0;
  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === 'play') return;
    time += dt;
    walker.update(dt);
    hall.update(time, dt, camera.position);
    cabinets.update(time);
    fade += (fadeTo - fade) * Math.min(1, dt * (fadeTo ? 9 : 3.5));
    pipeline.render(scene, camera, hall, time, fade);
    whereAmI();
    // If the first few seconds run badly, drop the reflections and some pixels.
    if (!chosen && checks < 2 && time > 3 && !document.hidden) {
      frames++;
      spent += dt;
      if (spent > 3) {
        checks++;
        if (frames / spent < 34) {
          if (pipeline.high) { pipeline.setHigh(false); hdLabel(); }
          ratio = Math.max(0.75, ratio * 0.75);
          resize();
        }
        frames = spent = 0;
      }
    }
  }
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });
  document.addEventListener('visibilitychange', () => { if (mode !== 'play') audio.mute(document.hidden); });

  // ---------------------------------------------------------------- doors open
  const all = cabinets.loaded().then(() => hall.paintLight());
  await Promise.race([all, new Promise((r) => setTimeout(r, 7000))]);
  progress(1, 'Open!');

  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(SPOT) || 'null'); } catch {}
  const asked = location.hash.match(/^#(?:m|play)=([\w-]+)/)?.[1];
  const wanted = plan.machines.find((m) => m.game.slug === asked);
  const returning = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && saved;
  history.replaceState(null, '', location.pathname);

  renderer.setAnimationLoop(frame);
  $('loading').classList.add('gone');
  setTimeout(() => { $('loading').hidden = true; }, 800);
  $('hud').hidden = false;

  if (returning) {
    const m = plan.machines.find((x) => x.game.slug === saved.slug);
    walker.place(saved.x, saved.z, saved.yaw, saved.pitch);
    if (m) focus(m, { instant: true });
  } else if (wanted) {
    walker.place(0, 1.5, 0);
    focus(wanted);
  } else {
    // Come in high by the door and settle to eye level.
    walker.place(0, plan.startZ + 1.6, 0, -0.34);
    walker.pos.y = 3.5;
    walker.go(new THREE.Vector3(0, 1.62, 1.7), { yaw: 0, pitch: -0.045 }, { duration: 3.4, arc: 0 });
  }

  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__arcade = {
      plan, walker, camera, renderer, pipeline, focus: (slug) => focus(plan.machines.find((m) => m.game.slug === slug), { instant: true }),
      play: (slug) => play(plan.machines.find((m) => m.game.slug === slug)),
      place(x, z, yaw = 0, pitch = 0) { leave(false); walker.place(x, z, yaw, pitch); },
      get mode() { return mode; },
      // Draw one frame now, for tests in a tab that is not animating.
      draw(seconds = 0.05) { for (let i = 0; i < Math.ceil(seconds / 0.05); i++) { walker.update(0.05); hall.update(time += 0.05, 0.05, camera.position); } cabinets.update(time); fade = fadeTo; pipeline.render(scene, camera, hall, time, fade); },
    };
  }
}

boot();
