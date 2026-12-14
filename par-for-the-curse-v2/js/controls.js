export const GOLF_HINT = 'Mouse aims · <b>Hold left mouse</b> · draw left, sweep right through the ball · up lifts, down digs';

// The grip only routes input. Swing handles the full motion and contact, including misses.
export class Assist {
  constructor(swing) { this.s = swing; this.reset(); }
  reset() {
    this.phase = 'idle';
    this.held = this.passed = false;
    this.power = this.coast = 0;
    if (this.s.golf) this.s.reset();
  }
  get aiming() { return this.phase === 'idle'; }
  get label() {
    if (this.aiming) return 'Hold left mouse to grip';
    if (this.phase === 'follow') return 'Impact · ' + Math.round(this.power * this.s.club.fullHead * 2.237) + ' mph';
    if (this.passed) return 'Miss · release to reset';
    if (this.s.target.y > 0.24) return 'Club high · lower your hands';
    if (this.s.target.y < -0.24) return 'Digging · lift your hands';
    if (this.s.headV.x > 1) return 'Swing through →';
    return this.s.target.x < -0.1 ? 'Sweep right through the ball →' : '← Draw the club back';
  }
  press() {
    if (this.phase === 'follow' || this.held) return;
    this.reset();
    this.held = true;
    this.phase = 'grip';
  }
  release() {
    this.held = false;
    // Consume the last pointer deltas, then let the club finish the movement already
    // requested. Letting go during a backswing cannot start a forward stroke.
    if (this.phase === 'grip') this.phase = 'release';
  }
  update(dt, dx = 0, dy = 0) {
    const s = this.s;
    if (this.held || this.phase === 'release') s.input(dx, dy);
    if (this.phase === 'release') {
      this.phase = 'coast';
      // A full reversal takes about 190 ms from the far shoulder to impact.
      this.coast = s.target.x > 0 && !this.passed ? 0.25 : 0;
    }
    if (this.phase === 'coast' && (this.coast -= dt) <= 0) {
      this.phase = 'idle';
      this.power = 0;
    }
    if (this.aiming) s.target.multiplyScalar(Math.exp(-dt * 22));
  }
  // Sample after each physics substep, so a fast head cannot skip over a ball.
  strike() {
    if (this.aiming || this.phase === 'follow') return null;
    const s = this.s;
    const hit = s.strike(s.ball);
    if (hit) {
      this.phase = 'follow';
      this.power = hit.headSpeed / s.club.fullHead;
    } else {
      this.passed = s.head.x > s.ball.x + 0.14;
      this.power = Math.max(0, s.headV.x / s.club.fullHead);
    }
    return hit;
  }
}
