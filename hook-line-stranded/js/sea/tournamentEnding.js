// The end of the story: dusk, every boat you ever raced around you, fireworks, and what you did to get here.
import * as THREE from 'three';
import { fmtKg, fmtMoney } from '../core/util.js';
import { FISH } from '../data/fish.js';

const CSS = `
#ui.tn-ending>*:not(.tn-end):not(.veil){opacity:0!important;visibility:hidden!important}
#ui .tn-end{position:absolute;inset:0;pointer-events:auto;cursor:pointer;z-index:30;color:var(--foam);text-align:center;text-shadow:0 2px 4px #021c,0 0 34px #021c}
#ui .tn-end{background:linear-gradient(transparent 52%,#04141fb0 82%)}#ui .tn-end::before,#ui .tn-end::after{content:"";position:absolute;left:0;right:0;height:9%;background:#03090c;animation:tnbar 1.4s both}#ui .tn-end::before{top:0}#ui .tn-end::after{bottom:0}@keyframes tnbar{from{height:0}}
#ui .tn-beat{position:absolute;left:8%;right:8%;bottom:17%;opacity:0;transition:opacity 1s}#ui .tn-beat.on{opacity:1}
#ui .tn-beat b{display:block;font:700 clamp(2.4rem,7.5vmin,5rem)/1.02 var(--head)}#ui .tn-beat p{font-size:1.4rem;font-weight:600;margin:.5rem auto 0;max-width:44rem}
#ui .tn-end dl{display:flex;flex-wrap:wrap;justify-content:center;gap:.6rem 2.6rem;margin:1.1rem 0 1.4rem}#ui .tn-end dt{font:700 2.3rem/1 var(--head)}#ui .tn-end dd{font-weight:600}
#ui .tn-skip{position:absolute;right:2rem;bottom:2.3%;z-index:1;opacity:.75;font-weight:600}`;
const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function playEnding(ctx, scene, onDone) {
  if (!document.getElementById('tn-end-css')) { const s = el('style'); s.id = 'tn-end-css'; s.textContent = CSS; document.head.append(s); }
  const d = ctx.state.data, root = ctx.ui.root, box = el('div', 'tn-end'), beat = el('div', 'tn-beat'), skip = el('div', 'tn-skip', 'Click to continue');
  const species = Object.keys(d.log).length, mins = Math.max(1, Math.round(d.stats.time / 60)), golds = d.trophies.filter(t => t.place === 1).length;
  const beats = [
    ['The Leviathan Cup', 'Eleven years it had one name on it. Now it has yours.'],
    ['Barnacle Bev', '"Washed up, did you? Ha! Look who owns the horizon."'],
    ['Old Thibodeaux and Sigrun', '"Told you, cher. Good tackle first." "Hm. Good boat."'],
    ['Mei and Captain Rua', '"They will tell this one at the night market." "They will get it wrong. Let them."'],
    ['The Commodore', '"Your sea now, Captain. Do look after it."'],
    ['You washed ashore with a stick and some bread.', 'You could go home now. It is just over there. Funny how the fish are over here.'],
  ];
  let i = -1, t = 0, fire = null, live = false, centre = null, a0 = 0, done = false;
  const next = () => {
    t = 0; i++; beat.classList.remove('on');
    setTimeout(() => {
      if (done) return; beat.innerHTML = '';
      if (i < beats.length) beat.append(el('b', '', beats[i][0]), el('p', '', beats[i][1]));
      else {
        const dl = el('dl'); for (const [v, l] of [[`${mins} min`, 'adrift'], [`${species} of ${FISH.length}`, 'species landed'], [fmtKg(d.stats.biggest), 'biggest fish'], [String(d.stats.junk), 'pieces of junk'], [fmtMoney(d.stats.earned), 'earned'], [String(golds), golds === 1 ? 'gold trophy' : 'gold trophies']]) { const g = el('div'); g.append(el('dt', '', v), el('dd', '', l)); dl.append(g); }
        const b = el('button', 'btn primary big', 'Keep fishing'); b.onclick = e => { e.stopPropagation(); finish(); }; beat.append(el('b', '', 'Hook, Line & Stranded'), el('p', '', 'The end. The ocean stays open.'), dl, b); skip.hidden = true; skip.style.display = 'none'; b.focus({ preventScroll: true });
      }
      beat.classList.add('on');
    }, i ? 700 : 0);
  };
  const finish = () => {
    if (done) return; done = true;
    ctx.ui.fade(async () => { live = false; ctx.camera.layers.enable(1); fire?.stop(); box.remove(); root.classList.remove('tn-ending'); ctx.sky?.setLocation?.(ctx.world.current?.id || 'open'); ctx.setMode('walk'); ctx.player.applyCamera(); ctx.events.emit('ending:done'); onDone(); });
  };
  ctx.setMode('menu'); root.classList.add('tn-ending');
  ctx.ui.fade(async () => {
    ctx.sky?.setLocation?.('lantern'); // blue hour
    centre = ctx.player.pos.clone(); a0 = ctx.player.yaw; for (const e of scene.fleet) { const v = e.home.clone().sub(centre).setY(0).setLength(50 + Math.random() * 10); e.home.copy(centre).add(v); }
    fire = scene.fireworks(centre); box.append(beat, skip); root.append(box); live = true; ctx.camera.layers.disable(1); ctx.events.emit('ending:start'); next();
  });
  box.onclick = () => { if (live && t > 0.9 && i < beats.length) next(); };
  const look = new THREE.Vector3(); let age = 0;
  return {
    skip: finish, next, get beat() { return i; }, get done() { return done; },
    update(dt) {
      if (!live) return; t += dt; age += dt; if (i < beats.length && t > 6.5) next();
      const k = 1 - Math.exp(-age * 0.05), r = 21 + k * 30, a = a0 + age * 0.075, y = 4.5 + k * 9;
      ctx.camera.position.set(centre.x + Math.sin(a) * r, Math.max(y, (ctx.water?.heightAt?.(centre.x + Math.sin(a) * r, centre.z + Math.cos(a) * r) || 0) + 2), centre.z + Math.cos(a) * r);
      ctx.camera.lookAt(look.set(centre.x, 12 + k * 6, centre.z)); ctx.camera.updateMatrixWorld();
    },
  };
}
