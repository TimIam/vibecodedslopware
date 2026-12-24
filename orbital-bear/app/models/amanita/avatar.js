// Amanita, a vector mushroom. Everything is drawn here, so she stays crisp at any size.
// Two avatars share this drawing: the original wears her face on the stalk, and with `capFace`
// (models/amanita2) big eyes sit on the cap and the cap itself lifts off the gills as her mouth.
import { clamp } from '../../core/state.js';
import { through } from '../../core/santa.js';
// the figure is drawn in a 1280 x 972 space, standing at y 840
function view(frame, w, h, capFace, hats) {
  const fill = hats ? Math.min : Math.max; // Close may crop her sides, but not her Santa hat
  if (frame === 2 && capFace) { const k = fill(w / 800, h / 800) * 0.98; return { k, x: w / 2 - 640 * k, y: h / 2 - 320 * k }; }
  if (frame === 2 && hats) { const k = Math.min(w / 720, h / 780); return { k, x: w / 2 - 640 * k, y: h - 858 * k }; } // her cap has to be in it to wear one
  if (frame === 2) { const k = Math.max(w / 640, h / 640) * 0.98; return { k, x: w / 2 - 640 * k, y: h / 2 - 520 * k }; }
  const k = Math.min(w / (frame === 0 ? 980 : 860), h / (frame === 0 ? 940 : 840)); return { k, x: w / 2 - 640 * k, y: h - 858 * k };
}
export async function create(canvas, { capFace = false } = {}) {
  const c = canvas.getContext('2d'); let cur, capAt = null;
  const path = (d, fill, stroke, width = 7) => {
    const p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); }
  };
  const ellipse = (x, y, rx, ry, color, stroke, width = 5) => {
    c.beginPath(); c.ellipse(x, y, rx, Math.max(.1, ry), 0, 0, Math.PI * 2); c.fillStyle = color; c.fill();
    if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
  };
  function eye(x, y, blink, gaze, down) {
    const open = 1 - clamp(blink, 0, 1);
    // Separate lids preserve winks; pupils and highlights stay inside the eye.
    if (open < .12) { const b = cur.smile - cur.frown > .45 ? -30 : 24; path(`M ${x-39} ${y} Q ${x} ${y+b} ${x+39} ${y}`, null, '#4a292b', 10); return; }
    ellipse(x, y, 47, 59 * open, '#693c36');
    c.save(); c.beginPath(); c.ellipse(x, y, 41, Math.max(2, 53 * open), 0, 0, Math.PI * 2); c.clip();
    ellipse(x, y, 42, 55, '#fff8df');
    const px = x + clamp(gaze, -1, 1) * 14; y += clamp(down, -1, 1) * 9;
    ellipse(px, y + 7, 22, 34, '#34262c');
    ellipse(px-7, y-7, 7, 10, '#fff'); ellipse(px+8, y+20, 3.5, 4.5, '#dfd4be');
    c.restore();
    if (open < .9 && !capFace) { path(`M ${x-40} ${y-53*open} Q ${x} ${y-53*open+12} ${x+40} ${y-53*open}`, null, '#8e5948', 6); }
  }
  // The cap as a head. The rim is her upper lip and the gills are her lower jaw; both are plotted
  // point by point across the cap, u = -1 at the left end to 1 at the right.
  function bigCap() {
    const mood = clamp(cur.smile - cur.frown * 1.2, -1, 1), m = clamp((cur.mouth - .03) / .9, 0, 1), up = m * 24;
    const wide = .86 + .06 * Math.max(0, mood) - .42 * cur.pucker;
    const gap = (u) => Math.max(0, 1 - (u / wide) ** 2) ** .8 * m;
    const line = (u) => 402 + 4 * Math.cos(u * Math.PI * 4) + mood * (20 - 48 * u * u);
    const lip = (u) => line(u) - 50 * gap(u), jaw = (u) => line(u) + 62 * gap(u);
    const under = (u) => line(u) + 56 * Math.sqrt(Math.max(0, 1 - u ** 4)) + 60 * m * (1 - u * u);
    const X = (u) => 640 + 318 * u, N = 48, at = (i) => i / N * 2 - 1;
    const run = (fn, back) => Array.from({ length: N + 1 }, (_, i) => { const u = at(back ? N - i : i); return `${X(u).toFixed(1)} ${fn(u).toFixed(1)}`; }).join(' L ');
    if (m > 0) {
      const inside = new Path2D(`M ${run(lip)} L ${run(jaw, true)} Z`);
      c.fillStyle = '#43202a'; c.fill(inside); c.save(); c.clip(inside);
      ellipse(640, jaw(0) + 16, 175 * wide, 20 + 44 * m, '#e07f7b', '#b95a60', 5); path(`M 640 ${jaw(0) - 20 * m} L 640 ${jaw(0) + 20}`, null, '#b95a60', 5);
      c.restore();
    }
    path(`M ${run(jaw)} L ${run(under, true)} Z`, '#e6c799', '#694539', 9);
    for (let i = -8; i <= 8; i++) { const u = i / 9.4, a = jaw(u), b = under(u); path(`M ${X(u)} ${a + 9} Q ${X(u) + i * .8} ${(a + b) / 2} ${X(u * 1.012)} ${b - 11}`, null, '#c69c72', 4); }
    // The dome. Its ends stay hinged to the jaw while the crown lifts.
    const e = line(1), top = (y) => y - up;
    const red = c.createLinearGradient(0, 118 - up, 0, 395); red.addColorStop(0, '#ef6754'); red.addColorStop(.55, '#ce3d34'); red.addColorStop(1, '#922c2b');
    const dome = `M ${X(-1)} ${e} C 286 ${e + 3} 284 ${e - 22} 292 ${e - 38} C 311 ${top(272)} 390 ${top(151)} 515 ${top(114)} C 594 ${top(88)} 681 ${top(88)} 765 ${top(114)} C 890 ${top(151)} 969 ${top(272)} 988 ${e - 38} C 996 ${e - 22} 994 ${e + 3} ${X(1)} ${e} L ${run(lip, true)} Z`;
    path(dome, red); c.save(); c.clip(new Path2D(dome));
    path(`M ${run((u) => lip(u) - 30)}`, null, '#f18063', 5);
    const dx = cur.yaw * 46, dy = cur.pitch * 26 - up;
    c.translate(dx, dy); // spots, eyes and cheeks turn together, so an eye never slides over a spot
    for (const d of [
      'M 613 124 Q 627 113 645 120 L 663 129 Q 659 145 641 148 L 618 144 Q 605 137 613 124 Z',
      'M 855 206 Q 871 195 886 210 L 893 222 Q 883 233 864 228 Q 848 223 855 206 Z',
      'M 361 304 Q 372 289 387 294 L 401 305 Q 394 321 375 322 Q 360 320 361 304 Z',
      'M 391 221 Q 403 209 416 215 L 426 227 Q 416 239 399 237 Q 386 233 391 221 Z',
      'M 885 300 Q 898 285 915 291 L 928 303 Q 920 319 902 318 Q 887 316 885 300 Z',
    ]) path(d, '#fff1cf', '#e1c39f', 3);
    path('M 404 191 Q 432 160 472 142', null, 'rgba(255,204,169,.45)', 10);
    ellipse(408, 350, 36, 16, 'rgba(255,150,130,.38)'); ellipse(872, 350, 36, 16, 'rgba(255,150,130,.38)');
    const big = 1.85, shut = cur.afk;
    for (const [x, lid] of [[526, cur.blinkL], [754, cur.blinkR]]) { c.save(); c.translate(x, 268); c.scale(big, big); eye(0, 0, Math.max(lid, shut), cur.gazeX, cur.gazeY); c.restore(); }
    const lift = Math.max(0, cur.brow) * 14, sc = Math.max(0, -cur.brow), sad = cur.frown * (1 - sc) * 14;
    for (const side of [-1, 1]) path(`M ${640 + side * 172} ${152 - lift - sc * 4 + sad} Q ${640 + side * 114} ${122 - lift + sc * 16} ${640 + side * 58} ${152 - lift + sc * 40 - sad}`, null, '#5b2026', 11 + sc * 5);
    c.restore();
    path(dome, null, '#632b2e', 10);
  }
  function draw() {
    c.save();
    // Transform the whole silhouette as a soft, lightweight puppet.
    // She stands on the ground: lean, breath and bounce all pivot at her foot.
    c.translate(640 + (cur.body.x + cur.shake) * 700, 835);
    c.rotate(cur.roll * .42 + cur.body.roll * .5);
    c.scale(cur.body.zoom * (1 - .45 * cur.squash), cur.body.zoom * (1 + .008 * cur.breath + cur.body.bob + cur.squash));
    c.translate(-640, -835);
    const yaw = cur.yaw * 38, pitch = cur.pitch * 24;
    // A small base and shadow ground the silhouette without an opaque backdrop.
    path('M 450 794 Q 465 759 529 752 L 752 752 Q 817 759 830 794 Q 825 829 760 839 L 517 839 Q 454 829 450 794 Z', '#c9a977', '#694539', 8);
    path('M 494 794 Q 640 824 786 794', null, '#a77e5d', 5);
    // Warm ivory stalk, with asymmetric edge shading and a ruffled collar.
    const stalk = c.createLinearGradient(466, 0, 807, 0); stalk.addColorStop(0, '#d4b88d'); stalk.addColorStop(.25, '#fff0cf'); stalk.addColorStop(.68, '#f8e7c4'); stalk.addColorStop(1, '#c6a17a');
    path('M 492 409 Q 515 469 503 568 Q 493 673 468 758 Q 454 812 526 827 Q 642 852 759 827 Q 829 813 812 758 Q 787 676 778 568 Q 766 469 788 409 Z', stalk, '#694539', 9);
    path('M 520 704 Q 528 650 531 605 M 755 701 Q 745 652 746 615', null, '#d2b594', 5);
    path('M 493 458 Q 530 443 558 452 Q 598 463 640 452 Q 683 463 723 452 Q 755 443 787 458 L 800 489 Q 774 502 746 489 Q 715 507 682 491 Q 642 510 602 491 Q 568 507 536 490 Q 510 502 481 489 Z', '#f6dfb7', '#8c634b', 6);
    path('M 507 475 Q 529 484 548 473 M 581 480 Q 601 486 621 477 M 658 478 Q 680 487 700 479 M 733 473 Q 753 484 773 474', null, '#d0aa82', 4);
    // The cap tips a little further than the stalk and bobs on it.
    c.save(); c.translate(640 + cur.yaw * 22, 400 + cur.pitch * 16); c.rotate(cur.roll * .16 - cur.ears[0].x * 1.6); c.scale(1 + cur.pop * .6, 1 + cur.pop); c.translate(-640, -400); capAt = c.getTransform();
    if (capFace) { bigCap(); c.restore(); } else {
    // Cap underside and gills, behind the red dome.
    path('M 299 370 Q 347 300 640 298 Q 933 300 981 370 Q 961 446 640 456 Q 319 446 299 370 Z', '#e6c799', '#694539', 9);
    for (let i=-5;i<=5;i++) {
      const x=640+i*49; path(`M ${640+i*20} 342 Q ${x} 385 ${640+i*58} ${432-Math.abs(i)*5}`, null, '#c69c72', 4);
    }
    // The domed cap and its hand-drawn ivory flecks.
    const cap = c.createLinearGradient(0, 118, 0, 395); cap.addColorStop(0, '#ef6754'); cap.addColorStop(.55, '#ce3d34'); cap.addColorStop(1, '#922c2b');
    path('M 292 374 C 311 272 390 151 515 114 C 594 88 681 88 765 114 C 890 151 969 272 988 374 Q 988 403 949 407 Q 872 390 805 403 Q 721 416 640 401 Q 558 416 475 403 Q 405 390 331 407 Q 291 403 292 374 Z', cap, '#632b2e', 10);
    path('M 333 370 Q 423 350 502 366 Q 575 378 640 368 Q 711 378 777 366 Q 859 350 946 370', null, '#f18063', 5);
    const flecks = [
      'M 461 219 Q 477 199 494 209 L 508 225 Q 493 239 469 236 Q 451 233 461 219 Z',
      'M 608 150 Q 624 138 644 145 L 665 155 Q 661 173 640 177 L 613 172 Q 599 164 608 150 Z',
      'M 767 206 Q 787 192 805 211 L 814 226 Q 801 239 778 233 Q 758 227 767 206 Z',
      'M 365 304 Q 376 289 391 294 L 405 305 Q 398 321 379 322 Q 364 320 365 304 Z',
      'M 551 286 Q 571 272 588 282 L 597 297 Q 582 313 560 308 Q 545 302 551 286 Z',
      'M 700 269 Q 717 257 736 268 L 747 281 Q 738 296 717 296 Q 701 291 700 269 Z',
      'M 856 310 Q 869 295 886 301 L 899 313 Q 891 329 873 328 Q 858 326 856 310 Z'
    ];
    for (const d of flecks) path(d, '#fff1cf', '#e1c39f', 3);
    path('M 412 253 Q 455 173 532 149', null, 'rgba(255,204,169,.45)', 10);
    c.restore();
    // Facial features follow turn and nod slightly within the stalk.
    c.save(); c.translate(yaw, pitch);
    ellipse(538, 624, 38, 17, 'rgba(218,111,103,.29)'); ellipse(742, 624, 38, 17, 'rgba(218,111,103,.29)');
    const shut = cur.afk; // away: she dozes off
    eye(575, 563, Math.max(cur.blinkL, shut), cur.gazeX, cur.gazeY); eye(705, 563, Math.max(cur.blinkR, shut), cur.gazeX, cur.gazeY);
    const up = Math.max(0, cur.brow) * 16, sc = Math.max(0, -cur.brow), sad = cur.frown * (1 - sc) * 9; // a scowl drops the inner ends, a frown lifts them
    path(`M 538 ${500-up-sc*4+sad} Q 574 ${485-up+sc*8} 607 ${500-up+sc*22-sad}`, null, '#8a5b49', 7+sc*3);
    path(`M 742 ${500-up-sc*4+sad} Q 706 ${485-up+sc*8} 673 ${500-up+sc*22-sad}`, null, '#8a5b49', 7+sc*3);
    const mouth = clamp(cur.mouth, 0, 1), mood = cur.smile - cur.frown * 1.3, half = 37 * (1 + .25 * cur.smile - .5 * cur.pucker);
    if (mouth < .08) path(`M ${640-half} ${667-mood*7} Q 640 ${667+22+mood*20} ${640+half} ${667-mood*7}`, null, '#653c38', 8);
    else {
      const h = 10 + mouth * 56;
      const W = half * 1.12, cy = 663 - mood * 6, m = new Path2D(`M ${640-W} ${cy} Q 640 ${672+mood*4} ${640+W} ${cy} C ${640+W*.95} ${663+h*1.25} ${640-W*.95} ${663+h*1.25} ${640-W} ${cy} Z`);
      c.fillStyle = '#532e32'; c.fill(m); c.save(); c.clip(m); ellipse(640, 668+h, W*.62, h*.42, '#e88980'); c.restore(); c.strokeStyle = '#653c38'; c.lineWidth = 6; c.stroke(m);
    }
    c.restore(); }
    c.restore();
    if (cur.afk > .02) { // z z z
      c.save(); if (capFace) c.translate(70, -40); c.globalAlpha = cur.afk; c.fillStyle = '#fff'; c.strokeStyle = '#4a292b'; c.lineWidth = 9; c.lineJoin = 'round';
      for (let i = 0; i < 3; i++) { const q = (cur.t * .28 + i / 3) % 1; c.save(); c.globalAlpha = cur.afk * Math.sin(q * Math.PI); c.translate(850 + q * 70 + Math.sin(q * 7) * 14, 250 - q * 170); c.font = `900 ${50 + q * 50}px system-ui, sans-serif`; c.strokeText('z', 0, 0); c.fillText('z', 0, 0); c.restore(); }
      c.restore();
    }
  }
  function render(p, w, h) {
    cur = p; const v = view(p.frame, w, h, capFace, p.santa);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.setTransform(v.k, 0, 0, v.k, v.x, v.y); draw();
  }
  const mid = capFace ? 330 : 430, reach = capFace ? 290 : 262; // where reactions pop up
  return { render, anchor(p, w, h) { const v = view(p.frame, w, h, capFace, p.santa); return { x: (v.x + (640 + p.body.x * 500) * v.k) / w, y: (v.y + mid * v.k) / h, r: reach * v.k / h }; },
    crown(p) { const up = capFace ? clamp((p.mouth - .03) / .9, 0, 1) * 24 : 0; return capAt && through(capAt, 640 + (capFace ? p.yaw * 30 : 0), (capFace ? 112 : 130) - up, capFace ? 118 : 150, { yaw: p.yaw, pitch: p.pitch * .5, ink: '#5b2529' }); } };
}
