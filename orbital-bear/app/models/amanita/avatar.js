// Original vector puppet. The same renderer runs in the studio and OBS overlay.
const NEUTRAL = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, mouth: 0, pucker: 0, smile: 0, brow: 0, gaze: 0, blinkL: 0, blinkR: 0, live: 0 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export async function createAvatar(canvas) {
  canvas.width = 1280; canvas.height = 972;
  const c = canvas.getContext('2d');
  const target = { ...NEUTRAL }, cur = { ...NEUTRAL };
  let t = 0, last = performance.now(), nextBlink = 3, blinkStart = -10;
  const path = (d, fill, stroke, width = 7) => {
    const p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); }
  };
  const ellipse = (x, y, rx, ry, color, stroke, width = 5) => {
    c.beginPath(); c.ellipse(x, y, rx, Math.max(.1, ry), 0, 0, Math.PI * 2); c.fillStyle = color; c.fill();
    if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
  };
  function eye(x, y, blink, gaze) {
    const open = 1 - clamp(blink, 0, 1);
    // Separate lids preserve winks; pupils and highlights stay inside the eye.
    if (open < .12) { path(`M ${x-39} ${y} Q ${x} ${y+24} ${x+39} ${y}`, null, '#4a292b', 10); return; }
    ellipse(x, y, 47, 59 * open, '#693c36');
    c.save(); c.beginPath(); c.ellipse(x, y, 41, Math.max(2, 53 * open), 0, 0, Math.PI * 2); c.clip();
    ellipse(x, y, 42, 55, '#fff8df');
    const px = x + clamp(gaze, -1, 1) * 12;
    ellipse(px, y + 7, 22, 34, '#34262c');
    ellipse(px-7, y-7, 7, 10, '#fff'); ellipse(px+8, y+20, 3.5, 4.5, '#dfd4be');
    c.restore();
    if (open < .9) { path(`M ${x-40} ${y-53*open} Q ${x} ${y-53*open+12} ${x+40} ${y-53*open}`, null, '#8e5948', 6); }
  }
  function draw() {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    // Transform the whole silhouette as a soft, lightweight puppet.
    c.translate(640 + cur.x * 900, 542 - cur.y * 650);
    c.rotate(cur.roll * .55 + Math.sin(t * .75) * .012 * (1-cur.live));
    const scale = 1 + clamp(cur.z, -.03, .07); c.scale(scale, scale);
    c.translate(-640, -542);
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
    // Facial features follow turn and nod slightly within the stalk.
    c.save(); c.translate(yaw, pitch);
    ellipse(538, 624, 38, 17, 'rgba(218,111,103,.29)'); ellipse(742, 624, 38, 17, 'rgba(218,111,103,.29)');
    eye(575, 563, cur.blinkL, cur.gaze); eye(705, 563, cur.blinkR, cur.gaze);
    path(`M 540 ${502-cur.brow*12} Q 574 ${487-cur.brow*12} 605 ${502-cur.brow*12}`, null, '#8a5b49', 6);
    path(`M 675 ${502-cur.brow*12} Q 706 ${487-cur.brow*12} 740 ${502-cur.brow*12}`, null, '#8a5b49', 6);
    const mouth = clamp(cur.mouth, 0, 1);
    if (mouth < .08) path('M 603 665 Q 640 694 677 665', null, '#653c38', 8);
    else {
      const h = 10 + mouth * 56;
      path(`M 599 663 Q 640 ${674-5*cur.smile} 681 663 Q 677 ${663+h} 640 ${663+h} Q 603 ${663+h} 599 663 Z`, '#532e32', '#653c38', 6);
      if (mouth > .28) ellipse(640, 658+h*.78, 22, Math.max(3,h*.12), '#e88980');
    }
    c.restore(); c.restore();
  }
  function frame(now, forced) {
    const dt = forced ?? clamp((now-last)/1000, 0, .1); last=now; t+=dt;
    const want = { ...target };
    if (!want.live) {
      if (t > nextBlink) { blinkStart=t; nextBlink=t+2.5+Math.random()*3; }
      const b=Math.max(0,1-Math.abs((t-blinkStart)/.1-1));
      want.blinkL=Math.max(want.blinkL,b); want.blinkR=Math.max(want.blinkR,b);
      want.yaw += Math.sin(t*.43)*.08;
    }
    for (const k in cur) cur[k] += (want[k]-cur[k])*(1-Math.exp(-dt*(k.startsWith('blink')?40:k==='mouth'?30:12)));
    draw(); if (forced === undefined) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { set(state) { for (const k in NEUTRAL) if (typeof state[k] === 'number' && Number.isFinite(state[k])) target[k]=state[k]; }, get current() { return cur; }, step(seconds) { for(let i=0;i<seconds*60;i++) frame(performance.now(),1/60); } };
}
