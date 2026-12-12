// Canvas renderer for browsers without WebGL2. The same session and rules continue.
export function simpleRig(canvas) {
  const ctx = canvas.getContext('2d');
  const image = (name) => {
    const img = new Image();
    img.src = 'assets/' + name + '.webp';
    return img;
  };
  const items = Array.from({ length: 9 }, (_, i) => image('item' + i));
  const arms = image('arms'),
    bough = image('bough');
  let w, h, tree;
  function crown() {
    tree = document.createElement('canvas');
    tree.width = 520;
    tree.height = 1150;
    const g = tree.getContext('2d');
    g.translate(260, 1150);
    const trunk = g.createLinearGradient(-39, 0, 37, 0);
    ['#6d3119', '#a9612f', '#542c17', '#2c190f'].forEach((c, i) => trunk.addColorStop(i / 3, c));
    g.fillStyle = trunk;
    g.beginPath();
    g.moveTo(-43, 0);
    g.lineTo(-14, -900);
    g.lineTo(0, -1100);
    g.lineTo(15, -900);
    g.lineTo(42, 0);
    g.fill();
    for (let i = 0; i < 210; i++) {
      const t = i / 210,
        f = Math.sin(i * 128.7);
      const d = (120 + 64 * Math.cos(i * 31.92) + 16 * f) * Math.min(1, (1 - t) * 3.1);
      g.save();
      g.translate(-12 * Math.sin(i * 1.4), -(198 + t * 905));
      g.scale(i % 2 ? -1 : 1, 1);
      g.rotate(f * 0.52 - t * t * 0.6);
      g.drawImage(bough, -0.26 * d, -0.32 * d, d * 1.26, 0.66 * d);
      g.restore();
    }
  }
  return {
    select() {},
    resize(a, b) {
      w = canvas.width = a;
      h = canvas.height = b;
    },
    render(t, { wide, fall, tier, stroke, right, reduced }) {
      ctx.clearRect(0, 0, w, h);
      if (wide) {
        if (!tree && bough.naturalWidth) crown();
        const angle = fall && reduced ? 1.52 : Math.min(1.52, 0.042 * fall + 0.024 * fall ** 3);
        ctx.save();
        ctx.translate(w * 0.5, h * 0.882);
        ctx.rotate(angle);
        if (tree) ctx.drawImage(tree, -0.19 * h, -0.832 * h, 0.38 * h, 0.832 * h);
        ctx.restore();
        return angle >= 1.52;
      }
      if (!tier && arms.naturalWidth) {
        const a = Math.min(0.42 * h, 0.56 * w);
        for (let i = 0; i < 2; i++) {
          const f = !reduced && right === !!i ? stroke : 0;
          const left = w * 0.5 + (i ? 1 : -1) * (Math.min(h * 0.55, w * 0.475) - a * 0.36 - f * a * 0.42);
          const y = h - a * (1 + f * 0.27);
          ctx.drawImage(arms, i * 768, 0, 768, 1024, left - a * 0.375, y, a * 0.75, a);
          if (f)
            ctx.drawImage(arms, i * 768, 1012, 768, 12, left - a * 0.375, y + a - 1, a * 0.75, h - y - a + 1);
        }
      } else if (tier && items[tier].naturalWidth) {
        const size = Math.min(h * 0.53, w * 0.55);
        ctx.save();
        ctx.translate(w * 0.5 + size * (0.69 - (reduced ? 0 : 0.19 * stroke)), h * 0.72);
        ctx.scale(-1, 1);
        ctx.drawImage(items[tier], -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }
      return false;
    },
  };
}
