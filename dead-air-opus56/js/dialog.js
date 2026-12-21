// The text box: a blue window across the bottom, a name tab, typewriter text with a blip per
// couple of letters, and a bouncing ▼ when the page is done. Long text splits into pages of
// four lines by itself. A finishes the page, then turns it.
import { W, H, P, rect, win } from './gfx.js';
import { text, wrap, measure } from './font.js';
import * as A from './audio.js';

const LINES = 4, WIDTH = 224, CPS = 48;

export function Dialog() {
  let pages = [], cur = null, shown = 0, t = 0, onDone = null, blip = 0;
  const d = {
    get active() { return !!cur; },
    // items: [{ who, text, col }] (who '' is narration)
    open(items, done) {
      pages = [];
      for (const it of items) {
        const lines = wrap(it.text, WIDTH);
        for (let i = 0; i < lines.length; i += LINES) pages.push({ who: it.who || '', col: it.col, lines: lines.slice(i, i + LINES) });
      }
      onDone = done || null; next();
    },
    update(dt, I) {
      if (!cur) return;
      t += dt;
      const total = cur.lines.join('').length;
      if (shown < total) {
        const before = Math.floor(shown);
        shown = Math.min(total, shown + dt * CPS);
        if (Math.floor(shown) !== before && (blip++ % 2 === 0) && cur.who) A.sfx('talk');
        if (I.hit('a') && t > 0.08) shown = total;
      } else if (I.hit('a') || (I.hit('b') && t > 0.2)) { A.sfx('cursor'); next(); }
    },
    draw(g) {
      if (!cur) return;
      const y = 152;
      win(g, 6, y, 244, 66);
      if (cur.who) {
        const w = measure(cur.who) + 16;
        win(g, 10, y - 13, w, 17);
        text(g, cur.who, 18, y - 8, cur.col || P.amber);
      }
      let left = Math.floor(shown);
      cur.lines.forEach((l, i) => {
        if (left <= 0) return;
        const s = l.slice(0, left); left -= l.length;
        text(g, s, 18, y + 10 + i * 12, cur.who ? P.white : P.cream, { shadow: P.win0 });
      });
      if (shown >= cur.lines.join('').length && (t * 3 | 0) % 2) text(g, '▼', 238, y + 54 + ((t * 6 | 0) % 2), P.white);
    },
  };
  function next() {
    cur = pages.shift() || null; shown = 0; t = 0;
    if (!cur && onDone) { const f = onDone; onDone = null; f(); }
  }
  return d;
}
