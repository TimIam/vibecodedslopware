// The Summer Shutdown: a long season's midseason break, between rounds 6 and 7.
// A splash says the break has begun, then one of the minigame scenes below (picked at
// random) runs until the player presses Continue Season. < and > step through the scenes.
//
// A scene module: `export default function make(ctx)` returning
//   { enter(), update(dt, io), draw(T, io), leave?() }
// ctx: { g (the 512x288 2D context), W, H, A (audio.js), done(), data (whatever the host hands over) }
//   done() marks the scene as finished: the Continue Season button starts to pulse.
// io (read it in update; keyboard codes are KeyboardEvent.code, e.g. 'KeyW', 'Space'):
//   io.held(code), io.pressed(code)  true for one update after the key goes down
//   io.mouse: { x, y, down, clicked, released }  in game pixels; clicked and released last one update
// The Continue Season button sits at CONTINUE (below), drawn over every scene and taking its
// own clicks: keep important art and controls out of that corner. Comma and Period are reserved.
import { W, H, rect, ellipse, poly, canvas, mix, dith } from './gfx.js';
import { text } from './font.js';
import { scenery } from './minigames/holiday.js';
import { shutter } from './shutter.js';
import { TEAMS } from './data.js';
import { rename } from './banter.js';
import * as A from './audio.js';

export const CONTINUE = { x: 396, y: 4, w: 112, h: 16 };

const SCENES = [
  ['fishing', './minigames/fishing.js'],
  ['arcade', './minigames/arcade.js'],
  ['bar', './minigames/snooker.js'],
  ['jetski', './minigames/jetski.js'],
  ['hiking', './minigames/hiking.js'],
  ['laurels', './minigames/laurels.js', 'postseason'], // not part of the shutdown: only on its own host
];

const works=new Image();
works.src=new URL('../summer/works.png',import.meta.url).href;
import {livery} from './gfx.js';
function bakeSplash(){
  if(!works.naturalWidth)return null;
  const [c,b]=canvas(W*3,H*3);
  b.drawImage(works,0,0,c.width,c.height);
  livery(b,-2);
  const tm=TEAMS[0];
  // Draw the doors in factory coordinates, behind the parked cars and rear wings.
  b.save();
  b.scale(c.width/1672,c.height/941);
  const cutout=new Path2D('M650 510H1220V599H1208V603H1182L1147 606L1123 626H924L910 610L886 606L859 605L851 600H782V612H790V629H650Z');
  b.clip(cutout);
  shutter(b,671,526,175,101,tm.c1);
  shutter(b,883,528,154,99,tm.c1);
  shutter(b,1070,531,146,96,tm.c1);
  b.restore();
  b.scale(3,3);
  function sign(label,x,y,width,angle){
    b.save();b.translate(x,y);b.rotate(angle);b.transform(1,0,-.14,1,0,0);
    b.textAlign='center';b.font='italic 1000 15px Arial';b.lineWidth=1.1;
    b.strokeStyle='#091532';b.strokeText(label,0,0,width);
    b.fillStyle='#152a43';b.fillText(label,0,.89,width);
    b.fillStyle='#fffdea';b.fillText(label,0,-.35,width);b.restore();
  }
  sign(tm.name.toUpperCase(),290,148,160,.018);
  sign(tm.short.toUpperCase(),447,156,85,-.036);
  const sky=b.createLinearGradient(0,192,0,288);
  sky.addColorStop(0,'#01092100');sky.addColorStop(1,'#01071c');
  b.fillStyle=sky;b.fillRect(0,192,W,96);
  return c;
}

// only: scene ids this host offers. splash: show the shutdown splash first. label and song dress the host.
// reserved: key codes the scene wants for itself (kept away from the full screen and mute bindings).
export function makeBreak({ g, button, mouse, onContinue, only, splash = true, label = 'CONTINUE SEASON', song = 'break', reserved = [], data }) {
  const list = SCENES.filter(s => only ? only.includes(s[0]) : !s[2]);
  const held = new Set(), pressed = new Set();
  const m = { x: 0, y: 0, down: false, clicked: false, released: false };
  const io = { held: c => held.has(c), pressed: c => pressed.has(c), mouse: m,
    axis(x,y) {
      if(!m.down)return 0;
      const v=x*(m.x-m.startX)+y*(m.y-m.startY);
      return Math.sign(v)*Math.max(0,Math.min(1,(Math.abs(v)-4)/32));
    }
  };
  let phase = 'splash', idx = 0, cur = null, finished = false, t = 0, backdrop = null;
  const made = {};
  let plate=null,wait=0;
  const loading=()=>plate&&!plate.complete&&wait<4;
  const inButton = (x, y) => x >= CONTINUE.x && y >= CONTINUE.y && x < CONTINUE.x + CONTINUE.w && y < CONTINUE.y + CONTINUE.h;

  const loaded = list.map(([id, path]) => import(path).then(mod => { made[id] = mod.default; }).catch(e => console.error('[break]', id, e)));

  function show(i) {
    if (cur && cur.leave) cur.leave();
    idx = (i + list.length) % list.length;
    finished = false;
    held.clear(); pressed.clear();m.down=m.clicked=m.released=false;
    const id = list[idx][0];
    wait=0;
    plate=['laurels','arcade','bar','hiking'].includes(id)?null:scenery(({fishing:'river',jetski:'lagoon'})[id]||id);
    if (!made[id]) { cur = null; return; }
    cur = made[id]({ g, W, H, A, done: () => { finished = true; }, data: typeof data === 'function' ? data() : data });
    cur.enter();
  }
  function begin() {
    phase = 'game';
    Promise.all(loaded).then(() => {if(phase==='game')show(Math.floor(Math.random() * list.length))});
  }

  return {
    enter() { phase = 'splash'; t = 0; cur = null; held.clear(); pressed.clear(); A.music(song); A.setCrowd(0); A.setRain(0); A.duck(false); if (splash) backdrop = bakeSplash(); else begin(); },
    // all raw keys come here; only < and > stop the normal key handling
    raw(e, down) {
      const step = list.length < 2 || e.ctrlKey ? 0 : e.key === '>' || (e.code === 'Period' && e.shiftKey) ? 1 : e.key === '<' || (e.code === 'Comma' && e.shiftKey) ? -1 : 0;
      if (step) { if (down && phase === 'game' && !e.repeat) show(idx + step); return true; }
      if (down) { if (!e.repeat) { pressed.add(e.code); held.add(e.code); } if (phase === 'splash' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) begin(); }
      else held.delete(e.code);
      if (list[idx][0] === 'bar' && (e.code === 'KeyM' || (e.code === 'Escape' && cur?.area !== 'lounge'))) return true;
      if (list[idx][0] === 'hiking' && e.code === 'Escape' && !cur?.inRoom) return true;
      return reserved.includes(e.code);
    },
    cursor(p) { return cur?.cursor?.(p); },
    pointer(x, y, button) {
      if (button > 0 && cur?.toggleAim) {
        if (button === 2) cur.toggleAim();
        return null;
      }
      if (phase === 'splash') { begin(); return null; }
      if (inButton(x, y)) return null;
      m.startX=x;m.startY=y;m.down = true; m.clicked = true;
      return null;
    },
    pointerUp() { if (m.down) { m.down = false; m.released = true; } },
    update(dt) {
      t += dt;
      const p = mouse();
      m.moved = m.x !== p.x || m.y !== p.y;
      m.type = p.type;
      m.x = p.x; m.y = p.y;
      wait+=dt;
      if (phase === 'game' && cur && !loading()) cur.update(dt, io);
      pressed.clear();
      m.clicked = false; m.released = false;
    },
    draw() {
      const T = t; // the break keeps its own clock
      if (phase === 'splash') {
        backdrop ||= bakeSplash();
        if(backdrop)g.drawImage(backdrop,0,0,W,H);
        else rect(g,0,0,W,H,'#051336');
        g.save();g.textAlign='center';
        g.font='italic 1000 31px Arial';g.fillStyle='#041531';g.fillText('SUMMER SHUTDOWN',257,250);
        g.fillStyle='#fff';g.fillText('SUMMER SHUTDOWN',256,248);
        g.fillStyle=TEAMS[0].c2;g.fillRect(92,254,328,1.4);
        g.font='italic 900 9px Arial';g.fillStyle='#fff5c5';g.fillText('ROUND 06     /     TWO WEEKS OFF     /     PRESS ANY KEY',256,269);g.restore();
        return;
      }
      if(loading()){
        rect(g,0,0,W,H,'#051336');
        text(g,'SUMMER SHUTDOWN',256,127,'#fff',{align:'center',italic:true,scale:2});
        text(g,'LOADING'+'.'.repeat(1+Math.floor(t*4)%3),256,155,'#ffc830',{align:'center'});
      }else if (cur) cur.draw(T, io);
      else { rect(g, 0, 0, W, H, '#0a0c14'); }
      if(m.down&&cur?.joystick!==false&&['jetski','hiking'].includes(list[idx][0])){
        const x=io.axis(1,0),y=io.axis(0,1);
        g.save();
        for(const [a,b,r] of [[m.startX,m.startY,26],[m.startX+x*20,m.startY+y*20,10]]){
          g.beginPath();g.arc(a,b,r,0,Math.PI*2);g.fillStyle='#08255880';g.fill();g.strokeStyle='#fff';g.lineWidth=1;g.stroke()
        }
        g.restore();
      }
      const pulse = finished && (T * 2.5 % 1) < 0.5;
      button(CONTINUE.x, CONTINUE.y, CONTINUE.w, CONTINUE.h, label, onContinue, { hot: pulse, color: finished ? '#ff8a1e' : '#16b3a3' });
    },
    blur(){cur?.blur?.();held.clear();pressed.clear();m.down=m.released=m.clicked=false},
    exitBreak(){phase='off';cur?.leave?.();cur=null;},
    // dev hooks
    get scene() { return cur; },
    jump(id) { phase = 'game'; return Promise.all(loaded).then(() => show(list.findIndex(s => s[0] === id))); },
  };
}
