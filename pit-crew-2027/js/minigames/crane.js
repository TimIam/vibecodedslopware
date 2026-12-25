// Machine coordinates in centimetres. Positive z is toward the player.
export const R = 9.6,
  FLOOR = 43,
  HOVER = 119,
  CHUTE = 53;
export const names = ['TYRE', 'WHEEL NUT', 'LITTLE CAR', 'FROG', 'DUCK', 'BEAR', 'STAR', 'CAT', 'HELMET'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (a, b, d) => a + clamp(b - a, -d, d);

export function makeHeap() {
  const list = [];
  const types = [8, 7, 4, 2, 7, 0, 3, 5, 1, 6, 7, 8, 4, 2, 7, 8, 5, 3, 2, 8, 7, 4, 7, 8, 6, 7, 2, 8, 3, 7, 4, 8];
  // Upper prizes nest between the four immediately underneath.
  for (let row = 0; row < 2; row++)
    for (let j = 0; j < 4 - row; j++)
      for (let i = 0; i < 5 - row; i++) {
        const id = list.length;
        list.push({
          id,
          d: types[id],
          color: id % 3,
          yaw: 0.48 * Math.sin(2.3 * id),
          roll: 0.28 * Math.cos(5 * id),
          x: -59 + (i + row * 0.5) * 20.8,
          z: -30 + (j + row * 0.5) * 20,
          y: FLOOR + R + row * 12.8,
          vx: 0,
          vy: 0,
          vz: 0,
        });
      }
  return list;
}

// Resolve contacts in all three directions. Prizes stay on the bed side
// of the divider until the gantry deliberately drops one in the chute.
function settle(list, dt) {
  for (const p of list) {
    p.ox = p.x;
    p.oy = p.y;
    p.oz = p.z;
    p.vy -= 235 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
  }
  for (let it = 0; it < 4; it++)
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j],
          dx = b.x - a.x,
          dy = b.y - a.y,
          dz = b.z - a.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= 4 * R * R) continue;
        const k = R / Math.sqrt(d2 || 0.01) - 0.5;
        a.x -= dx * k;
        a.y -= dy * k;
        a.z -= dz * k;
        b.x += dx * k;
        b.y += dy * k;
        b.z += dz * k;
      }
      a.x = clamp(a.x, -60, 26);
      a.z = clamp(a.z, -31, 31);
      a.y = Math.max(a.y, FLOOR + R);
    }
  for (const p of list) {
    p.vx = (0.81 * (p.x - p.ox)) / dt;
    p.vy = (0.94 * (p.y - p.oy)) / dt;
    p.vz = (0.81 * (p.z - p.oz)) / dt;
  }
}

// Bits run top to bottom, left before right. Used on the cabinet and its zoomed controls.
export const segments = digit => [119,36,93,109,46,107,123,37,127,111][digit];

export function crane(session, sound, random = Math.random) {
  const pile = (session.heap ||= makeHeap());
  const c = { x: CHUTE, y: HOVER, z: 0, open: 1, phase: 'idle', seconds: 9, held: null, overhead: false, msg: '', timer: 0 };
  let assisted=false, time = 0,
    wake = 0,
    target,
    slipAt,
    offsetX,
    offsetZ;
  function phase(name) {
    c.phase = name;
    if(name==='aim')c.seconds=9;
    time = 0;
  }
  function note(msg) {
    c.msg = msg;
    c.timer = 2.3;
  }
  function start(){
    if(c.phase!=='idle')return;
    if(!session.tokens || !pile.length){
      note(!session.tokens?'OUT OF TOKENS   /   VISIT CHANGE':'CLEARED THE MACHINE!');
      sound('miss');return;
    }
    c.timer=0;
    phase('start');
    sound('select');
  }
  function aim(x, z) {
    if (c.phase !== 'aim') return;
    c.x = clamp(x, -60, 26);
    c.z = clamp(z, -31, 31);
  }
  function drop() {
    if (c.phase !== 'aim') return;
    if (!session.tokens) {
      note('OUT OF TOKENS   /   VISIT CHANGE');
      sound('miss');
      return;
    }
    if (!pile.length) {
      note('CLEARED THE MACHINE!');
      return;
    }
    c.seconds=0; session.tokens--;
    c.timer = 0;
    target = null;
    let highest = -Infinity;
    for (const p of pile) {
      const r = Math.hypot(c.x - p.x, c.z - p.z);
      if (r > 14) continue;
      const contact = p.y + Math.sqrt(196 - r * r);
      if (contact > highest) {
        highest = contact;
        target = p;
      }
    }
    // On a successful reboot-assisted grab, the carriage self-centres over
    // the closest prize even if the player stopped between toys.
    assisted = session.rebooted && random()<.75;
    if(assisted && !target){
      const distance=p=>Math.hypot(c.x-p.x,c.z-p.z);
      target=pile.reduce((a,b)=>distance(a)<distance(b)?a:b);
    }
    sound('select');
    phase(assisted?'align':'lower');
  }
  function grip() {
    if (!target) {
      note('CLOSED ON AIR');
      sound('miss');
      return;
    }
    pile.splice(pile.indexOf(target), 1);
    c.held = target;
    offsetX = target.x - c.x;
    offsetZ = target.z - c.z;
    const quality = 1 - Math.hypot(offsetX, offsetZ) / 14;
    // The original delivered 84.5% of aimed drops, including late slips.
    // Retain one quarter of that rate, still rewarding a centred grip.
    const secure=session.rebooted ? assisted : random()<.25*(.73+.27*quality);
    slipAt=secure ? Infinity : .14+random()*.4;
    wake = 1.4;
    sound('clunk');
  }
  function release() {
    if (!c.held) return;
    const p = c.held;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.x = clamp(p.x, -60, 26);
    p.z = clamp(p.z, -31, 31);
    pile.push(p);
    c.held = null;
    wake = 1.6;
  }
  function reset() {
    release();
    if (wake) for (let i = 0; i < 100; i++) settle(pile, 1 / 60);
    wake = 0;
    c.y = HOVER;
    c.open = 1;
    c.overhead = false;
    c.timer = 0;
    c.x=CHUTE;c.z=0;c.seconds=9;
    phase('idle');
  }
  function update(dt) {
    time += dt;
    c.timer = Math.max(0, c.timer - dt);
    if (wake > 0) {
      settle(pile, dt);
      wake -= dt;
    }
    switch (c.phase) {
      case 'start':
        c.x=approach(c.x,-17,145*dt);
        if(c.x===-17)phase('aim');
        break;
      case 'align':
        c.x=approach(c.x,target.x,95*dt);
        c.z=approach(c.z,target.z,95*dt);
        if(c.x===target.x && c.z===target.z)phase('lower');
        break;
      case 'aim':
        if(session.tokens && pile.length){
          c.seconds=Math.max(0,c.seconds-dt);
          if(c.seconds<1e-8) drop();
        }
        break;
      case 'lower': {
        const y = target?.y ?? FLOOR + R;
        c.y = approach(c.y, y, 73 * dt);
        if (c.y === y) {
          phase('grip');
          sound('thud');
        }
        break;
      }
      case 'grip':
        c.open = Math.max(target ? 0.22 : 0, 1 - time * 3);
        if (time > 0.36) {
          grip();
          phase('lift');
        }
        break;
      case 'lift':
        c.y = approach(c.y, HOVER, 60 * dt);
        if (c.held && time >= slipAt) {
          release();
          c.open = 0.45;
          sound('miss');
          note('SO CLOSE!');
        }
        if (c.y === HOVER) phase('carry');
        break;
      case 'carry':
        c.x = approach(c.x, CHUTE, 64 * dt);
        c.z = approach(c.z, 0, 62 * dt);
        if (c.x === CHUTE && c.z === 0) phase('pay');
        break;
      case 'pay':
        c.open = Math.min(1, c.open + dt * 4);
        if (c.held && time>.09) {
          c.held.y -= 410 * (time-.09) * dt;
          if (c.held.y < FLOOR - 6) {
            session.won.push(c.held);
            note('WON THE ' + names[c.held.d] + '!');
            c.held = null;
            sound('perfect');
          }
        }
        if(!c.held && c.open===1 && time>.4){
          c.seconds=9;
          phase('idle');
        }
        break;
    }
    if (c.held && c.phase !== 'pay') {
      const ease = c.phase === 'lift' ? Math.max(0, 1 - time * 5) : 0;
      c.held.x = c.x + offsetX * ease;
      c.held.z = c.z + offsetZ * ease;
      c.held.y = c.y;
    }
  }
  return Object.assign(c, { start, aim, drop, update, reset });
}
