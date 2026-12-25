import { realm, style, ashen, sugar } from './style3d.js';
// The four stamps on the cover land on the original musical cues.
// After the cover, alternate with the live attract fights and their raid chat.
import { W, H } from '/the-endgame-is-me/js/world.js';
import { hash } from '/the-endgame-is-me/js/art.js';
export { bakeLine } from '/the-endgame-is-me/js/title.js';

import { remastered } from '/the-endgame-is-me/js/edition.js';
function artwork(path) {
  const img = new Image();
  if (remastered) img.src = new URL(path, import.meta.url);
  return img;
}
const night = [artwork('../moonrise.webp'), artwork('../crest.svg')];
const candy = [artwork('../assets/sugar/cover.webp'), artwork('../assets/sugar/seal.svg')];
const crown = [artwork('../assets/ashen/cover.webp'), artwork('../assets/ashen/seal.svg')];
const covers = new Map();
function realmArt(){
  if (!covers.has(style)) {
    const path = '../assets/'+style+'/';
    covers.set(style, [artwork(path+'cover.webp'), artwork(path+'seal.svg')]);
  }
  return covers.get(style);
}
const ready = img => img.complete && img.naturalWidth > 0;
const clamp = n => Math.max(0, Math.min(1, n));

const LANDS = { THE: 0.62, IS: 1.14, ENDGAME: 1.66, ME: 2.42 };
const ORDER = ['THE', 'IS', 'ENDGAME', 'ME'];
const FALL = { THE: 0.22, IS: 0.22, ENDGAME: 0.22, ME: 0.26 };
const HIT = LANDS.ME, END = HIT + .55;
// Regions of crest.svg in its 600 x 270 design grid. ME is the 3D stamp.
const stamps = {
  THE: [0, 0, 600, 52], IS: [0, 180, 262, 90],
  ENDGAME: [0, 52, 600, 128], ME: [262, 180, 338, 90],
};

const CHANNELS = { L: ['LFG', '#8edecf'], R: ['RAID', '#ff9a4a'], T: ['TRADE', '#6fa6e0'], G: ['GUILD', '#9fd8ff'] };
// every line has to fit the panel beside its channel name: 18 characters at most
const CHAT = [
  ['L', 'NEED TANK + HEALER'], ['R', 'WAIT FOR THE TIMER'], ['R', 'HE IS JUST WALKING'], ['R', 'WHY IS HE WALKING'],
  ['G', 'GUIDE SAYS ROCK'], ['R', 'WHICH ROCK'], ['R', 'THE OTHER ROCK'], ['L', 'MUST HAVE CLEARED'],
  ['T', 'WTS BOSS FUR, USED'], ['R', 'HEALER IS AFK'], ['R', 'WHY YELL YOUR NAME'], ['R', 'WHO IS HORSE GUY'],
  ['G', 'WHO INVITED HORSE'], ['L', 'NEED 40 MORE. PLS'], ['T', 'WTB NEW RAID'], ['R', 'HE LOOKED AT ME'],
];
const CHAT_ROWS = 5;

export function createTitle({ instant = false, onThud = () => {} } = {}) {
  const [poster, crest] = realm ? realmArt() : sugar ? candy : ashen ? crown : night;
  const landed = { THE: instant, IS: instant, ENDGAME: instant, ME: instant };
  let order = shuffled(), next = 0, lines = [], chatT = 0;
  function shuffled() { return CHAT.map(l => [Math.random(), l]).sort((a, b) => a[0] - b[0]).map(p => p[1]); }

  const self = {
    t: instant ? END + 1 : 0,
    calm: false,
    get done() { return self.t >= END; },
    skip() {
      if (self.t >= END) return;
      const boom = !landed.ME;
      for (const w of ORDER) landed[w] = true;
      self.t = END;
      if (boom) onThud('titleBoom');
    },
    update(dt) {
      self.t += dt;
      for (const w of ORDER) {
        if (landed[w] || self.t < LANDS[w]) continue;
        landed[w] = true;
        onThud(w === 'ME' ? 'titleBoom' : 'titleThud');
      }
      if (self.t < END) return;
      chatT -= dt;
      if (chatT <= 0) {
        lines.push({ m: order[next % order.length], age: 0 });
        if (lines.length > CHAT_ROWS) lines.shift();
        next++;
        if (next >= order.length) { order = shuffled(); next = 0; }
        chatT = 1.6 + Math.random() * 1.6;
      }
      for (const l of lines) l.age += dt;
    },
    get cover() {
      if (!ready(poster)) return 0;
      const phase = Math.max(0, self.t - END) % 34;
      return clamp(Math.max(12 - phase, phase - 32));
    },
    draw(c) {
      const t = self.t, cover = self.cover, still = self.calm || instant;
      const since = t - HIT;
      const kick = !still && since > 0 && since < .45 ? 3 * Math.sin(since * 55) * (1 - since / .45) ** 2 : 0;
      c.save();
      c.imageSmoothingEnabled = true;
      // Keep the live game visible at the right of the menu between prints.
      if (cover < 1) {
        const shade = c.createLinearGradient(0, 0, W, 0);
        const ink = sugar ? '#b9eeff' : ashen ? '#110d0f' : '#060e1d';
        shade.addColorStop(0, ink+'fc'); shade.addColorStop(.33, ink+'db'); shade.addColorStop(.75, ink+'29');
        c.fillStyle = shade; c.fillRect(0, 0, W, H);
        drawChat(c, 1 - cover);
      }
      if (cover) {
        c.globalAlpha = cover;
        c.drawImage(poster, -1, -3 + kick, W + 2, H + 6);
        if (!still) {
          for (let i = 0; i < 42; i++) {
            const life = (hash(i, 53) + t * .075) % 1;
            const x = hash(i, 15) * W + life * 13 + Math.sin(3 * life + i) * 4;
            const y = hash(i, 75) * H + 40 - life * 83;
            c.globalAlpha = cover * Math.sin(life * Math.PI) * .9;
            c.fillStyle = realm ? (i % 3 ? realm.accent : realm.bright) : i % 3 ? '#ffd270' : '#ff772e';
            c.fillRect(x, y, .22 + hash(i, 57) * .5, .46);
          }
        }
      }
      c.globalAlpha = 1;
      if (ready(crest)) {
        c.translate(9, 15 + kick);
        if (realm || ashen) { c.shadowColor = "#060304"; c.shadowBlur = 8; }
        c.scale(.208, .208);
        for (const word of ORDER) {
          const [x, y, w, h] = stamps[word], elapsed = t - LANDS[word];
          const k = clamp(-elapsed / FALL[word]);
          if (k === 1) continue;
          const bounce = !still && elapsed > 0 && elapsed < .17 ? 9 * Math.sin(elapsed * 18.5) : 0;
          c.globalAlpha = 1 - k;
          c.drawImage(crest, x * 2, y * 2, w * 2, h * 2, x, y - 310 * k * k - bounce, w, h);
        }
      } else {
        c.font = 'bold 10px Georgia, serif'; c.fillStyle = '#ffe4a8';
        c.fillText('THE ENDGAME IS 3D', 12, 45, 118);
      }
      c.restore();
    },
  };

  function drawChat(c, a) {
    c.save();
    c.font = 'bold 4.6px "Segoe UI", sans-serif';
    lines.forEach(({ m, age }, i) => {
      const [ch, text] = m, [name, col] = CHANNELS[ch], y = 173 - (lines.length - i - 1) * 7.4;
      c.globalAlpha = a * .82; c.fillStyle = '#071024'; c.fillRect(229, y - 5, 86, 7);
      c.globalAlpha = a; c.fillStyle = col; c.fillText(name, 232, y, 17);
      c.fillStyle = '#ffeac4'; c.fillText(text.slice(0, Math.floor(age * 45)), 251, y, 62);
    });
    c.restore();
  }
  return self;
}
