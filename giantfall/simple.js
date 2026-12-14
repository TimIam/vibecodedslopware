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
    render(t, { wide, fall, tier, stroke, right, reduced, lift, arc, bite, hands, dx, dy }) {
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
          const f = reduced ? 0 : hands[i],
            wind = !reduced && right === !!i ? lift : 0;
          const side = i ? 1 : -1,
            share = stroke ? f / stroke : 0;
          const left =
            w * (0.5 + dx * share) +
            side * ((Math.min(h * 0.55, w * 0.475) - a * 0.36) * (1 - f) + a * (0.09 * f + 0.05 * wind));
          const y =
            (h - a) * (1 - f) + (0.5 * h - a * (i ? 0.23 : 0.35)) * f - dy * h * share + wind * a * 0.06;
          ctx.drawImage(arms, i * 768, 0, 768, 1024, left - a * 0.375, y, a * 0.75, a);
          if (f)
            ctx.drawImage(arms, i * 768, 1012, 768, 12, left - a * 0.375, y + a - 1, a * 0.75, h - y - a + 1);
        }
      } else if (tier && items[tier].naturalWidth) {
        const size = Math.min(h * 0.53, w * 0.55);
        ctx.save();
        if (tier < 6) {
          const axe = tier < 3;
          // Rotate around the actual blade in each atlas cell.
          const edgeX = tier === 1 ? 0.05 : tier === 2 ? 0.035 : 0.07;
          const edgeY = axe ? 0.35 : 0.1;
          const amount = reduced ? 0 : 1;
          ctx.translate(
            w * (0.5 + dx * amount) + size * (0.39 * (1 - stroke * amount) + 0.16 * lift * amount),
            h * (0.5 - dy * amount) -
              size * (0.24 * lift * amount + (axe ? 0.08 * arc * amount : -0.2 * (1 - stroke * amount)))
          );
          ctx.rotate(
            axe ? 0.36 + amount * (0.5 * lift - 0.61 * stroke - 0.09 * bite) : -0.08 * stroke * amount
          );
          ctx.translate(size * (0.5 - edgeX), size * (0.5 - edgeY));
        } else {
          ctx.translate(w * 0.5 + size * 0.49, h * 0.72);
        }
        ctx.scale(-1, 1);
        ctx.drawImage(items[tier], -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }
      return false;
    },
  };
}
