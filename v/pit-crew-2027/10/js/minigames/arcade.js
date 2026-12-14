import { canvas, rect, ellipse } from '../gfx.js';
import { text } from '../font.js';
import { locationArt } from './holiday.js';
import { CABINETS } from './micro.js';
import { crane } from './crane.js';
import { pier, locations, inks } from './pier.js';

export const __session = { hi: {}, won: [], tokens: 5, change: 0, heap: null };
const titles = ['CHANGE', ...CABINETS.map((c) => c.title), 'CLAW & ORDER'];
const hints = [
  '',
  'MOVE   /   LAUNCH',
  'STEER',
  'MOVE   /   FIRE',
  'TURN   /   THRUST   /   FIRE',
  'MOVE   /   JUMP',
];
const gold = '#ffd644',
  white = '#fffaff',
  navy = '#09092afb';
const noInput = { pressed: () => false, held: () => false };
const approach = (x, to, d) => x + Math.max(-d, Math.min(d, to - x));
const xAxis = (io) => +(io.held('ArrowRight') || io.held('KeyD')) - +(io.held('ArrowLeft') || io.held('KeyA'));
const zAxis = (io) => +(io.held('ArrowDown') || io.held('KeyS')) - +(io.held('ArrowUp') || io.held('KeyW'));

export default function make({ g, A }) {
  const session = __session;
  const sound = (n, p) => A.sfx(n, p);
  const games = CABINETS.map((c) => {
    const [im, ctx] = canvas(64, 48);
    return { ...c, im, ctx, game: c.make(), demo: c.make() };
  });
  const view = locationArt();
  const world = view && pier(view, games);
  const claw = crane(session, sound);
  const hero = { x: 0, z: 86, dir: 0, walk: 0 };
  const state = { hero, focus: 4, zoom: 0, top: 0, crane: claw, session };
  let active = false,
    age = 0,
    wait = 0,
    speech = '',
    speechTime = 0,
    newHi = false,
    dragging = false;
  const center = (s, x, y, c = white, scale = 1) =>
    text(g, s, x, y, c, { align: 'center', scale, outline: '#100d32' });
  const say = (msg) => {
    speech = msg;
    speechTime = 2.4;
  };
  function select(i) {
    state.focus = Math.max(0, Math.min(i, 6));
    speechTime = 0;
    sound('tick', 0.23);
  }
  function use() {
    if (!state.focus) {
      if (!session.change) {
        session.change = 1;
        sound('clunk');
        say('STUCK AGAIN.  GIVE IT A THUMP!');
      } else {
        session.change = 0;
        session.tokens += 6;
        sound('good');
        say('SIX TOKENS!  WORTH THE BRUISE.');
      }
      return;
    }
    active = true;
    newHi = false;
    dragging = false;
    sound('whoosh');
  }
  function back() {
    if (state.focus === 6) claw.reset();
    else if (state.focus) {
      const slot = games[state.focus - 1];
      slot.game = slot.make();
    }
    active = false;
    dragging = false;
    sound('whoosh');
  }
  function room(dt, io) {
    const m = io.mouse;
    const dx = xAxis(io),
      dz = zAxis(io);
    wait -= dt;
    speechTime -= dt;
    if (dx && (wait <= 0 || ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].some((k) => io.pressed(k)))) {
      select(state.focus + dx);
      wait = 0.25;
    }
    if (!dx) wait = 0;
    hero.z = Math.max(81, Math.min(108, hero.z + dz * 95 * dt));
    const dist = locations[state.focus] - hero.x;
    hero.dir = Math.sign(dist) * Math.min(1, Math.abs(dist) / 10);
    hero.x = approach(hero.x, locations[state.focus], 195 * dt);
    hero.walk = Math.abs(dist) > 1 || dz ? Math.sin(age * 14) : 0;
    if (m.clicked) {
      if (m.y >= 252) {
        if (m.x < 140) select(state.focus - 1);
        else if (m.x > 372) select(state.focus + 1);
        else use();
        return;
      }
      if (m.y < 22) return;
      const lou = project(-246, 48, 78),
        pip = project(259, 48, 84);
      if (m.y > 182 && Math.abs(m.x - lou.x) < 14) {
        say('LOU: TWO WEEKS OFF. MORE HEAVY LIFTING.');
        return;
      }
      if (m.y > 182 && Math.abs(m.x - pip.x) < 14) {
        say('PIP: IF MAGS ASKS, I WAS AT THE GYM.');
        return;
      }
      let nearest = -1,
        best = Infinity;
      for (let i = 0; i < locations.length; i++) {
        const p = project(locations[i], 80, i === 6 ? 44 : 25);
        const dx = Math.abs(m.x - p.x);
        if (dx < (i === 6 ? 70 : 32) && m.y > p.y - (i === 6 ? 86 : 72) && m.y < p.y + 72 && dx < best) {
          nearest = i;
          best = dx;
        }
      }
      if (nearest >= 0) {
        select(nearest);
        use();
      }
    } else if (io.pressed('Space') || io.pressed('Enter')) use();
  }
  function cabinet(dt, io) {
    const game = games[state.focus - 1],
      m = io.mouse;
    const touch = (k) => {
      if (!(m.down || m.clicked)) return false;
      if (k === 'Space') return m.x > 110;
      const dx = m.x - 49,
        dz = m.y - 203;
      return (
        k ===
        (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dz > 0 ? 'ArrowDown' : 'ArrowUp')
      );
    };
    game.game.update(dt, {
      held: (k) => io.held(k) || touch(k),
      pressed: (k) => io.pressed(k) || (m.clicked && touch(k)) || (k === 'Space' && io.pressed('Enter')),
    });
    const score = game.game.score | 0;
    if (score > (session.hi[game.id] || 0)) {
      session.hi[game.id] = score;
      newHi = true;
    }
  }
  function controlCrane(dt, io) {
    const m = io.mouse;
    if (world && (io.pressed('KeyV') || (m.clicked && m.x < 98 && m.y < 66))) {
      claw.overhead = !claw.overhead;
      sound('tick');
      return;
    }
    if (claw.phase === 'aim') {
      if (io.pressed('Space') || io.pressed('Enter') || (m.clicked && m.x >= 408 && m.y >= 218)) {
        dragging = false;
        claw.drop();
      } else {
        if (m.clicked) dragging = true;
        if (dragging && (m.down || m.clicked)) {
          // Match a tap to the nearest projected toy, including its depth.
          let best = Infinity,
            pick = null;
          for (const p of session.heap) {
            const b = project(locations[6] + p.x, p.y, p.z);
            const d = Math.hypot(b.x - m.x, b.y - m.y);
            if (d < best) {
              pick = p;
              best = d;
            }
          }
          if (pick && best < 42) claw.aim(pick.x, pick.z);
        }
        if (!m.down) dragging = false;
        const speed = io.held('ShiftLeft') ? 16 : 48;
        claw.aim(claw.x + xAxis(io) * dt * speed, claw.z + zAxis(io) * dt * speed);
      }
    }
    claw.update(dt);
  }
  function project(x, y, z) {
    if (world) return world.project(x, y, z);
    return state.zoom ? { x: 230 + (x - 210) * 2.2, y: 142 + z * 2.6 } : { x: 256 + x * 0.77, y: 133 };
  }
  function chip(x, y, w, h, label, c = white) {
    rect(g, x, y, w, h, navy);
    rect(g, x, y, w, 1, c);
    center(label, x + w / 2, y + h / 2 - 4, c);
  }
  function roomUI() {
    const i = state.focus,
      c = inks[i];
    rect(g, 0, 251, 512, 37, navy);
    rect(g, 0, 251, 512, 2, c);
    center('<   A', 36, 262, gold, 1.4);
    center('D   >', 476, 262, gold, 1.4);
    center(speechTime > 0 ? speech : titles[i], 256, 256, speechTime > 0 ? gold : c, speechTime > 0 ? 1.13 : 1.6);
    center('A / D   BROWSE     SPACE   ' + (i ? 'PLAY' : 'USE') + '     OR TAP A MACHINE', 256, 276);
  }
  function cabUI(t) {
    const i = state.focus,
      slot = games[i - 1];
    rect(g, 0, 0, 512, 24, navy);
    center(slot.title, 256, 5, inks[i], 1.6);
    chip(3, 45, 85, 21, 'HI  ' + (session.hi[slot.id] || 0), gold);
    chip(424, 45, 85, 21, 'SCORE  ' + slot.game.score, white);
    if (newHi && t % 1 < 0.75) center('NEW HIGH', 45, 73, gold);
    center(hints[i] + '     /     SPACE   START', 256, 272);
    for (const [x, y, key] of [
      [23, 203, '<'],
      [75, 203, '>'],
      [49, 177, 'UP'],
      [49, 229, 'DN'],
    ])
      chip(x - 12, y - 11, 24, 23, key);
    chip(427, 191, 76, 30, 'SPACE', gold);
  }
  function clawUI() {
    // Project the targeting reticle over the pile so adjacent toys cannot bury it.
    if (world) {
      const p = project(210 + claw.x, claw.phase === 'aim' ? 74 : claw.y, claw.z);
      if (claw.phase === 'aim' || claw.overhead) {
        g.save();
        g.translate(p.x, p.y);
        g.scale(1, 0.53 + state.top * 0.47);
        for (const [c, w] of [
          ['#1c0f39', 4],
          [gold, 2],
        ]) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.beginPath();
          g.arc(0, 0, 16, 0, Math.PI * 2);
          g.stroke();
        }
        rect(g, -7, -1, 14, 2, white);
        rect(g, -1, -6, 2, 12, white);
        g.restore();
      }
    }
    if (world) chip(5, 31, 89, 25, claw.overhead ? 'V  FRONT' : 'V  TOP VIEW', '#6affec');
    rect(g, 0, 253, 512, 35, navy);
    center('WASD / ARROWS   AIM    /    V   VIEW', 246, 259);
    center('TAP A PRIZE     /     SPACE TO DROP', 246, 273, '#acb5e8');
    chip(410, 225, 96, 52, claw.phase === 'aim' ? 'DROP' : claw.phase.toUpperCase(), gold);
    if (claw.timer > 0) chip(136, 225, 240, 23, claw.msg, gold);
  }
  // A playable plan view for devices with WebGL disabled.
  function fallback() {
    rect(g, 0, 0, 512, 288, '#241438');
    if (state.zoom === 1 && state.focus === 6) {
      for (const p of [...session.heap, claw.held].filter(Boolean)) {
        const b = project(210 + p.x, p.y, p.z);
        ellipse(g, b.x, b.y, 19, 19, inks[p.d % 7]);
        center(['TYRE', 'NUT', 'CAR', 'FROG', 'DUCK', 'BEAR', 'STAR', 'CAT', 'HELM'][p.d], b.x, b.y - 3);
      }
      const c = project(210 + claw.x, 0, claw.z);
      center('+', c.x, c.y - 11, white, 3);
    } else if (state.zoom === 1) {
      const slot = games[state.focus - 1];
      slot.game.draw(slot.ctx);
      g.drawImage(slot.im, 96, 24, 320, 240);
    } else {
      center('TOKEN GESTURE', 256, 38, gold, 2);
      locations.forEach((x, i) => {
        const b = project(x, 80, 25);
        rect(g, b.x - 26, 85, 52, 115, inks[i]);
        if (i > 0 && i < 6) {
          const slot = games[i - 1];
          slot.game.draw(slot.ctx);
          g.drawImage(slot.im, b.x - 24, 100, 48, 36);
        }
        center(i === 0 ? 'CHANGE' : i === 6 ? 'CLAW' : String(i), b.x, 160);
        if (i === state.focus) center('V', b.x, 67, gold);
      });
    }
  }
  return {
    get inRoom() {
      return !active;
    },
    get selection() {
      return titles[state.focus];
    },
    enter() {
      state.zoom = 0;
      active = false;
    },
    update(dt, io) {
      age += dt;
      state.zoom = approach(state.zoom, active ? 1 : 0, dt * 1.68);
      state.top = approach(state.top, claw.overhead ? 1 : 0, dt * 3.3);
      games.forEach((slot, i) => {
        if (!active || state.zoom < 1 || i + 1 !== state.focus) slot.game.update(dt, noInput);
        if (state.zoom < 1) {
          const turn = age * 2 + i;
          slot.demo.update(dt, {
            pressed: (k) => k === 'Space' && turn % 1 < dt * 2.1,
            held: (k) =>
              k === 'Space' ||
              k === (Math.sin(turn) > 0 ? 'ArrowRight' : 'ArrowLeft') ||
              (k === 'ArrowUp' && Math.cos(turn) > 0.4),
          });
        }
      });
      if (active && (io.pressed('Escape') || (io.mouse.clicked && io.mouse.x < 92 && io.mouse.y > 251))) {
        back();
        return;
      }
      if (state.zoom === 0) room(dt, io);
      else if (active && state.zoom === 1) {
        if (state.focus === 6) controlCrane(dt, io);
        else cabinet(dt, io);
      }
    },
    draw(t) {
      if (world) world.render(g, t, state);
      else fallback();
      if (!state.zoom || state.focus === 6)
        chip(5, 4, 144, 19, 'TOKENS  ' + session.tokens + '    WON  ' + session.won.length, gold);
      if (!state.zoom) roomUI();
      if (state.zoom === 1) {
        if (state.focus === 6) clawUI();
        else cabUI(t);
        chip(4, 255, 86, 28, 'ESC  ARCADE', '#ff98df');
      }
    },
    leave() {
      claw.reset();
      world?.dispose();
    },
  };
}
