// Rest On Your Laurels: the end of the season, the Team Principal's darkened home office, the
// trophies in their case, a glass of scotch and the cat with her kittens. No score. Pet the cat,
// pick up a kitten, press L for the laser pointer.
import { rect, ellipse } from '../gfx.js';
import { text, measure } from '../font.js';
import { drawBoard } from './board.js';
const room = new Image();
room.src = new URL('../../summer/laurels.png', import.meta.url).href;
import { TEAMS } from '../data.js';
import { rename } from '../banter.js';

const FY0 = 203,
  FY1 = 268,
  FX0 = 22,
  FX1 = 362; // where the cats can go
const INK = '#120c0a';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const MUM = { bw: 34, bh: 14, leg: 8, hs: 16, tail: 6, sz: 3, walk: 44, run: 150, reach: 56, jump: 190 };
const KID = { bw: 14, bh: 6, leg: 3, hs: 9, tail: 3, sz: 2, walk: 34, run: 128, reach: 24, jump: 130 };
const PALS = {
  mum: { o: '#b09a7c', O: '#6e5a44', l: '#ecdfc8', p: '#d88a8a', e: '#b8e070', E: '#101014' },
  ginger: { o: '#e09040', O: '#a85a20', l: '#f8e0b8', p: '#e89a9a', e: '#b8e070', E: '#101014' },
  snow: { o: '#e4e4e8', O: '#b0b0b8', l: '#ffffff', p: '#f0a8b0', e: '#90c8f0', E: '#101014' },
  smoke: { o: '#808590', O: '#55585f', l: '#c8ccd4', p: '#d88a8a', e: '#d8d870', E: '#101014' },
  patch: { o: '#3a3430', O: '#d88030', l: '#f4efe4', p: '#e89a9a', e: '#b8e070', E: '#f4efe4' },
};

// ---------------------------------------------------------------- the room
// Where each trophy stands: one per podium finish (both cars can earn one in the same race),
// along the middle shelf, then the bottom one, bunching up as the season fills them.
// The constructors' cup gets the top shelf to itself.
function trophySlots(data) {
  const list = (data && data.list) || [],
    out = [];
  const rows =
    list.length <= 6
      ? [list]
      : [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))];
  rows.forEach((row, r) => {
    const n = row.length,
      sp = Math.min(31, 155 / Math.max(1, n - 1 || 1)),
      y = r ? 123 : 88;
    row.forEach((tr, i) =>
      out.push({ ...tr, x: Math.round(260 + (i - (n - 1) / 2) * sp), y, big: Math.min(1.32, sp / 21) }),
    );
  });
  if (data && data.champ) out.push({ champ: true, x: 260, y: 53, big: 1.65, tier: 1 });
  return out;
}
// ---------------------------------------------------------------- the cats
const FOOD = { x: 40, y: 200 },
  WATER = { x: 356, y: 262 },
  BOX = { x: 108, y: 207 };
const CHASING = new Set(['notice', 'stalk', 'chase', 'wiggle', 'pounce', 'bat']);
function newCat(kid, pal, x, y) {
  return {
    kid,
    P: kid ? KID : MUM,
    pal,
    x,
    y,
    z: 0,
    vz: 0,
    vx: 0,
    vy: 0,
    jx: 0,
    flip: Math.random() < 0.5,
    s: 'sit',
    t: 1 + Math.random() * 2,
    step: 0,
    lag: 0.15 + Math.random() * 0.5,
    cool: 0,
    tx: x,
    ty: y,
  };
}
const say = (c, s, t) => {
  c.s = s;
  c.t = t;
};

export default function make(ctx) {
  const { g, W, H, A } = ctx;
  const sfx = (n, p) => {
    try {
      A.sfx(n, p);
    } catch (e) {}
  };

  const slots = trophySlots(ctx.data);
  const sparkles = slots.map((s) => [s.x - Math.round(3 * s.big), s.y - Math.round(19 * s.big)]);
  const year = (ctx.data && ctx.data.year) || 2027;
  const ORD = { 1: 'WINNER', 2: 'SECOND', 3: 'THIRD' };
  const captionOf = (s) =>
    s.champ
      ? ['CONSTRUCTORS CHAMPIONS', `${TEAMS[0].name.toUpperCase()}, ${year}`]
      : [`ROUND ${s.round}: ${s.track.toUpperCase()}`, `${ORD[s.tier]}: ${s.driver.toUpperCase()}`];
  const slotAt = (x, y) =>
    slots
      .slice()
      .reverse()
      .find((s) => Math.abs(x - s.x) <= 9 * s.big && y >= s.y - 23 * s.big && y <= s.y);
  const mum = newCat(false, PALS.mum, 170, 236);
  const kids = [
    newCat(true, PALS.ginger, 120, 250),
    newCat(true, PALS.snow, 214, 256),
    newCat(true, PALS.smoke, 250, 222),
    newCat(true, PALS.patch, 92, 216),
  ];
  const cats = [mum, ...kids];
  mum.s = 'loaf';
  mum.t = 3;

  let clock = 0,
    laser = false,
    firstLaser = true,
    held = null,
    petting = false,
    petT = 0,
    petLimit = 6,
    grumpy = 0,
    purrT = 0,
    heartT = 0,
    sentDone = false;
  let level = 1,
    toast = null,
    hint = 1;
  const hearts = [],
    zs = [],
    lastMouse = { x: 200, y: 220 };
  const CHIP = { x: 6, y: 6, w: 92, h: 15 },
    DECANTER = {x:380,y:116,w:19,h:36},
    GLASS = { x: 356, y: 133, w: 24, h: 24 };
  const glassX = 369,
    glassY = 141;
  const inside = (m, r) => m.x >= r.x && m.y >= r.y && m.x < r.x + r.w && m.y < r.y + r.h;
  const note = (s, t = 3.6) => {
    toast = { s: rename(s), t };
  };
  const hitbox = (c) => {
    const P = c.P,
      w = c.s === 'sit' || c.s === 'pet' ? P.hs + 8 : P.bw + P.hs;
    return { x: c.x - w / 2, y: c.y - c.z - P.bh - P.leg - P.hs - 2, w, h: P.bh + P.leg + P.hs + 6 };
  };
  const heart = (x, y) => hearts.push({ x, y, t: 0, dx: (Math.random() - 0.5) * 14 });

  function toggleLaser() {
    laser = !laser;
    sfx('tick', laser ? 0.8 : 0.2);
    if (laser && firstLaser) {
      firstLaser = false;
      note('The board wishes to pursue this matter.');
    }
    if (laser) {
      if (petting) {
        petting = false;
        if (mum.s === 'pet') say(mum, 'sit', 0.2);
      }
    }
  }
  function moveTo(c, tx, ty, v, dt) {
    const dx = tx - c.x,
      dy = ty - c.y,
      d = Math.hypot(dx, dy);
    if (d < 0.5) return true;
    const k = Math.min(1, (v * dt) / d);
    c.x += dx * k;
    c.y += dy * k;
    if (Math.abs(dx) > 1.5) c.flip = dx < 0;
    c.step += v * dt * (c.kid ? 0.55 : 0.28);
    return false;
  }
  function pounce(c, tx, ty) {
    const P = c.P,
      air = (2 * P.jump) / 520;
    c.vz = P.jump;
    c.jx = (tx - c.x) / air;
    c.jy = (ty - c.y) / air;
    say(c, 'pounce', air + 0.2);
    if (tx !== c.x) c.flip = tx < c.x;
  }
  function idleBrain(c, dt) {
    const P = c.P;
    if (c.s.startsWith('go-')) {
      if (moveTo(c, c.tx, c.ty, P.walk, dt) || c.t <= 0) {
        const job = c.s.slice(3);
        if (job === 'box') {
          say(c, 'inbox', 3 + Math.random() * 3);
          if (!c.kid) note('The board is in closed session.');
        } else {
          c.flip = job === 'eat';
          say(c, job, 3 + Math.random() * 3);
        }
      }
      return;
    }
    if (c.s === 'inbox' && c.t <= 0) {
      c.y = BOX.y + 8;
      say(c, 'sit', 1.5);
      sfx('tick', 0);
      return;
    }
    if (c.t > 0) {
      if (c.s === 'eat' && Math.random() < dt * 3) sfx('tick', -0.5);
      if (c.s === 'walk' || c.s === 'zoom') {
        if (moveTo(c, c.tx, c.ty, c.s === 'zoom' ? P.run * 0.8 : P.walk, dt)) c.t = 0;
      }
      if (c.s === 'nap' && Math.random() < dt * 0.7) zs.push({ x: c.x + 6, y: c.y - P.bh - 8, t: 0 });
      return;
    }
    const roomX = () => FX0 + 16 + Math.random() * (FX1 - FX0 - 32),
      roomY = () => FY0 + Math.random() * (FY1 - FY0);
    // now and then: a meal, a drink, or a visit to the box
    const errand = Math.random();
    if (errand < 0.09) {
      c.tx = FOOD.x + (c.kid ? 10 : 16);
      c.ty = FOOD.y + 2;
      c.flip = true;
      say(c, 'go-eat', 8);
      return;
    }
    if (errand < 0.16) {
      c.tx = WATER.x - (c.kid ? 10 : 16);
      c.ty = WATER.y - 2;
      c.flip = false;
      say(c, 'go-drink', 8);
      return;
    }
    if (errand < 0.2) {
      c.tx = BOX.x;
      c.ty = BOX.y + 2;
      say(c, 'go-box', 8);
      return;
    }
    if (!c.kid) {
      const r = Math.random();
      if (r < 0.34) {
        c.tx = roomX();
        c.ty = roomY();
        say(c, 'walk', 6);
      } else if (r < 0.64) say(c, 'loaf', 6 + Math.random() * 8);
      else if (r < 0.82) say(c, 'groom', 3 + Math.random() * 2);
      else say(c, 'sit', 2 + Math.random() * 3);
      return;
    }
    const r = Math.random();
    if (mum.s === 'loaf' && r < 0.3) {
      c.tx = clamp(mum.x + (Math.random() < 0.5 ? -30 : 30), FX0, FX1);
      c.ty = clamp(mum.y + 8, FY0, FY1);
      say(c, 'walk', 4);
    } else if (r < 0.5) {
      c.tx = clamp(mum.x + (Math.random() - 0.5) * 120, FX0, FX1);
      c.ty = clamp(mum.y + (Math.random() - 0.5) * 50, FY0, FY1);
      say(c, 'walk', 4);
    } else if (r < 0.68) {
      c.tx = roomX();
      c.ty = roomY();
      say(c, 'zoom', 2.2);
    } else if (r < 0.82) say(c, 'sit', 1 + Math.random() * 2);
    else say(c, 'nap', 3 + Math.random() * 5);
  }
  function chaseBrain(c, dot, dt) {
    const P = c.P,
      d = Math.hypot(dot.x - c.x, dot.y - c.y);
    if (!CHASING.has(c.s)) say(c, 'notice', c.lag);
    switch (c.s) {
      case 'notice':
        if (dot.x !== c.x) c.flip = dot.x < c.x;
        if (c.t <= 0) say(c, c.kid ? 'chase' : 'stalk', 9);
        break;
      case 'stalk':
        moveTo(c, dot.x, dot.y, 42, dt);
        if (d < P.reach) say(c, 'wiggle', 0.55);
        else if (d > 170) say(c, 'chase', 9);
        break;
      case 'chase':
        moveTo(c, dot.x, dot.y, P.run * (c.kid ? 0.85 + 0.25 * Math.sin(clock * 7 + c.lag * 9) : 1), dt);
        if (d < P.reach) say(c, 'wiggle', c.kid ? 0.14 + Math.random() * 0.2 : 0.4);
        break;
      case 'wiggle':
        if (dot.x !== c.x) c.flip = dot.x < c.x;
        if (c.t <= 0) pounce(c, dot.x, dot.y);
        break;
      case 'pounce':
        if (c.z <= 0 && c.vz === 0) {
          say(c, 'bat', 0.3 + Math.random() * 0.3);
          sfx('tick', c.kid ? 0.1 : 0);
          if (Math.hypot(dot.x - c.x, dot.y - c.y) < (c.kid ? 16 : 26)) heart(c.x, c.y - P.hs - P.bh - 6);
        }
        break;
      case 'bat':
        if (c.t <= 0)
          say(c, d < P.reach ? 'wiggle' : c.kid || d > 110 ? 'chase' : 'stalk', d < P.reach ? 0.3 : 9);
        break;
    }
  }

  return {
    get scotch(){return level},
    enter() {
      clock = 0;
    },
    update(dt, io) {
      clock += dt;
      const m = io.mouse;
      lastMouse.x = m.x;
      lastMouse.y = m.y;
      if (toast && (toast.t -= dt) <= 0) toast = null;
      if (clock > 16) hint = Math.max(0, hint - dt * 0.6);
      if (clock > 25 && !sentDone) {
        sentDone = true;
        ctx.done();
      }
      grumpy = Math.max(0, grumpy - dt);

      if (io.pressed('KeyL') || (m.clicked && inside(m, CHIP))) toggleLaser();
      if(m.clicked && inside(m,DECANTER)){
        if(level<1){level=1;sfx('clunk');note('Hargreaves pours another. The board abstains.')}
        else note('Already full.');
      }else if (m.clicked && inside(m, GLASS)) {
        if (level > 0.05) {
          level = Math.max(0, level - 0.25);
          sfx('blip', 200);
          if (level === 0) note('The glass is empty. The decanter is not.');
        } else note('Click the decanter to refill.');
      } else if (m.clicked && !laser && !inside(m, CHIP)) {
        // kittens come up in the hand, the cat gets stroked
        const kit = kids.filter((c) => inside(m, hitbox(c))).sort((a, b) => b.y - a.y)[0];
        if (kit) {
          held = kit;
          kit.z = 0;
          kit.vz = 0;
          say(kit, 'held', 99);
          sfx('mew', 1100 + Math.random() * 300);
          if (Math.random() < 0.3) note('A junior member of the board has been called upstairs.');
        } else if (inside(m, hitbox(mum)) && mum.z === 0) {
          if (grumpy > 0) {
            sfx('miss');
            note('The board has no further comment at this time.');
          } else {
            petting = true;
            petT = 0;
            petLimit = 5 + Math.random() * 5;
            say(mum, 'pet', 99);
            if (Math.random() < 0.4) note('Hargreaves reports to the board.');
          }
        }
      }
      if (m.released) {
        if (held) {
          const c = held,
            fy = clamp(m.y + 12, FY0, FY1);
          c.x = clamp(c.x, FX0, FX1);
          c.z = Math.max(0, fy - m.y);
          c.y = fy;
          c.vz = 0;
          say(c, 'tumble', 0.7);
          held = null;
          sfx('mew', 900);
        }
        if (petting) {
          petting = false;
          if (mum.s === 'pet') say(mum, 'sit', 1.6);
        }
      }
      if (held) {
        held.x = clamp(m.x, 8, W - 8);
        held.y = clamp(m.y, 20, H - 6);
      }
      if (petting) {
        petT += dt;
        purrT -= dt;
        heartT -= dt;
        if (purrT <= 0) {
          purrT = 0.12;
          sfx('purr');
        }
        if (heartT <= 0) {
          heartT = 0.55;
          heart(mum.x + (Math.random() - 0.5) * 16, mum.y - 44);
        }
        if (petT > petLimit) {
          petting = false;
          grumpy = 4;
          say(mum, 'swat', 0.7);
          sfx('mew', 420);
          note('The board has swatted the Team Principal.');
        }
        if (!inside(m, hitbox(mum))) {
          petting = false;
          say(mum, 'sit', 1.6);
        }
      }
      const dot = laser && m.x >= 0 ? { x: clamp(m.x, FX0, FX1), y: clamp(m.y, FY0, FY1) } : null;
      for (const c of cats) {
        if (c === held) continue;
        c.t -= dt;
        c.cool = Math.max(0, c.cool - dt);
        if (c.z > 0 || c.vz !== 0) {
          c.vz -= 520 * dt;
          c.z += c.vz * dt;
          if (c.s === 'pounce') {
            c.x += c.jx * dt;
            c.y += c.jy * dt;
          }
          if (c.z <= 0) {
            c.z = 0;
            c.vz = 0;
          }
        }
        c.x = clamp(c.x, FX0, FX1);
        c.y = clamp(c.y, c.s.startsWith('go-') || c.s === 'eat' || c.s === 'inbox' ? 180 : FY0, FY1);
        if (c.s === 'pet') continue;
        if (c.s === 'inbox' && dot) {
          c.y = BOX.y + 8;
          say(c, 'sit', 0.2);
        }
        if (c.s === 'tumble' || c.s === 'swat') {
          if (c.t <= 0) say(c, 'sit', 0.8);
          continue;
        }
        if (dot && !(c === mum && grumpy > 0)) chaseBrain(c, dot, dt);
        else if (CHASING.has(c.s)) say(c, 'lost', 1 + Math.random());
        else if (c.s === 'lost') {
          if (c.t <= 0) say(c, 'sit', 1);
        } else idleBrain(c, dt);
      }
      // kittens at full tilt run into each other
      for (let i = 0; i < kids.length; i++)
        for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i],
            b = kids[j];
          if (
            (a.s === 'chase' || a.s === 'zoom') &&
            (b.s === 'chase' || b.s === 'zoom') &&
            !a.cool &&
            !b.cool &&
            Math.hypot(a.x - b.x, a.y - b.y) < 9
          ) {
            say(a, 'tumble', 0.6);
            say(b, 'tumble', 0.6);
            a.cool = b.cool = 2.5;
            sfx('mew', 1300);
          }
        }
      for (const h2 of hearts) h2.t += dt;
      while (hearts.length && hearts[0].t > 1.3) hearts.shift();
      for (const z of zs) z.t += dt;
      while (zs.length && zs[0].t > 1.8) zs.shift();
    },
    draw() {
      const T = clock;
      if (room.naturalWidth) g.drawImage(room, 0, 0, W, H);
      else rect(g, 0, 0, W, H, '#170e19');
      const gloss=(x,w,colors)=>{
        const grad=g.createLinearGradient(x,0,x+w,0);
        colors.forEach((color,i)=>grad.addColorStop(i/(colors.length-1),color));return grad;
      };
      const facet=(col,...pts)=>{
        g.beginPath();for(const p of pts)g.lineTo(...p);g.closePath();g.fillStyle=col;g.fill();
      };
      const brass=['#5e3016','#cc7628','#fff1ac','#a76321','#f9b349','#67311b'];
      for(const bowl of [FOOD,WATER]){
        const {x,y}=bowl;
        const enamel=gloss(x-14,28,['#130e23','#335282','#7597be','#253456','#12162f','#422536']);
        ellipse(g,x+3,y+1,16,4,'#100611ac');
        for(let j=0;j<9;j++)ellipse(g,x,y-j,14-j*.35,3.65,j===1||j===8?gloss(x-12,24,brass):enamel);
        ellipse(g,x,y-8,9.6,2.94,'#140e19');
        if(bowl===FOOD){
          for(let i=0;i<32;i++)ellipse(g,x+8*Math.sin(i*13)*Math.sqrt(i/32),y-9+2*Math.cos(i*13),1.45,1.15,['#a4511e','#e79748','#66311b'][i%3]);
        }else{
          ellipse(g,x,y-7.7,9,2.42,gloss(x-9,18,['#38629a','#9dddf8','#376389']));
          ellipse(g,x+3*Math.sin(T),y-8,3,.49,'#fffce7');
        }
        ellipse(g,x,y-2.4,1.4,1,'#ffd576');
        for(let k=-1;k<2;k++)ellipse(g,x+k*1.4,y-4.3+Math.abs(k)*.5,.5,.6,'#ffd576');
      }
      // Panelled walnut litter tray with a rolled brass edge and granular fill.
      ellipse(g,110,208,28,5,'#0c0308ab');
      facet('#301122',[81,193],[89,185],[126,185],[133,193],[131,208],[84,208]);
      facet(gloss(81,52,brass),[81,194],[88,184],[127,184],[133,194]);
      facet('#422021',[84,193],[89,185],[126,185],[130,193]);
      facet('#b77e4c',[84,194],[91,188],[125,188],[130,194]);
      for(let i=0;i<82;i++)rect(g,90+i*17%36,188.6+i*11%5,1.45,.76,['#633721','#e4af77','#87512d'][i%3]);
      rect(g,84,194,47,13,gloss(84,47,['#4f1820','#a3451d','#652219','#34111c']));
      rect(g,82,193,51,2,gloss(82,51,brass));
      for(const x of [85,128])rect(g,x,195,2,13,gloss(x,2,brass));
      rect(g,91,197,33,8,'#361721');
      g.fillStyle='#ffc971';g.font='bold 5px Arial';g.fillText('THE BOARD',92,203);
      // A walnut canopy with brass beading and a shadowed opening.
      facet('#26101a',[82,175],[132,175],[130,193],[84,193]);
      facet('#100911',[88,179],[126,179],[125,191],[89,191]);
      for(const x of [82,127]){
        rect(g,x,174,5,20,gloss(x,5,['#38101b','#bc6933','#5b2214']));
        rect(g,x,191,5,2,gloss(x,5,brass));
      }
      facet('#481c19',[78,176],[106,162],[136,176]);
      facet(gloss(78,58,['#592521','#9b4528','#702819','#391416']),[78,175],[88,164],[126,164],[136,175]);
      for(let i=-3;i<=3;i++)facet('#39131883',[107+5*i,165],[108+5*i,165],[108+7*i,175],[107+7*i,175]);
      rect(g,78,175,58,2,gloss(78,58,brass));
      rect(g,87,163,40,1.2,gloss(87,40,brass));
      const hidden=cats.filter(cat=>cat.s==='inbox');
      hidden.slice(0,3).forEach((cat,i)=>{
        const x=107+14*(i-(Math.min(3,hidden.length)-1)/2),y=186+.48*Math.sin(T*3+i);
        const blink=Math.min(1,Math.abs((T+i*1.7)%4-2)*11);
        g.save();g.translate(x,y);
        facet(cat.pal.o,[-6,3],[-6,-6],[-2,-3],[2,-3],[6,-6],[6,3]);
        for(const side of [-1,1]){
          g.save();g.translate(2.88*side,0);g.scale(1,Math.max(.05,blink));
          const iris=g.createRadialGradient(0,-.45,.18,0,0,2.33);
          iris.addColorStop(0,'#fffec7');iris.addColorStop(.56,'#deb957');iris.addColorStop(1,'#427449');
          g.beginPath();g.moveTo(-2.45,0);g.bezierCurveTo(-1,-2.42,1.4,-2.56,2.45,-.22);
          g.bezierCurveTo(1.8,2.05,-1.6,2.35,-2.45,0);g.fillStyle=iris;g.fill();
          g.beginPath();g.ellipse(.5*Math.sin(T*1.9),0,.86,1.57,0,0,2*Math.PI);g.fillStyle='#130917';g.fill();
          g.beginPath();g.arc(-.56,-.7,.46,0,2*Math.PI);g.fillStyle='#fffdeb';g.fill();
          g.restore();
        }
        g.restore();
      });
      drawBoard(g, slots, cats, held, T, laser ? lastMouse : null);
      // trophies catch the light now and then
      sparkles.forEach(([x, y], i) => {
        const k = (T * 0.31 + i * 0.37) % 1;
        if (k < 0.09) {
          const s = k < 0.045 ? 2 : 1;
          rect(g, x - s, y, s * 2 + 1, 1, '#ffffff');
          rect(g, x, y - s, 1, s * 2 + 1, '#ffffff');
        }
      });
      g.save();g.translate(glassX,glassY);
      const crystal=gloss(-8,16,['#fff2bbba','#80534755','#ffe1b37f','#7a85955c','#36192391','#fff5cdcc']);
      ellipse(g,0,11,9,2.25,'#170811c4');
      facet(crystal,[-8,-3],[8,-3],[6.4,10],[-6.4,10]);
      ellipse(g,0,10,6.5,1.74,crystal);
      if(level){
        const h=8-level*9;
        facet(gloss(-7,14,['#5e2012','#e47709','#ffa729','#822510']),[-7,h],[7,h],[6,8],[-6,8]);
        ellipse(g,0,h,7,1.38,'#ffb63d');ellipse(g,0,8,6,1.32,'#ab4708');
      }
      for(let i=-6;i<6;i+=3){
        facet('#fffdd859',[i,9],[i+1.5,4],[i+3,9],[i+1.5,7]);
        facet('#fffada5c',[i,4],[i-1,-2],[i+1,2]);
      }
      ellipse(g,0,-3,8,1.8,'#f7d6ad');ellipse(g,0,-3,7,1.1,'#541d228f');
      rect(g,-6,-2,1,6,'#fff5d0');g.restore();
      for (const z of zs) {
        g.globalAlpha = Math.max(0, 1 - z.t / 1.8);
        text(g, 'z', z.x + z.t * 8, z.y - z.t * 16, '#c8d4f0');
        g.globalAlpha = 1;
      }
      for (const h2 of hearts) {
        const k = h2.t / 1.3,
          x = Math.round(h2.x + h2.dx * k),
          y = Math.round(h2.y - k * 26);
        g.globalAlpha = Math.max(0, 1 - k);
        rect(g, x - 2, y, 2, 2, '#ff6a8a');
        rect(g, x + 1, y, 2, 2, '#ff6a8a');
        rect(g, x - 2, y + 1, 5, 2, '#ff6a8a');
        rect(g, x - 1, y + 3, 3, 1, '#ff6a8a');
        rect(g, x, y + 4, 1, 1, '#ff6a8a');
        g.globalAlpha = 1;
      }
      for (const c of cats)
        if (c.s === 'lost')
          text(g, '?', c.x, c.y - c.P.bh - c.P.leg - c.P.hs - 8, '#ffd23a', {
            align: 'center',
            outline: INK,
          });
      // the laser, from his hand to wherever the mouse is
      if (laser) drawDot();
      // a caption for whichever trophy the pointer is over
      const hov = slotAt(lastMouse.x, lastMouse.y);
      if (hov) {
        const [a, b2] = captionOf(hov),
          w = Math.max(measure(a), measure(b2)) + 12,
          x = clamp(Math.round(lastMouse.x + 10), 4, W - w - 4),
          y = clamp(Math.round(lastMouse.y + 12), 4, H - 30);
        rect(g, x - 1, y - 1, w + 2, 26, INK);
        rect(g, x, y, w, 24, '#2a1c10');
        rect(g, x, y, w, 1, '#b89838');
        text(g, a, x + 6, y + 4, '#ffd23a');
        text(g, b2, x + 6, y + 14, '#f0e4c8');
      }
      // laser switch
      rect(g, CHIP.x, CHIP.y, CHIP.w, CHIP.h, INK);
      rect(g, CHIP.x + 1, CHIP.y + 1, CHIP.w - 2, CHIP.h - 2, laser ? '#5a1414' : '#241a16');
      rect(g, CHIP.x + 3, CHIP.y + 2, 11, 11, '#ffffff');
      rect(g, CHIP.x + 3, CHIP.y + 11, 11, 2, '#9aa0aa');
      text(g, 'L', CHIP.x + 9, CHIP.y + 4, '#0a0a10', { align: 'center' });
      text(g, laser ? 'LASER ON' : 'LASER OFF', CHIP.x + 19, CHIP.y + 4, laser ? '#ff8a7a' : '#a89a88');
      if (toast) {
        g.globalAlpha = clamp(toast.t * 2, 0, 1);
        text(g, toast.s, 200, 276, '#f0e4c8', { align: 'center', outline: INK });
        g.globalAlpha = 1;
      } else if (hint > 0) {
        g.globalAlpha = hint;
        text(g, 'HOLD TO PET OR LIFT   /   GLASS TO SIP   /   DECANTER TO REFILL', 200, 276, '#b8a890', {
          align: 'center',
          outline: INK,
        });
        g.globalAlpha = 1;
      }
    },
  };

  function drawDot() {
    const x = clamp(lastMouse.x, FX0, FX1),
      y = clamp(lastMouse.y, FY0, FY1);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.beginPath();
    g.moveTo(397, 163);
    g.lineTo(x, y);
    g.strokeStyle = '#fe211223';
    g.lineWidth = 0.57;
    g.stroke();
    for (const [X, Y, R] of [
      [397, 163, 3],
      [x, y, 8],
    ]) {
      g.save();
      g.translate(X, Y);
      g.scale(1, 0.57);
      const halo = g.createRadialGradient(0, 0, 0, 0, 0, R);
      halo.addColorStop(0, '#ffefcd');
      halo.addColorStop(0.16, '#ff1a0aff');
      halo.addColorStop(0.36, '#ff140457');
      halo.addColorStop(1, '#ff000000');
      g.fillStyle = halo;
      g.fillRect(-R, -R, 2 * R, 2 * R);
      g.restore();
    }
    g.restore();
  }
}
