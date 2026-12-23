// One Euro filter (Casiez, Roussel, Vogel 2012): steady when still, quick when moving.
export function oneEuro(minCutoff = 1.2, beta = 1, dCutoff = 1) {
  let x = null, dx = 0, last = 0;
  const alpha = (cut, dt) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
  const f = (v, now) => {
    if (x === null || now - last > 400 || now <= last) { x = v; dx = 0; last = now; return v; }
    const dt = (now - last) / 1000; last = now;
    dx += ((v - x) / dt - dx) * alpha(dCutoff, dt);
    x += (v - x) * alpha(minCutoff + beta * Math.abs(dx), dt);
    return x;
  };
  f.reset = () => { x = null; dx = 0; };
  return f;
}
