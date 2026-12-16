import { canvas, rect, ellipse } from '../gfx.js';
import { text, wrap } from '../font.js';
import { locationArt } from './holiday.js';
import { CABINETS } from './micro.js';
import { crane } from './crane.js';
import { pier } from './pier.js';
import { stations, inks, names, patrons, switchLines, conversation, blocked, CHANGE, SODA, BROKEN, CLAW } from './floorplan.js';
import { rename } from '../banter.js';
const clawX = stations[CLAW].x;

export const __session = { hi: {}, won: [], tokens: 5, change: 0, heap: null, rebooted: false };
const titles = ['CHANGE', ...CABINETS.map((c) => c.title), 'CLAW & ORDER', 'DIET APRICOT', 'OUT OF ORDER'];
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
  const hero = { id: Math.floor(Math.random() * 3), x: 0, z: 325, yaw: Math.PI, walk: 0 };
  const npcs = patrons(hero.id);
  const state = {
    hero,
    npcs,
    soda: 0,
    focus: -1,
    zoom: 0,
    top: 0,
    crane: claw,
    session,
    atSwitch:false, blackout:0, partner: -1,
    talking: -1,
  };
  let active = false,
    age = 0,
    newHi = false,
    dragging = false;
  let lines = [],
    lineTime = 0,
    nearby = -1;
  const center = (s, x, y, c = white, scale = 1) =>
    text(g, s, x, y, c, { align: 'center', scale, outline: '#100d32' });
  const name = (id) => rename(names[id]);
  function speak(dialogue, partner = -1) {
    state.partner = partner;
    lines = dialogue;
    nextLine();
  }
  function nextLine() {
    const line = lines[0];
    if (!line) {
      state.partner = state.talking = -1;
      lineTime = 0;
      return;
    }
    state.talking = line[0];
    lineTime = 1.75 + line[1].length * 0.031;
    sound('tick', 0.22);
  }
  function talk(n) {
    hero.yaw = Math.atan2(n.x - hero.x, n.z - hero.z);
    speak(conversation(hero.id, n.id), n.id);
  }
  function cyclePower(){
    if(state.blackout)return;
    hero.x=249;hero.z=-24;hero.walk=0;hero.yaw=-Math.PI/2;
    state.focus=-1;state.atSwitch=true;
    state.blackout=1.55;
    claw.powerOff=true;
    sound('clunk');
    speak([[hero.id,switchLines[hero.id]]]);
  }
  function use(i) {
    if(state.blackout)return;
    const station = stations[i];
    if (!station) return;
    state.focus = i;
    hero.walk = 0;
    hero.x = station.x + (i === CLAW ? -74 : 0);
    hero.z = station.z + station.front + 24;
    hero.yaw = i === CLAW ? 2.5 : Math.PI;
    const say = (msg) => speak([[hero.id, msg]]);
    if (i === SODA) {
      state.soda = 2.3;
      sound('clunk');
      say("It only ever has Diet Apricot. It's always Diet Apricot.");
      return;
    }
    if (i === BROKEN) {
      sound('clunk');
      say('Out of order. Still holding my high score, though.');
      return;
    }
    if (i === CHANGE) {
      if (!session.change) {
        session.change = 1;
        sound('clunk');
        say('It took the fiver. Maybe give it a thump.');
      } else {
        session.change = 0;
        session.tokens += 6;
        sound('good');
        say('A light thump. Six tokens. Worth the bruise.');
      }
      return;
    }
    speak([]);
    nearby = -1;
    active = true;
    newHi = false;
    dragging = false;
    sound('whoosh');
  }
  function back() {
    if (state.focus === CLAW) claw.overhead = false;
    else {
      const slot = games[state.focus - 1];
      slot.game = slot.make();
    }
    active = false;
    dragging = false;
    sound('whoosh');
  }
  function room(dt, io) {
    const m = io.mouse,
      dx = xAxis(io),
      dz = zAxis(io);
    state.soda = Math.max(0, state.soda - dt);
    if (lines.length && (lineTime -= dt) <= 0) {
      lines.shift();
      nextLine();
    }
    const stride = (dt * 179) / (Math.hypot(dx, dz) || 1);
    const ox = hero.x,
      oz = hero.z;
    if (dx || dz) hero.yaw = Math.atan2(dx, dz);
    if (dx && !blocked(hero.x + dx * stride, hero.z, npcs)) hero.x += dx * stride;
    if (dz && !blocked(hero.x, hero.z + dz * stride, npcs)) hero.z += dz * stride;
    hero.walk = ox !== hero.x || oz !== hero.z ? Math.sin(age * 15) : 0;
    let distance = Infinity;
    state.focus = -1;
    stations.forEach((s, i) => {
      const x = Math.abs(hero.x - s.x),
        z = hero.z - s.z - s.front;
      if (z < 0 || z > 63 || x > s.half + 9) return;
      const d = Math.hypot(x, z);
      if (d < distance) {
        distance = d;
        state.focus = i;
      }
    });
    state.atSwitch=hero.x>=238 && hero.x<=264 && hero.z<10;
    if(state.atSwitch)state.focus=-1;
    const close = npcs.find((n) => Math.hypot(n.x - hero.x, n.z - hero.z) < 64);
    // A passer-by can leave a conversation without dismissing every line.
    if (dx || dz) {
      const friend = npcs.find((n) => n.id === state.partner);
      if (friend && Math.hypot(hero.x - friend.x, hero.z - friend.z) > 95) speak([]);
      if (close && nearby !== close.id) talk(close);
    }
    nearby = close?.id ?? -1;
    if (m.clicked && m.y >= 22 && m.y < 251) {
      const sw=project(clawX+76,85,-28);
      if(Math.hypot(m.x-sw.x,m.y-sw.y)<13){cyclePower();return;}
      for (const n of npcs) {
        const head = project(n.x, 97 * n.scale, n.z),
          foot = project(n.x, 0, n.z);
        if (Math.abs(m.x - (head.x + foot.x) / 2) < 14 && m.y > head.y - 5 && m.y < foot.y + 3) {
          talk(n);
          return;
        }
      }
      // Hit test the front and top of the actual cabinets, nearest row first.
      for (const i of [4, 5, SODA, 1, 2, 3, BROKEN, CHANGE, CLAW]) {
        const s = stations[i],
          top = project(s.x, s.height, s.z - 26),
          base = project(s.x, 0, s.z + s.front);
        const edge = project(s.x + s.half, s.height, s.z + s.front);
        const mid = project(s.x, s.height, s.z + s.front);
        if (
          m.y >= top.y &&
          m.y <= base.y &&
          Math.abs(m.x - (mid.x + base.x) / 2) <= Math.abs(edge.x - mid.x) + 2
        ) {
          use(i);
          return;
        }
      }
    } else if (io.pressed('Space') || io.pressed('Enter') || (m.clicked && m.y >= 251)) {
      if(state.atSwitch)cyclePower();
      else if (state.focus >= 0) use(state.focus);
      else if (lines.length) {
        lines.shift();
        nextLine();
      } else if (close) talk(close);
    }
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
    const button=project(clawX+10,39,59);
    const pressed=io.pressed('Space')||io.pressed('Enter')||
      (m.clicked && ((m.x>=408 && m.y>=218)||Math.hypot(m.x-button.x,m.y-button.y)<16));
    if(claw.phase==='idle'){
      if(pressed || m.clicked || ['KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].some(k=>io.pressed(k))) claw.start();
    }else if (claw.phase === 'aim') {
      if (pressed) {
        dragging = false;
        claw.drop();
      } else {
        if (m.clicked) dragging = true;
        if (dragging && (m.down || m.clicked)) {
          // Match a tap to the nearest projected toy, including its depth.
          let best = Infinity,
            pick = null;
          for (const p of session.heap) {
            const b = project(clawX + p.x, p.y, p.z);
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
    return state.zoom === 1
      ? { x: 230 + (x - clawX) * 2.2, y: 142 + z * 2.6 }
      : { x: 256 + x * 0.5, y: 102 + z * 0.413 - y * 0.35 };
  }
  function chip(x, y, w, h, label, c = white) {
    rect(g, x, y, w, h, navy);
    rect(g, x, y, w, 1, c);
    center(label, x + w / 2, y + h / 2 - 4, c);
  }
  function roomUI() {
    const i = state.focus,
      c = inks[i] || gold;
    rect(g, 0, 251, 512, 37, navy);
    rect(g, 0, 251, 512, 2, c);
    if (lines.length) {
      const [id, msg] = lines[0];
      const who = id === hero.id ? hero : npcs.find((n) => n.id === id);
      const h = project(who.x, 104 * (who.scale || 0.91), who.z);
      center(
        name(id),
        Math.max(36, Math.min(476, h.x)),
        Math.max(28, h.y - 10),
        id === hero.id ? gold : '#66ecff',
      );
      text(g, name(id), 10, 264, id === hero.id ? gold : '#66ecff');
      const rows = wrap(rename(msg), 394);
      rows.slice(0, 2).forEach((row, k) => text(g, row, 100, rows.length > 1 ? 258 + k * 13 : 264, white));
    } else {
      center(state.atSwitch?'CLAW & ORDER   /   POWER SWITCH':i >= 0 ? titles[i] : 'PLAYING AS ' + name(hero.id), 256, 256, c, 1.32);
      if (i >= 0) text(g, name(hero.id), 12, 258, gold);
      center(
        'WASD / ARROWS   WALK     SPACE   ' +
          (i > 0 && i <= CLAW ? 'PLAY' : 'USE') +
          '     TAP A MACHINE OR A FRIEND',
        256,
        276,
      );
    }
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
      const p = project(clawX + claw.x, claw.phase === 'aim' ? 74 : claw.y, claw.z);
      if (claw.phase === 'aim') {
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
    const idle=claw.phase==='idle';
    center(idle?'SPACE OR TAP TO START':'TAP A PRIZE     /     SPACE TO DROP',246,273,'#acb5e8');
    chip(410,225,96,52,idle?'START':claw.phase==='aim'?'DROP':claw.phase.toUpperCase(),gold);
    if (claw.timer > 0) chip(136, 225, 240, 23, claw.msg, gold);
  }
  // A playable plan view for devices with WebGL disabled.
  function fallback() {
    rect(g, 0, 0, 512, 288, '#241438');
    if (state.zoom === 1 && state.focus === 6) {
      for (const p of [...session.heap, claw.held].filter(Boolean)) {
        const b = project(clawX + p.x, p.y, p.z);
        ellipse(g, b.x, b.y, 19, 19, inks[p.d % 7]);
        center(['TYRE', 'NUT', 'CAR', 'FROG', 'DUCK', 'BEAR', 'STAR', 'CAT', 'HELM'][p.d], b.x, b.y - 3);
      }
      const c = project(clawX + claw.x, 0, claw.z);
      center('+', c.x, c.y - 11, white, 3);
    } else if (state.zoom === 1) {
      const slot = games[state.focus - 1];
      slot.game.draw(slot.ctx);
      g.drawImage(slot.im, 96, 24, 320, 240);
    } else {
      center('TOKEN GESTURE', 256, 26, gold, 1.5);
      stations.forEach((s, i) => {
        const top = project(s.x, s.height, s.z - 26),
          base = project(s.x, 0, s.z + s.front);
        const w = s.half - 2;
        rect(g, base.x - w / 2, top.y, w, base.y - top.y, inks[i]);
        if (i > 0 && i < 6) {
          const slot = games[i - 1];
          slot.game.draw(slot.ctx);
          g.drawImage(slot.im, base.x - 15, top.y + 10, 30, 24);
        }
        center(['COINS', '1', '2', '3', '4', '5', 'CLAW', 'SODA', 'OFF'][i], base.x, base.y - 15);
      });
      for (const n of [...npcs, hero]) {
        const p = project(n.x, 0, n.z);
        ellipse(g, p.x, p.y - 11, 8, 11, n === hero ? gold : '#8caaff');
        center(n.id === 3 ? 'KID' : name(n.id), p.x, p.y - 32);
      }
    }
  }
  return {
    get crane(){return claw},
    get inRoom() {
      return !active;
    },
    get selection() {
      return state.atSwitch ? 'POWER SWITCH' : titles[state.focus] || null;
    },
    get player() {
      return name(hero.id);
    },
    get speaker() {
      return lines.length ? name(lines[0][0]) : null;
    },
    enter() {
      state.zoom = 0;
      active = false;
    },
    update(dt, io) {
      age += dt;
      if(state.blackout>0){
        state.blackout=Math.max(0,state.blackout-dt);
        if(!state.blackout){
          claw.powerOff=false;
          session.rebooted=true;
          sound('go');
        }
      }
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
      // An attempt plays out at the cabinet even if the player walks away.
      if (!state.blackout && !(active && state.zoom === 1 && state.focus === CLAW)) claw.update(dt);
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
