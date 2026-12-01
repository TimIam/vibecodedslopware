// Set pieces for Track 02 (the street run): the Automator's lab and the hover cars. Baked once.
import { P, RAMP, rect, px, line, poly, ellipse, ring, outline, bake } from './gfx.js';
import { text } from './font.js';
import { blob } from './art.js';

const TEAL = [P.ink, P.forest, P.teal, P.cyan, P.ice];
const VINYL = [P.ink, '#15121f', '#231e35', '#3a3352', '#6a6390'];
const DARK = [P.ink, P.s0, P.s1, P.s2, P.s3];

// A thick line: a run of 1px lines across the normal.
export function thick(g, x0, y0, x1, y1, w, cols) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  for (let i = 0; i < w; i++) { const o = i - (w - 1) / 2; line(g, x0 + nx * o, y0 + ny * o, x1 + nx * o, y1 + ny * o, cols[Math.min(cols.length - 1, i)]); }
}

// ----------------------------------------------------------------- the lab
// A deco block with porthole wings and a mech bay door, under a dome shaped like a record on a
// platter, with a tonearm crane reaching over it. 156x116, base on the bottom row.
export const LAB_W = 156, LAB_H = 116;
export function labArt() {
  return bake('lab:v2', LAB_W, LAB_H, (g, c) => {
    const cx = 78;
    // Antenna mast behind the right wing: lattice, cross arms, a dish.
    for (let y = 10; y < 62; y++) { px(g, 136, y, P.s1); px(g, 141, y, P.s2); }
    for (let y = 10; y < 60; y += 5) { line(g, 136, y, 141, y + 5, P.s1); line(g, 141, y, 136, y + 5, P.s0); }
    rect(g, 132, 9, 14, 2, P.s2); rect(g, 134, 22, 10, 1, P.s2); line(g, 138, 1, 138, 9, P.s3);
    blob(g, [{ x: 148, y: 20, rx: 5, ry: 8, h: 4 }], DARK, { rim: P.cyan, clip: x => x > 145 });
    // Wings: rounded deco blocks with flat roofs.
    for (const wx of [27, 129]) {
      blob(g, [{ x: wx, y: 90, rx: 25, ry: 30, h: 14, ey: 6 }], TEAL, { rim: P.magenta, clip: (x, y) => y > 64 && y < 110 });
      rect(g, wx - 24, 64, 48, 2, P.ice); rect(g, wx - 24, 66, 48, 1, P.gold2); rect(g, wx - 24, 67, 48, 1, P.forest);
      // Portholes.
      for (const s of [-1, 1]) {
        const px0 = wx + s * 11, py0 = 79;
        ellipse(g, px0, py0, 6, 6, P.gold1); ring(g, px0, py0, 6, P.gold2); ellipse(g, px0, py0, 4, 4, '#0c2b3a');
        ellipse(g, px0 + 0.5, py0 + 0.5, 2.5, 2.5, s < 0 ? P.cyan : P.amber); px(g, px0 - 2, py0 - 2, P.white);
      }
      // A scope screen on each wing.
      rect(g, wx - 13, 92, 26, 11, P.s1); rect(g, wx - 12, 93, 24, 9, '#031006');
      for (let k = 0; k < 24; k++) px(g, wx - 12 + k, 97 + Math.round(Math.sin(k * 0.7 + wx) * 3 * Math.sin(k * 0.21)), wx < cx ? P.lime : P.magenta);
      // Fluted base.
      for (let x = wx - 22; x < wx + 22; x += 4) rect(g, x, 104, 1, 6, P.forest);
    }
    // Satellite dish on the left wing, vents on the right.
    line(g, 16, 64, 20, 56, P.s2); blob(g, [{ x: 14, y: 54, rx: 7, ry: 4, h: 3 }], DARK, { rim: P.cyan });
    for (let i = 0; i < 3; i++) { rect(g, 118 + i * 9, 58, 6, 6, P.s1); rect(g, 118 + i * 9, 58, 6, 1, P.s3); rect(g, 119 + i * 9, 60, 4, 1, P.ink); }
    // Pipes between wings and block.
    for (const x of [cx - 38, cx + 37]) { rect(g, x, 60, 2, 50, P.s2); rect(g, x, 60, 1, 50, P.s3); for (let y = 66; y < 108; y += 10) rect(g, x - 1, y, 4, 2, P.s1); }
    // Central block.
    blob(g, [{ x: cx, y: 86, rx: 35, ry: 36, h: 20, ey: 8 }], TEAL, { rim: P.magenta, clip: (x, y) => y > 55 && y < 110 });
    for (let x = cx - 30; x <= cx + 30; x += 6) { rect(g, x, 57, 1, 12, P.ice); rect(g, x + 1, 57, 1, 12, P.forest); }
    rect(g, cx - 34, 55, 68, 2, P.gold2); rect(g, cx - 34, 55, 68, 1, P.gold3);
    // The dome: a black record pressed onto a hemisphere, grooves running round it.
    const dy0 = 56;
    blob(g, [{ x: cx, y: dy0, rx: 32, ry: 28, h: 30 }], VINYL, { rim: P.cyan, clip: (x, y) => y < dy0 });
    for (let lat = 0.12; lat < 1.25; lat += 0.11) {
      const yr = dy0 - 28 * Math.sin(lat), hw = 32 * Math.cos(lat);
      for (let a = 0.05; a < Math.PI - 0.05; a += 0.9 / Math.max(6, hw)) {
        const x = cx + Math.cos(a) * hw, y = yr + Math.sin(a) * hw * 0.22;
        if (y < dy0) px(g, x, y, Math.cos(a) > 0.35 ? '#4a4366' : '#2c2642');
      }
    }
    ellipse(g, cx, dy0 - 26, 10, 3, P.red); ellipse(g, cx, dy0 - 27, 8, 2, '#ff6a5e'); rect(g, cx - 3, dy0 - 27, 6, 1, P.cream);
    rect(g, cx, dy0 - 32, 1, 5, P.s4); px(g, cx, dy0 - 33, P.white);
    // Tonearm crane: a post on the block's right shoulder, pivot, counterweight, arm, headshell.
    thick(g, cx + 31, 55, cx + 33, 18, 3, [P.s3, P.s2, P.s1]);
    ellipse(g, cx + 33, 17, 4, 3, P.s2); px(g, cx + 32, 16, P.s4);
    rect(g, cx + 36, 13, 9, 7, P.s1); rect(g, cx + 36, 13, 9, 1, P.s3); rect(g, cx + 44, 13, 1, 7, P.ink);
    thick(g, cx + 32, 18, cx + 9, 25, 2, [P.s3, P.s1]);
    rect(g, cx + 4, 24, 7, 4, P.s2); rect(g, cx + 4, 24, 7, 1, P.s4); rect(g, cx + 7, 28, 1, 3, P.s3);
    // Mech bay door with a hazard frame and a lit seam at the bottom.
    for (let y = 76; y < 110; y++) {
      const t = (y - 76) / 34, hw = 19 * Math.min(1, Math.sqrt(Math.max(0, t * 3)));
      for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
        const edge = x - (cx - hw) < 3 || (cx + hw) - x <= 3 || y < 79;
        px(g, x, y, edge ? (((x + y) >> 1) % 2 ? P.amber : P.ink) : ((y >> 1) % 2 ? P.s1 : P.s2));
      }
    }
    rect(g, cx - 15, 107, 30, 1, P.amber); rect(g, cx - 13, 108, 26, 1, P.cream);
    for (const s of [-1, 1]) { ellipse(g, cx + s * 24, 81, 2.5, 2.5, P.amber); px(g, cx + s * 24 - 1, 80, P.white); }
    // Neon sign over the door.
    rect(g, cx - 31, 62, 62, 12, P.ink); rect(g, cx - 31, 62, 62, 1, P.s2);
    text(g, 'AUTOMATOR', cx + 1, 66, P.forest, { align: 'center' });
    text(g, 'AUTOMATOR', cx, 65, P.lime, { align: 'center' });
    // Little windows either side of the door.
    for (const x of [cx - 30, cx - 23, cx + 19, cx + 26]) { rect(g, x, 84, 4, 6, P.ink); rect(g, x + 1, 85, 2, 4, x < cx ? P.cyan : P.amber); }
    // Steps.
    rect(g, 2, 110, 152, 3, P.s2); rect(g, 2, 110, 152, 1, P.s3); rect(g, 0, 113, 156, 3, P.s1);
    outline(c);
  });
}
// The antenna light, drawn live on top: x, y in lab pixels.
export const LAB_BEACON = [138, 1];

// ----------------------------------------------------------------- hover cars
// A streamlined 1939-fair-of-the-future car on a cushion of light, facing right. 48x20.
const CAR_RAMPS = [RAMP.red, TEAL, RAMP.violet, RAMP.gold, [P.ink, P.s1, P.s3, P.s4, P.white]];
export function hoverCar(k = 0) {
  return bake('car:' + k, 48, 20, (g, c) => {
    const rp = CAR_RAMPS[k % CAR_RAMPS.length];
    poly(g, [[5, 11], [8, 2], [13, 2], [14, 11]], rp[1]); poly(g, [[8, 3], [12, 3], [13, 10], [9, 10]], rp[2]);
    blob(g, [{ x: 25, y: 11, rx: 22, ry: 5, h: 5, ey: 3 }, { x: 31, y: 9, rx: 11, ry: 4, h: 4, z: 3 }], rp, { rim: P.white });
    blob(g, [{ x: 29, y: 7, rx: 8, ry: 4, h: 4, z: 6 }], RAMP.sea, { clip: (x, y) => y < 9 });
    px(g, 26, 5, P.white); px(g, 27, 5, P.white);
    rect(g, 5, 12, 41, 1, P.s4);
    rect(g, 44, 10, 2, 2, P.cream); rect(g, 3, 10, 2, 2, P.red);
    outline(c);
    rect(g, 9, 17, 30, 1, P.cyan); rect(g, 13, 18, 22, 1, P.teal);
  });
}
