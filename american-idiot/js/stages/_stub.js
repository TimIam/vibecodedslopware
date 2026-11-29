// Placeholder stage while the real one is being built: press A to clear it.
import { W, H, P, rect } from '../gfx.js';
import { text } from '../font.js';
import { topBar } from '../hud.js';
export function stub(meta) {
  return {
    ...meta, par: [1, 2, 3, 4],
    blurb: meta.blurb || 'Under construction.', how: meta.how || ['Ⓐ CLEAR'],
    make(ctx) {
      let t = 0;
      const inst = {
        result: null,
        update(dt) { t += dt; if (ctx.I.hit('a') || t > 3) inst.result = { win: true, score: 4, lines: ['PLACEHOLDER'] }; },
        draw(g) { rect(g, 0, 0, W, H, P.deep); topBar(g, 'TRACK ' + String(meta.track).padStart(2, '0'), 0); text(g, meta.name.toUpperCase(), W / 2, 100, P.cream, { align: 'center' }); },
        auto: () => ['a'],
      };
      return inst;
    },
  };
}
