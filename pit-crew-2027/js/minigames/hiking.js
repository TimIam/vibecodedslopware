import { text } from '../font.js';
import { canvas, rect } from '../gfx.js';
import { locationArt, clamp, hash, ease, sin, cos, abs, disc, stroke, pi } from './holiday.js';
import { trail, ford, summit, places, region } from './highlands.js';
import woodland from './woodland.js';
import { glen } from './glen.js';

const cream = '#fff4d4',
  gold = '#ffd059',
  ink = '#081d23',
  slate = '#102833e8';
function hares() {
  return [83, 317, 610, 847, 989, 1462, 1740, 2014, 2585, 2738, 3030, 3280].map((p, i) => {
    const side = i % 2 ? -1 : 1;
    return { p, side, x: trail(p) + side * 12, flee: false };
  });
}
function flock() {
  const animals = [];
  for (const [base, n, sheep] of [
    [140, 5, true],
    [410, 4, true],
    [805, 2, false],
    [1590, 4, false],
    [1920, 4, false],
    [2330, 3, true],
    [2730, 3, false],
    [3120, 7, true],
  ]) {
    for (let i = 0; i < n; i++) {
      const p = base + hash(i + base) * 81;
      const side = i % 2 ? 1 : -1;
      const x = trail(p) + side * (20 + hash(i + base + 31) * 54);
      animals.push({ x, p, sheep, flip: side < 0, side, s: 'graze', origin: x });
    }
  }
  return animals;
}
export default function make(ctx) {
  const view = locationArt();
  if (!view) return woodland(ctx);
  const { g, A, done } = ctx,
    renderer = glen(view);
  const s = {
    p: 0,
    x: trail(0),
    clock: 0,
    t: 0,
    yaw: 0,
    dist: 0,
    walk: 0,
    focus: 0,
    pan: 0,
    tilt: 0,
    animals: flock(),
    hares: hares(),
  };
  let mode = 'walk',
    auto = false,
    zone = 0,
    notice = 0,
    flash = 0,
    print = false,
    wait = false,
    thumb = -1;
  let hint = 7;
  const shots = [],
    visited = new Set([0]);
  const label = (str, x, y, c = cream, size = 1, align = 'left') => text(g, str, x, y, c, { scale: size, align });
  function button(x, y, w, word, hot = false) {
    rect(g, x, y, w, 21, hot ? gold : slate);
    rect(g, x, y, w, 1, hot ? cream : '#92b2b7');
    label(word, x + w / 2, y + 7, hot ? ink : cream, 1, 'center');
  }
  function change(to) {
    mode = to;
    auto = false;
    wait = false;
    thumb = -1;
    s.pan = s.tilt = 0;
    A.sfx('move');
  }
  function walk(io, dt) {
    const k = (code, arrow) => +(io.held('Key' + code) || io.held('Arrow' + arrow));
    let dx = k('D', 'Right') - k('A', 'Left') || io.axis(1, 0),
      dp = k('W', 'Up') - k('S', 'Down') || -io.axis(0, 1);
    if (dx || dp) {
      auto = wait = false;
    }
    const oldP = s.p,
      oldX = s.x;
    const n = Math.max(1, Math.hypot(dx, dp)),
      speed = (io.held('ShiftLeft') ? 102 : 64) * dt;
    const target = trail(s.p);
    if (auto) {
      const offset = target - s.x;
      dx = clamp(abs(offset) / 14) * Math.sign(offset);
      dp = 1 - abs(dx);
    }
    let p = Math.max(0, Math.min(summit, oldP + (dp * speed) / n));
    const x = oldX + (dx * speed) / n;

    // Walking straight ahead follows the winding track. Free steering
    // preserves the current lateral offset until the player turns back.

    const side = x + (trail(p) - trail(oldP)) * ease((57 - abs(oldX - trail(oldP))) / 26);
    const offset = side - trail(p);
    const limit = 11 + 112 * ease((abs(p - ford) - 96) / 65);
    const edge = Math.min(limit, 102);
    s.x = trail(p) + Math.max(-edge, Math.min(edge, offset));
    s.x = Math.max(
      s.x,
      trail(p) - edge + (trail(2440) - 41 - trail(p) + edge) * ease((183 - abs(p - 2440)) / 111),
    );
    if (abs(s.x - trail(p)) > 12 && !auto) {
      [s.x, p] = renderer.avoid(s.x, p);
    }
    s.p = Math.max(0, Math.min(summit, p));
    if (s.p >= summit) auto = false;
    const ux = s.x - oldX,
      up = p - oldP,
      d = Math.hypot(ux, up);
    if (d > 0.001) {
      const yaw = Math.atan2(-ux, up);
      s.yaw += Math.atan2(sin(yaw - s.yaw), cos(yaw - s.yaw)) * Math.min(1, dt * 11);
      s.dist += d;
    }
    s.walk += (clamp(d / (dt * 43)) - s.walk) * Math.min(1, dt * 16);
    const next = region(s.p);
    if (next !== zone) {
      zone = next;
      if (!visited.has(zone)) {
        visited.add(zone);
        notice = 4.2;
        A.sfx('blip', 680);
      }
    }
    for (const a of s.hares) {
      a.flee = Math.hypot(s.x - a.x, s.p - a.p) < 45;
      if (a.flee) a.x += a.side * dt * 61;
    }
    for (const a of s.animals) {
      const near = Math.hypot(s.x - a.x, p - a.p);
      if (near < (a.sheep ? 28 : 49) && a.s === 'graze') {
        a.s = 'flee';
        a.flip = a.side < 0;
      }
      if (a.s === 'flee') {
        a.x += a.side * dt * (a.sheep ? 30 : 64);
        if (abs(a.x - a.origin) > 60 || near > 95) a.s = 'graze';
      }
    }
  }
  function albumInput(io, hit) {
    if (io.pressed('Escape') || io.pressed('KeyJ') || hit(9, 256, 112, 28)) {
      if (thumb >= 0) thumb = -1;
      else change('walk');
      return;
    }
    if (!shots.length) return;
    if (thumb >= 0 && (io.pressed('KeyS') || hit(401, 256, 106, 28))) {
      const a = shots[thumb],
        link = document.createElement('a');
      link.download = 'Pit Crew 27 - ' + a.name + ' ' + a.time.replace(':', '-') + '.png';
      link.href = a.im.toDataURL('image/png');
      link.click();
      A.sfx('ding');
      return;
    }
    if (io.pressed('ArrowRight')) thumb = (thumb + 1) % shots.length;
    else if (io.pressed('ArrowLeft')) thumb = (Math.max(0, thumb) + shots.length - 1) % shots.length;
    else if (io.pressed('Enter') || io.pressed('Space')) thumb = thumb >= 0 ? -1 : 0;
    else if (io.mouse.clicked) {
      if (thumb >= 0) thumb = -1;
      else
        shots.forEach((a, i) => {
          if (hit(21 + 159 * (i % 3), 55 + 97 * Math.floor(i / 3), 149, 93)) thumb = i;
        });
    }
  }
  function update(dt, io) {
    const m = io.mouse;
    const hit = (x, y, w, h = 23) => m.clicked && m.x >= x && m.y >= y && m.x < x + w && m.y < y + h;
    const key = (k) => io.pressed(k);
    if (mode === 'journal') {
      albumInput(io, hit);
      return;
    }
    s.clock += dt;
    flash = Math.max(0, flash - dt);
    notice -= dt;
    hint -= dt;
    if (key('KeyJ') || hit(405, 258, 100)) {
      change('journal');
      return;
    }
    if (mode === 'end' || s.t >= 1) {
      if (key('Enter') || hit(193, 214, 128)) {
        Object.assign(s, { p: 0, x: trail(0), dist: 0, t: 0, walk: 0, yaw: 0, animals: flock(), hares: hares() });
        zone = 0;
        visited.clear();
        visited.add(0);
        hint = 6;
        change('walk');
      } else mode = 'end';
      return;
    }
    const camera = mode === 'camera';
    s.focus += ((camera ? 1 : 0) - s.focus) * Math.min(1, dt * 10);
    if (camera) {
      if (key('Escape') || key('KeyC') || hit(6, 258, 104)) {
        change('walk');
        return;
      }
      const turn = +io.held('ArrowRight') - io.held('ArrowLeft') + io.axis(1, 0);
      const vertical = +io.held('ArrowDown') - io.held('ArrowUp') + io.axis(0, 1);
      s.tilt = Math.max(-0.113, Math.min(0.14, s.tilt + vertical * dt * 0.16));
      s.pan = Math.max(-49, Math.min(49, s.pan + turn * dt * 53));
      if (key('Space') || key('Enter') || hit(199, 256, 116)) {
        print = true;
        s.focus = 1;
      }
      return;
    }
    if (key('KeyC') || hit(298, 258, 101)) {
      change('camera');
      return;
    }
    if (key('Space') || hit(8, 258, 122)) {
      if (s.p >= 3350) wait = !wait;
      else auto = !auto;
      A.sfx('select');
    }
    walk(io, dt);
    s.t = clamp(s.t + (dt * (wait ? 13 : 1)) / 180);
    if (s.t >= 1) {
      change('end');
      A.sfx('ding');
      done();
    }
  }

  function stamp() {
    const mins = Math.floor(1050 + s.t * 300);
    return Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0');
  }
  function picture() {
    const [im, b] = canvas(896, 504);
    b.drawImage(g.canvas, 0, 0, 896, 504);
    shots.push({ im, time: stamp(), name: places[zone].name });
    if (shots.length > 6) shots.shift();
    print = false;
    flash = 0.23;
    A.sfx('tick');
    A.sfx('good');
  }
  function journal() {
    rect(g, 0, 0, 512, 288, '#0e282c');
    if (thumb >= 0) {
      const a = shots[thumb];
      g.drawImage(a.im, 0, 0, 512, 288);
      rect(g, 125, 259, 264, 21, slate);
      button(401, 259, 104, 'S   SAVE PNG', true);
      label(a.name + '    /    ' + a.time, 257, 266, cream, 1, 'center');
    } else {
      label('TRAIL JOURNAL', 19, 14, gold, 1.6);
      label('LOCHVIEW    /    LAST SIX PHOTOS', 19, 35);
      for (let i = 0; i < 6; i++) {
        const x = 21 + 159 * (i % 3),
          y = 55 + 97 * Math.floor(i / 3),
          a = shots[i];
        rect(g, x, y, 149, 93, a ? '#fff5d7' : '#18373b');
        if (a) {
          g.drawImage(a.im, x + 3, y + 3, 143, 77);
          label(a.name, x + 5, y + 82, ink, 0.88);
          label(a.time, x + 144, y + 82, ink, 0.86, 'right');
        } else label('0' + (i + 1), x + 74, y + 41, '#73938d', 1.4, 'center');
      }
      label(
        shots.length ? 'SELECT A PHOTO TO ENLARGE' : 'PRESS C ON THE TRAIL TO TAKE A PHOTO',
        311,
        266,
        cream,
        1,
        'center',
      );
    }
    button(9, 259, 105, 'ESC   BACK');
  }
  function hud() {
    const name = places[zone].name;
    if (mode === 'camera') {
      for (const x of [21, 491])
        for (const y of [36, 243]) {
          stroke(g, cream, 1, [x + (x < 50 ? 19 : -19), y], [x, y], [x, y + (y < 50 ? 19 : -19)]);
        }
      label('LOCHVIEW   /   ' + stamp(), 20, 15, cream);
      button(7, 259, 101, 'C   BACK');
      button(200, 258, 113, 'SPACE   SNAP', true);
      label('PAN / TILT', 357, 266, cream, 0.91, 'center');
      if (flash > 0) {
        g.globalAlpha = flash / 0.23;
        rect(g, 0, 0, 512, 288, cream);
        g.globalAlpha = 1;
      }
    } else if (mode === 'end') {
      rect(g, 116, 109, 280, 137, slate);
      label('NIGHTFALL', 256, 127, gold, 2, 'center');
      label('Time to head back.', 256, 154, cream, 1.2, 'center');
      label(visited.size + ' / 7 PLACES     ' + shots.length + ' PHOTOS', 256, 185, cream, 1, 'center');
      button(193, 214, 128, 'ENTER   REPLAY', true);
    } else {
      rect(g, 9, 8, 157, 32, slate);
      rect(g, 9, 8, 3, 32, gold);
      label(name, 18, 14, cream, 1.16);
      label(stamp(), 157, 15, gold, 0.95, 'right');
      stroke(g, '#6a9394', 1.7, [19, 32], [156, 32]);
      for (let i = 0; i < places.length; i++)
        disc(g, 19 + (137 * places[i].from) / summit, 32, 1.9, visited.has(i) ? gold : cream);
      disc(g, 19 + (137 * s.p) / summit, 32, 3.2, gold);
      if (notice > 0 || hint > 0) {
        const msg = notice > 0 ? places[zone].note : 'WASD OR DRAG   WALK     /     SHIFT   JOG';
        rect(g, 94, 226, 324, 20, slate);
        label(msg, 256, 233, cream, 1, 'center');
      }
      button(
        8,
        259,
        121,
        s.p >= 3350 ? (wait ? 'SPACE   RESUME' : 'SPACE   REST') : auto ? 'SPACE   STOP' : 'SPACE   FOLLOW',
        auto || wait,
      );
      button(298, 259, 100, 'C   CAMERA');
    }
    button(405, 259, 99, 'J   JOURNAL ' + shots.length);
  }
  function draw() {
    if (mode === 'journal') return journal();
    renderer.render(g, s);
    if (print) picture();
    hud();
  }
  return {
    enter() {},
    update,
    draw,
    leave() {
      renderer.dispose();
    },
    get hiking() {
      return { p: s.p, x: s.x, mode, zone, shots: shots.length, auto, wait, time: s.t };
    },
    get joystick() {
      return mode === 'walk';
    },
    get inRoom() {
      return mode === 'walk' || mode === 'end';
    },
  };
}
