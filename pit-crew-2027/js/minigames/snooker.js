import { text, wrap } from '../font.js';
import { rect } from '../gfx.js';
import { locationArt, disc, stroke, pi } from './holiday.js';
import { lounge, cloth, tableX, tableZ, barX, barZ } from './baize.js';
import { X, Y, W, H, E, S, CX, CY, BAULK, D, R, colors, advance, strike, guide, limit } from './billiards.js';
import { readyAt, sipTime } from './paddock.js';
import { frame } from './frame.js';
import { rename } from '../banter.js';

const gold = '#f8cd81',
  paper = '#fff4d9',
  mint = '#83e9be',
  ink = '#080f19',
  panel = '#101b24f5';
const drinks = [
  {
    name: 'Pole Position',
    note: 'Blood orange, lime, tonic',
    color: '#f15b31',
    line: 'DUNMORE CRISPS: More orange than our new livery.',
  },
  {
    name: 'The Chicane',
    note: 'Mint, cucumber, soda',
    color: '#65b97d',
    line: 'QUILLON WATCHES: A perfect finish. I timed it.',
  },
  {
    name: 'Night Qualifying',
    note: 'Black cherry, tea, spice',
    color: '#922950',
    line: 'MERRIVALE BANK: Put it on our tab. The small one.',
  },
];
const axis = (io, a, b) => +(io.held(a) || io.pressed(a)) - +(io.held(b) || io.pressed(b));
const TIP = { x: 462, y: 88, r: 29 };
export default function make({ g, A }) {
  const view = locationArt(),
    bed = cloth(),
    club = view && lounge(view, bed);
  const hero = { x: -215, z: 160, yaw: 2.3, walk: 0 };
  const s = { hero, frame: frame(), sinks: [], zoom: 0, area: 'table', order: null, service: 0, sip: 0 };
  const rounds = [0, 0];
  const count = () => rounds[s.frame.player];
  const status = () =>
    count() >= 4 ? 'NO GUIDE' : count() === 0 ? 'FULL GUIDE' : 'GUIDE ' + (4 - count()) + '/4';
  const tip = { x: 0, y: 0 };
  let active = false,
    t = 0,
    near = 'table',
    selection = 0,
    shot = null,
    aim = 0,
    power = 0, preset = false, preview, previewKey,
    hold = '',
    mode = 'solo';
  let message = '',
    messageT = 0,
    tick = 0,
    thud = 0;
  const label = (str, x, y, c = paper, scale = 1, align = 'left') =>
    text(g, String(str), x, y, c, { scale, align });
  const mid = (str, x, y, c, scale) => label(str, x, y, c, scale, 'center');
  const note = (msg, dur = 2.65) => {
    message = msg;
    messageT = dur;
  };
  const sound = (n, p) => A.sfx(n, p);
  function button(x, y, w, h, title, hot = false) {
    rect(g, x, y, w, h, hot ? gold : panel);
    g.strokeStyle = hot ? '#ffdf99' : '#a27f45';
    g.lineWidth = 0.75;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    mid(title, x + w / 2, y + h / 2 - 4, hot ? ink : paper);
  }
  let locked = false,
    touch = false,
    freshAim = true;
  const overBed = (m) => m.x > X - 14 && m.x < E + 14 && m.y >= Y - 14 && m.y <= S + 14;
  function toggleAim() {
    if (active && s.area === 'table' && s.zoom === 1 && !shot && !hold && !s.frame.finished) locked = !locked;
  }
  function cancelCharge() {
    power = 0; preset = false;
    hold = '';
  }
  function homeAim() {
    locked = false;
    freshAim = true;
    const w = s.frame.white;
    const goal = s.frame.balls.filter((b) => b.on && b.k === s.frame.on).sort((a, b) => b.y - a.y)[0];
    aim = goal ? Math.atan2(goal.y - w.y, goal.x - w.x) : 0;
    cancelCharge();
    tip.x = tip.y = 0;
  }
  function open(area) {
    s.area = area;
    freshAim = true;
    active = true;
    hero.walk = 0;
    sound('whoosh');
  }
  function clearGlass() {
    s.order = null;
    s.sip = 0;
    s.service = 0;
  }
  function exit() {
    if (s.sip) clearGlass();
    active = false;
    cancelCharge();
    sound('move');
  }
  function reset() {
    s.frame = frame(mode === 'versus');
    s.sinks = [];
    homeAim();
    messageT = 0;
  }
  function shoot() {
    const f = s.frame;
    strike(f.white, aim, power, tip);
    shot = {
      first: null,
      pots: [],
      sink(b, [px, py]) {
        s.sinks.push({ x: b.x, y: b.y, px, py, k: b.k, age: 0 });
        sound('blip', 180);
      },
    };
    f.hand = false;
    f.shots++;
    power = 0; preset = false;
    messageT = 0;
    sound('thud');
  }
  function play(dt) {
    const rolling = advance(s.frame.balls, dt, shot);
    if (shot.impact > 11 && tick <= 0) {
      sound('tick', Math.min(1, shot.impact / 375));
      tick = 0.037;
    }
    if (shot.rail > 25 && thud <= 0) {
      sound('clunk');
      thud = 0.08;
    }
    if (!rolling) {
      const result = s.frame.judge(shot);
      if (result.startsWith('FOUL')) sound('miss');
      else if (s.frame.finished) sound('perfect');
      else if (shot.pots.length) sound('good');
      if (result) note(result);
      shot = null;
      homeAim();
    }
  }
  function walk(dt, io) {
    const m = io.mouse;
    const dx = axis(io, 'KeyD', 'KeyA') + axis(io, 'ArrowRight', 'ArrowLeft');
    const dz = axis(io, 'KeyS', 'KeyW') + axis(io, 'ArrowDown', 'ArrowUp');
    const speed = (dt * 207) / (Math.hypot(dx, dz) || 1);
    const blocked = (x, z) =>
      x < -408 ||
      x > 427 ||
      z > 298 ||
      z < -83 ||
      (x > 344 && z < -40) ||
      (Math.abs(x - tableX) < 233 && Math.abs(z - tableZ) < 139);
    const oldX = hero.x,
      oldZ = hero.z;
    if (!blocked(hero.x + dx * speed, hero.z)) hero.x += dx * speed;
    if (!blocked(hero.x, hero.z + dz * speed)) hero.z += dz * speed;
    hero.walk = hero.x !== oldX || hero.z !== oldZ ? Math.sin(t * 12) : 0;
    near = hero.x < -55 && hero.z < 18 ? 'bar' : 'table';
    hero.yaw =
      dx || dz
        ? Math.atan2(dx, dz)
        : Math.atan2((near === 'bar' ? barX : tableX) - hero.x, (near === 'bar' ? barZ : tableZ) - hero.z);
    if (io.pressed('KeyB')) return open('bar');
    if (io.pressed('KeyT')) return open('table');
    if (io.pressed('Enter') || io.pressed('Space') || io.pressed('KeyE')) return open(near);
    if (!m.clicked) return;
    if (m.y >= 250) return open(m.x > 362 ? 'bar' : m.x < 150 ? 'table' : near);
    if (!club) return open(m.y < 110 ? 'bar' : 'table');
    const bedPoint = club.onFloor(m.x, m.y, 80);
    if (Math.abs(bedPoint.x - tableX) < 214 && Math.abs(bedPoint.z - tableZ) < 120) return open('table');
    const barPoint = club.onFloor(m.x, m.y, 105);
    const sign = club.onFloor(m.x, m.y, 218);
    if ((barPoint.x < 20 && barPoint.z < -85) || (sign.x < 0 && sign.z < -180)) return open('bar');
  }
  function order(io) {
    const m = io.mouse;
    const confirm =
      io.pressed('Enter') ||
      io.pressed('Space') ||
      (m.clicked && m.x >= 339 && m.x < 498 && m.y >= 208 && m.y < 237);
    if (s.order) {
      if (
        s.service >= readyAt &&
        !s.sip &&
        (confirm || (m.clicked && m.x > 134 && m.x < 259 && m.y > 128 && m.y < 224))
      ) {
        rounds[s.frame.player]++;
        s.sip = 0.001;
        sound('select');
      }
      return;
    }
    if (io.pressed('KeyW') || io.pressed('ArrowUp')) selection = (selection + 2) % 3;
    if (io.pressed('KeyS') || io.pressed('ArrowDown')) selection = (selection + 1) % 3;
    const i = Math.floor((m.y - 76) / 43);
    const tapped = m.clicked && m.x >= 335 && i >= 0 && i < 3;
    if (tapped) selection = i;
    if (tapped || confirm) {
      s.order = { ...drinks[selection], recipe: selection };
      s.service = 0;
      sound('select');
    }
  }
  function contact(x, y) {
    const n = Math.max(1, Math.hypot(x, y));
    tip.x = x / n;
    tip.y = y / n;
  }
  function table(dt, io) {
    if (shot) return;
    const f = s.frame,
      w = f.white,
      m = io.mouse;
    if (f.finished) {
      if (io.pressed('Enter') || io.pressed('Space') || m.clicked) reset();
      return;
    }
    if (!f.shots && (io.pressed('KeyM') || (m.clicked && m.y < 30 && m.x < 135))) {
      mode = f.versus ? 'solo' : 'versus';
      reset();
      sound('select');
      return;
    }
    const overTip = Math.hypot(m.x - TIP.x, m.y - TIP.y) < TIP.r + 5;
    const onBed = overBed(m);
    const placing = f.hand && Math.hypot(m.x - w.x, m.y - w.y) < 9;
    if (!hold) {
      // After the initial line, a stationary pointer leaves keyboard
      // adjustments and ball-in-hand placement alone.
      if (!touch && !locked && (freshAim || m.moved) && onBed && !placing && Math.hypot(m.x - w.x, m.y - w.y) > 1)
        aim = Math.atan2(m.y - w.y, m.x - w.x);
      freshAim = false;
      if (io.pressed('KeyQ')) toggleAim();
      const horizontal = axis(io, 'KeyD', 'KeyA');
      // A single tick moves the far end of a diagonal by 0.085 logical pixels.
      if (locked) aim += horizontal * dt * 0.012;
      const x = limit(axis(io, 'ArrowRight', 'ArrowLeft') + (locked ? 0 : horizontal), -1, 1);
      const y = limit(axis(io, 'ArrowDown', 'ArrowUp') + axis(io, 'KeyS', 'KeyW'), -1, 1);
      if (x || y) contact(tip.x + dt * x * 1.67, tip.y + dt * y * 1.67);
      if (io.pressed('KeyC') || (m.clicked && m.x >= 424 && m.y >= 120 && m.y < 145)) contact(0, 0);
      if (m.clicked && overTip) hold = 'tip';
      else if (m.clicked && placing) hold = 'place';
      else if (m.clicked && onBed) hold = 'cloth';
      else if (m.clicked && m.x >= 424 && m.y >= 148 && m.y < 181) hold = 'meter';
      else if (m.clicked && m.x >= 424 && m.y >= 181 && m.y < 226) hold = 'button';
      else if (io.pressed('Space')) hold = 'key';
      if (['cloth', 'button', 'key'].includes(hold)) sound('move');
    }
    if (!hold) return;
    const released = hold === 'key' ? !io.held('Space') : m.released || !m.down;
    if (hold === 'meter') {
      power=limit((m.x-429)/74,0,1);
      preset=power>0;
    } else if (hold === 'tip') contact((m.x - TIP.x) / TIP.r, (m.y - TIP.y) / TIP.r);
    else if (hold === 'place') {
      const x = Math.min(0, m.x - BAULK),
        y = m.y - CY,
        k = D / Math.max(D, Math.hypot(x, y));
      f.place(BAULK + x * k, CY + y * k);
    } else {
      if (touch && hold === 'cloth' && Math.hypot(m.x - w.x, m.y - w.y) > 1)
        aim = Math.atan2(m.y - w.y, m.x - w.x);
      if(!preset)power = Math.min(1, power + dt / 1.25);
      if (released) {
        if (preset || power > 0.075) shoot();
        else power = 0;
      }
    }
    if (released) hold = '';
  }
  function drawAim() {
    const f = s.frame,
      w = f.white,
      key=[aim,tip.x,tip.y,power,count(),...f.balls.flatMap(b=>[b.x,b.y,b.on])].join(',');
    if(key!==previewKey){previewKey=key;preview=count()<4?guide(f.balls,aim,tip,power||1,count()):null}
    const hit=preview;
    const dx = Math.cos(aim),
      dy = Math.sin(aim);
    const cue = (d) => [w.x - d * dx - dy * tip.x * R * 0.5, w.y - d * dy + dx * tip.x * R * 0.5];
    const gap = 6 + power * 24;
    g.save();
    g.beginPath();
    g.rect(0, 30, 419, 225);
    g.clip();
    stroke(g, '#18111a', 4, cue(gap), cue(gap + 148));
    stroke(g, '#9a5531', 2.5, cue(gap + 65), cue(gap + 147));
    stroke(g, '#efd3a1', 2.2, cue(gap + 1), cue(gap + 75));
    stroke(g, '#75b6ec', 2, cue(gap), cue(gap + 2));
    g.beginPath();
    g.rect(X - 4, Y - 4, W + 8, H + 8);
    g.clip();
    if (hit) {
      const ray = (path, color, dash, offset = 0) => {
        if (!path || path.dist < 0.01) return;
        const pts = path.points.map((p) => [...p]);
        while(pts.length>1&&Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])<offset){
          offset-=Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1]); pts.shift();
        }
        if(pts.length<2)return;
        const len = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
        if (len > offset) {
          pts[0][0] += ((pts[1][0] - pts[0][0]) * offset) / len;
          pts[0][1] += ((pts[1][1] - pts[0][1]) * offset) / len;
        }
        g.setLineDash(dash);
        stroke(g, color, 0.86, ...pts);
        g.setLineDash([]);
        for (const point of path.cushions) disc(g, ...point, 1.57, color);
      };
      ray(hit, '#fffdebe8', [2.5, 2], R);
      ray(hit.rebound, '#83f4e6da', [4, 2], R);
      ray(hit.object, gold, [], R);
      if (hit.hit) {
        g.strokeStyle = paper;
        g.beginPath();
        g.arc(hit.x, hit.y, R, 0, pi * 2);
        g.stroke();
      }
    }
    if (f.hand) {
      g.strokeStyle = '#fcda7c';
      g.beginPath();
      g.arc(w.x, w.y, 6.5, 0, 2 * pi);
      g.stroke();
    }
    g.restore();
  }
  function score() {
    const f = s.frame;
    rect(g, 0, 0, 512, 30, ink);
    rect(g, 0, 29, 512, 1, brass);
    if (!f.shots) button(6, 4, 118, 21, f.versus ? 'M   TWO PLAYERS' : 'M   SOLO PRACTICE');
    else if (f.versus) {
      label('P1  ' + f.scores[0], 8, 10, f.player === 0 ? gold : paper, 1.24);
      label('P2  ' + f.scores[1], 74, 10, f.player === 1 ? gold : paper, 1.24);
    } else label('SCORE   ' + f.scores[0], 13, 9, gold, 1.45);
    label('BREAK  ' + f.run, 144, 10, whiteText, 1.13);
    label('BEST  ' + f.high, 231, 10, gold, 1.13);
    const k = f.on;
    disc(g, 309, 14, 6, k === 'colour' ? paper : colors[k]);
    label(k === 'colour' ? 'COLOUR' : k.toUpperCase(), 319, 10, paper);
  }
  const whiteText = '#ffffff',
    brass = '#b89151';
  function tableUI() {
    const f = s.frame;
    if (!shot && !f.finished) drawAim();
    score();
    rect(g, 420, 31, 92, 224, panel);
    mid('CUE TIP', 464, 39, gold, 1.14);
    const { x, y, r } = TIP;
    const ball = g.createRadialGradient(x - 11, y - 11, 1, x, y, r);
    ball.addColorStop(0, '#ffffff');
    ball.addColorStop(0.7, '#e6e2cf');
    ball.addColorStop(1, '#8e918f');
    disc(g, x, y, r, ball);
    stroke(g, '#45505e55', 1, [x - r, y], [x + r, y]);
    stroke(g, '#45505e55', 1, [x, y - r], [x, y + r]);
    g.strokeStyle = '#63738188';
    g.beginPath();
    g.arc(x, y, r * 0.52, 0, 2 * pi);
    g.stroke();
    const px = x + tip.x * r * 0.76,
      py = y + tip.y * r * 0.76;
    disc(g, px, py, 4.2, ink);
    disc(g, px, py, 3, '#e82e22');
    const spin = [
      tip.y < -0.15 ? 'FOLLOW' : tip.y > 0.15 ? 'DRAW' : '',
      tip.x < -0.15 ? 'LEFT' : tip.x > 0.15 ? 'RIGHT' : '',
    ]
      .filter(Boolean)
      .join(' ');
    mid(spin || 'CENTRE', 464, 121, mint);
    mid('C   RESET', 464, 134, paper, 0.9);
    mid(power ? 'POWER  ' + Math.round(power * 100) + '%' : 'DRAG POWER', 464, 151, gold);
    rect(g, 428, 164, 76, 10, '#040b11');
    rect(g, 429, 165, 74 * power, 8, power > 0.85 ? '#f96b47' : mint);
    button(427, 184, 77, 33, shot ? 'IN PLAY' : 'SHOOT', !shot);
    mid(f.balls.filter((b) => b.on && b.k === 'red').length + ' REDS', 465, 225, paper);
    mid(status(), 465, 239, count() ? gold : mint, 0.88);
    rect(g, 0, 255, 512, 33, ink);
    button(5, 260, 87, 23, 'ESC  LOUNGE');
    mid(
      messageT > 0
        ? message
        : shot
          ? 'HOLD SPACE TO SPEED UP PLAY'
          : touch
            ? 'TAP TO AIM     /     DRAG CUE TIP FOR SPIN'
            : locked
              ? 'A / D   FINE AIM     W / S   SPIN     Q / RMB   UNLOCK'
              : 'MOUSE   AIM     Q / RMB   LOCK     WASD / ARROWS   SPIN',
      297,
      260,
      messageT > 0 ? gold : paper,
    );
    mid(
      shot
        ? 'BALLS IN MOTION'
        : preset ? 'POWER SET    /    SHOOT OR SPACE    /    ESC RESET' : power
          ? 'RELEASE TO SHOOT      ESC   CANCEL'
          : (f.hand ? 'DRAG WHITE IN D    /    ' : '') +
            (touch ? 'HOLD AND RELEASE TO SHOOT' : 'HOLD CLICK OR SPACE TO SHOOT'),
      297,
      275,
      mint,
    );
    if (f.finished) {
      rect(g, 83, 110, 266, 61, ink);
      mid(message, 216, 123, gold, 1.25);
      mid('ENTER   /   NEW FRAME', 216, 147);
    }
  }
  function barUI() {
    rect(g, 331, 29, 175, 216, '#0d1019ef');
    rect(g, 331, 29, 175, 2, brass);
    mid('THE PADDOCK', 418, 42, gold, 1.52);
    mid(
      (s.frame.versus ? 'P' + (s.frame.player + 1) + '   ' : '') +
        count() +
        ' DRINK' +
        (count() === 1 ? '' : 'S') +
        '  /  ' +
        status(),
      418,
      61,
      paper,
      0.87,
    );
    drinks.forEach((d, i) => {
      const y = 76 + i * 43;
      rect(g, 338, y, 161, 39, i === selection ? '#3c3027' : '#151e26');
      if (i === selection) rect(g, 338, y, 2, 39, gold);
      label(d.name, 346, y + 6, i === selection ? gold : paper, 1.08);
      label(d.note, 346, y + 23, '#d0c3b6', 0.83);
    });
    const busy = s.order && s.service < readyAt;
    const phase =
      s.service > 3.45
        ? 'SERVING...'
        : selection === 0 && s.service < 1.3
          ? 'SHAKING...'
          : selection === 1 && s.service > 1.88
            ? 'STIRRING...'
            : 'POURING...';
    const action = s.sip ? 'CHEERS!' : busy ? phase : s.order ? 'ENTER   DRINK' : 'ENTER   ORDER';
    button(339, 208, 159, 28, action, !busy && !s.sip);
    rect(g, 0, 253, 512, 35, ink);
    button(5, 259, 88, 23, 'ESC  LOUNGE');
    const msg = s.sip
      ? status()
      : busy
        ? 'THE PADDOCK   /   ' + s.order.name
        : s.order
          ? rename(s.order.line)
          : 'W / S   SELECT      ENTER   ORDER      DRINKS REDUCE SHOT GUIDES';
    const lines = wrap(msg, 390);
    lines.forEach((l, i) => mid(l, 299, lines.length > 1 ? 259 + i * 13 : 266, paper));
  }
  return {
    enter() {
      homeAim();
    },
    get area() {
      return active ? s.area : 'lounge';
    },
    get frame() {
      return s.frame;
    },
    get cue() {
      return { aim, power, locked, tip: { ...tip }, moving: !!shot };
    },
    get drinks() {
      return count();
    },
    get ready() {
      return !!s.order && s.service >= readyAt && !s.sip;
    },
    get order() {
      return s.order?.name;
    },
    cursor(m) {
      if (!active || s.area !== 'table' || s.zoom < 1 || shot || s.frame.finished) return '';
      if (hold==='meter'||(m.x>=424&&m.y>=148&&m.y<181))return 'ew-resize';
      if (hold === 'place') return 'grabbing';
      if (s.frame.hand && Math.hypot(m.x - s.frame.white.x, m.y - s.frame.white.y) < 9) return 'grab';
      if (Math.hypot(m.x - TIP.x, m.y - TIP.y) < TIP.r + 5) return 'crosshair';
      if (overBed(m) && !locked && !hold) return 'crosshair';
    },
    toggleAim,
    blur: cancelCharge,
    update(dt, io) {
      touch = io.mouse.type === 'touch';
      if (touch) locked = false;
      t += dt;
      tick -= dt;
      thud -= dt;
      messageT -= dt;
      if (s.order) {
        if (s.service < readyAt && s.service + dt >= readyAt) sound('ding');
        s.service += dt;
        if (s.sip) {
          s.sip += dt;
          if (s.sip >= sipTime) clearGlass();
        }
      }
      for (const b of s.sinks) b.age += dt;
      s.sinks = s.sinks.filter((b) => b.age < 0.24);
      const rolling = !!shot;
      const fast = active && s.area === 'table' && io.held('Space');
      for (let i = 0; shot && i < (fast ? 4 : 1); i++) play(dt);
      if ((hold||preset) && io.pressed('Escape')) {
        cancelCharge();
        return;
      }
      s.zoom = limit(s.zoom + dt * (active ? 1.95 : -1.95), 0, 1);
      if (active && (io.pressed('Escape') || (io.mouse.clicked && io.mouse.y > 253 && io.mouse.x < 95))) {
        exit();
        return;
      }
      if (!s.zoom && !active) walk(dt, io);
      else if (active && s.zoom === 1) {
        if (s.area === 'bar') order(io);
        else if (!rolling) table(dt, io);
      }
    },
    draw() {
      if (club) club.render(g, s, t);
      else {
        rect(g, 0, 0, 512, 288, '#251522');
        if (s.zoom === 1 && s.area === 'table') {
          g.drawImage(bed, X - 14, Y - 14, W + 28, H + 28);
          for (const b of s.frame.balls) if (b.on) disc(g, b.x, b.y, R, colors[b.k]);
        } else {
          mid('THE PADDOCK', 193, 63, gold, 2);
          button(112, 88, 161, 20, 'B    BAR');
          g.drawImage(bed, 77, 120, 232, 124);
        }
      }
      if (s.zoom === 1) {
        if (s.area === 'table') tableUI();
        else barUI();
      }
      if (!s.zoom) {
        rect(g, 0, 251, 512, 37, ink);
        button(7, 257, 128, 24, 'T   PLAY SNOOKER', near === 'table');
        button(373, 257, 132, 24, 'B   VISIT BAR', near === 'bar');
        mid('WASD   WALK    /    SPACE   INTERACT', 254, 265);
      }
    },
    leave() {
      club?.dispose();
    },
  };
}
