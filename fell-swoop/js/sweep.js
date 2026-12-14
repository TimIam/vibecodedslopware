// The hand sets a goal. A damped rotational spring carries the head to the
// cutting plane. Separation on the return stroke arms the next contact.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Sweep {
  constructor() {
    this.reset(1);
  }
  reset(side) {
    this.grip = this.side = side;
    this.blend = side;
    this.x = this.goal = side * 0.74;
    this.y = this.high = 0;
    this.v = this.vy = this.lock = this.cool = this.pulse = this.keep = 0;
    this.drag = this.held = this.queued = false;
    this.armed = true;
  }
  press(x, y) {
    this.struck = false;
    this.drag = false;
    this.held = true;
    this.keep = 0;
    this.queued = false;
    this.px = x;
    this.py = y;
  }
  move(x, y) {
    if (!this.held) return;
    if (!this.drag) {
      if (Math.abs(x - this.px) < 0.04 && Math.abs(y - this.py) < 0.13) return;
      this.drag = true;
      // A drag toward the trunk always drives the loaded shoulder first.
      // Keep this mapping until release so reversing draws the tool back.
      const from = Math.abs(this.px) > 0.25 ? Math.sign(this.px) : -Math.sign(x - this.px || -this.side);
      this.mapping = from * this.side;
      this.goal = this.x;
    }
    this.goal = clamp(this.goal + (x - this.px) * this.mapping * 1.16, -1.24, 1.24);
    this.high = clamp(y * 0.45, -0.44, 0.51);
    this.px = x;
    this.py = y;
  }
  release(cancel = false) {
    if (!cancel && this.held && !this.drag && !this.struck) this.queued = true;
    this.keep = cancel ? 0 : 0.115;
    this.held = this.drag = false;
    if (cancel) this.reset(this.grip);
  }
  step(dt, tier, speed, key, onContact) {
    const n = Math.ceil(dt * 240),
      h = dt / n,
      powered = tier >= 4;
    for (let i = 0; i < n; i++) {
      this.keep -= h;
      this.cool -= h;
      this.pulse = Math.max(0, this.pulse - h * 6);
      const manual = !powered && (this.drag || (this.keep > 0 && !this.queued));
      const assist = key || this.queued || (powered && this.held);
      if (this.lock > 0) {
        this.lock -= h;
        if (this.lock <= 0) {
          if (!powered) this.side = manual && Math.abs(this.goal) > 0.18 ? Math.sign(this.goal) : -this.side;
          this.v = this.side * 1.5;
        }
        continue;
      }
      this.blend += (this.side - this.blend) * (1 - Math.exp(-h * 19));
      if (this.armed && assist && this.cool <= 0) {
        this.goal = -this.side * 0.52;
      } else if (!manual) {
        this.goal = this.side * (powered && assist ? 0.39 : 0.74);
        if (!this.held) this.high = 0;
      }
      // Give each tool distinct inertia. Dragging a heavy head builds speed
      // over a longer distance. Input can reverse the drive at any time.
      const omega = (tier === 0 ? 30 : tier === 2 ? 19 : 24) * (speed / 3) ** 0.54;
      const ax = omega * omega * (this.goal - this.x) - 1.46 * omega * this.v;
      this.v += clamp(ax, -omega * 17, omega * 17) * h;
      this.vy += ((this.high - this.y) * 430 - 32 * this.vy) * h;
      this.y += this.vy * h;
      this.x = clamp(this.x + this.v * h, -1.27, 1.27);
      if (!this.armed && Math.abs(this.x) > 0.29) {
        this.armed = true;
        this.side = Math.sign(this.x);
      }
      if (!this.armed || this.x * this.side > 0.08) continue;
      const velocity = Math.abs(this.v);
      this.x = this.side * 0.08;
      this.v = 0;
      this.armed = false;
      this.lock = powered ? 0.027 : tier === 0 ? 0.034 : 0.066;
      if (this.cool > 0 && !manual) continue;
      // Fast deliberate strokes beat a guided tap. Tiny movements never farm points.
      const force = assist ? 1 : clamp(0.7 + velocity ** 2 / 105, 0.8, 3.5);
      this.struck = true;
      this.pulse = 1;
      this.cool = 1 / speed;
      this.queued = false;
      onContact({ side: this.side, height: this.y, force, velocity });
    }
  }
}
