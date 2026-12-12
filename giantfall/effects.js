const rand = Math.random,
  tau = Math.PI * 2;
export function effects(surface, wood) {
  const ctx = surface.getContext('2d'),
    bark = wood.getContext('2d');
  let w, h, key;
  const sparks = [],
    numbers = [];
  const motes = Array.from({ length: 76 }, () => ({
    x: rand(),
    y: rand(),
    a: rand(),
    size: 0.4 + rand() * 1.5,
  }));
  function resize(width, height) {
    w = width;
    h = height;
    key = null;
    const scale = Math.min(1.7, devicePixelRatio);
    for (const c of [surface, wood]) {
      c.width = w * scale;
      c.height = h * scale;
      c.getContext('2d').setTransform(scale, 0, 0, scale, 0, 0);
    }
  }
  // The open wedge grows in width and depth. Jagged cut faces share a repeatable grain.
  function notch(depth) {
    const state = Math.ceil(depth * 190);
    if (key === state) return;
    key = state;
    const g = bark;
    g.clearRect(0, 0, w, h);
    if (!depth) return;
    let seed = 391;
    const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const span = Math.max(w, 1.5 * h),
      a = (0.018 + depth ** 0.8 * 0.197) * span,
      b = (0.009 + 0.065 * Math.sin(depth * 2)) * h;
    g.save();
    g.translate(w * 0.5, h * 0.49);
    g.rotate(-0.026);
    const n = 270,
      edges = [[], []];
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * 2 - 1,
        d = Math.sqrt(1 - x * x);
      for (const [side, line] of edges.entries()) {
        const f = side ? 1 : -1;
        line.push([
          a * x,
          f *
            d *
            b *
            (0.86 +
              0.17 * r() +
              0.12 * Math.sin(x * 15 + side) +
              0.07 * Math.cos(x * 7) +
              0.12 * Math.cos(46 * x) +
              0.09 * Math.sin(95 * x)),
          d,
        ]);
      }
    }
    g.shadowColor = '#140500';
    g.shadowBlur = b * 0.26;
    g.beginPath();
    for (const [x, y] of [...edges[0], ...[...edges[1]].reverse()]) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = '#210c03';
    g.fill();
    g.shadowBlur = 0;
    g.save();
    g.clip();
    const grad = g.createLinearGradient(0, -1.25 * b, 0, 1.18 * b);
    ['#592606', '#bb6422', '#89451c', '#4d1c08', '#120700', '#391606', '#d27e31', '#f1b461', '#b35a22'].forEach(
      (color, j) => grad.addColorStop(j / 8, color)
    );
    g.fillStyle = grad;
    g.fillRect(-a, -b * 1.8, 2 * a, b * 3.6);
    for (let j = 0; j < 460; j++) {
      const x = (r() * 2 - 1) * a,
        y = (r() * 2 - 1) * b;
      g.strokeStyle = r() < 0.54 ? '#fff6ae31' : '#1904024a';
      g.lineWidth = 0.45 + 1.9 * r();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + a * (0.5 - r()) * 0.09, y + 0.3 * b * r());
      g.stroke();
    }
    for (let i = 0; i < 65; i++) {
      g.strokeStyle = r() < 0.42 ? '#ffe1a128' : '#1e0b0445';
      g.lineWidth = 0.35 + r();
      g.beginPath();
      g.ellipse(0, 0, a * (0.5 + i * 0.01), b * (0.04 + i * 0.014), 0, 0, tau);
      g.stroke();
    }
    g.restore();
    for (const [j, edge] of edges.entries())
      for (const [x, y, d] of edge) {
        const scale = b * d * (j ? 1 : 0.65);
        const end = y + scale * (0.48 * r() - 0.085) * (j ? -1 : 1);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 0.032 * a * r(), end);
        g.lineTo(x + (2.4 * a) / n, y + (j ? 2 : -2));
        g.closePath();
        g.fillStyle = ['#ffe19d', '#ea9a4e', '#9e4818', '#e07a31', '#4e210b'][Math.floor(r() * 5)];
        g.fill();
      }
    g.restore();
  }
  function burst(x, y, n, dust = false) {
    const size = Math.min(w, h) / 640;
    for (let i = 0; i < n; i++) {
      const vel = (rand() * 350 + 60) * size,
        a = rand() * tau;
      sparks.push({
        x: w * x,
        y: y * h,
        vx: Math.cos(a) * vel,
        vy: (Math.sin(a) * 0.6 - 0.68) * vel * (dust ? 0.6 : 1),
        size: (1 + rand() ** 3 * 10) * size,
        life: dust ? 1.6 : 0.38 + rand() * 0.53,
        t: 0,
        a,
        spin: rand() * 30 - 15,
        color: ['#ae5c21', '#e6893b', '#f3b15e', '#ffe5a1', '#713009'][i % 5],
        dust,
      });
    }
    if (sparks.length > 460) sparks.splice(0, sparks.length - 460);
  }
  function draw(dt, t, wide, reduced) {
    ctx.clearRect(0, 0, w, h);
    if (!reduced && !wide) {
      for (const p of motes) {
        const x = ((p.x + t * 0.012 * p.size) % 1) * w + Math.sin(t + p.y * 13) * 7,
          y = ((p.y + 1000 - t * 0.014 * p.a) % 1) * h;
        ctx.globalAlpha = (0.31 + 0.22 * Math.sin(t * 2 + p.a * 97)) * (1 - (0.35 * x) / w);
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, tau);
        ctx.fillStyle = '#ffefad';
        ctx.fill();
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t += dt;
      s.vy += (s.dust ? -4 : h * 1.54) * dt;
      s.a += dt * s.spin;
      if (s.t >= s.life || reduced) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.a);
      ctx.globalAlpha = Math.min(1, 3 * (1 - s.t / s.life));
      if (s.dust) {
        ctx.globalAlpha *= 0.12;
        ctx.fillStyle = '#f5e5be';
        ctx.beginPath();
        ctx.arc(0, 0, 9 + s.t * 18, 0, tau);
        ctx.fill();
      } else {
        const len = s.size,
          thick = (0.22 + Math.abs(Math.sin(s.a)) * 0.34) * len;
        ctx.fillStyle = s.color;
        ctx.fillRect(-len / 2, 0, len, thick);
        ctx.fillStyle = '#ffe3a2';
        ctx.fillRect(-len / 2, -0.8, len, 0.9);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (let i = numbers.length - 1; i >= 0; i--) {
      const p = numbers[i];
      p.t += dt;
      if (p.t > 0.83 || wide) {
        numbers.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x * w + p.t * p.d, p.y * h - 30 - Math.sqrt(p.t) * h * 0.18);
      ctx.globalAlpha = Math.min(1, (0.83 - p.t) * 3);
      ctx.textAlign = 'center';
      ctx.font = '800 ' + Math.round(Math.min(37, w * 0.064) * (p.crit ? 1.28 : 1)) + 'px Cond';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#381e0c96';
      ctx.strokeText(p.str, 0, 0);
      ctx.fillStyle = p.crit ? '#ffd366' : '#fff9e5';
      ctx.fillText(p.str, 0, 0);
      ctx.restore();
    }
  }
  return {
    resize,
    draw,
    burst,
    notch,
    point: (x, y, str, crit) => numbers.push({ x, y, str, crit, d: (rand() - 0.5) * 125, t: 0 }),
  };
}
