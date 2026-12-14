// The hit carries one impulse. Peers evaluate the same damped displacement at
// the host's simulation time, with no dependence on their render frame rate.
export function react(p, contact, momentum) {
  const [x, y, z] = contact.direction;
  const c = Math.cos(p.face),
    s = Math.sin(p.face);
  const strength = Math.min(1, momentum / 10) * (contact.surface === 'plate' ? 0.82 : 1);
  const side = x * c - z * s;
  const forward = x * s + z * c;
  p.reaction = { age: 0, region: contact.region, strength, x, y, z, side, forward };
  const arm = contact.region === 2 ? 'L' : contact.region === 3 ? 'R' : null;
  if (arm) {
    const off = arm === 'L' && p.right >= 0;
    p[off ? 'offWY' : 'wy'] += side * strength * 5.5;
    p[off ? 'offWP' : 'wp'] += (y - 0.42) * strength * 4;
  }
}
export function stepReaction(p, dt) {
  const r = p.reaction;
  if (r) p.reaction = r.age + dt < 0.68 ? { ...r, age: r.age + dt } : null;
}
export function bodyResponse(p) {
  const r = p.reaction;
  if (!r) return null;
  const leg = r.region >= 4,
    head = r.region === 0;
  // The chest yields first. A loaded knee takes longer to regain its height.
  const pulse = r.strength * Math.sin(r.age * 16) * Math.exp(-r.age * 8) * 1.95;
  const pressure = r.strength * Math.max(0, Math.sin(r.age * 9)) * Math.exp(-r.age * 4.5) * 1.9;
  const struckSide = r.region === 2 || r.region === 4 ? 1 : r.region === 3 || r.region === 5 ? -1 : 0;
  return {
    lean: pulse * r.forward * (leg ? 0.11 : 0.24),
    roll: -pulse * r.side * (leg ? 0.13 : 0.26),
    turn: pulse * (0.18 * r.side - 0.23 * struckSide * r.forward),
    nod: head ? pulse * 0.32 : 0,
    drop: pressure * (leg ? 0.155 : 0.042),
    shift: pressure * (leg ? -0.09 * struckSide : 0.04 * r.side),
    knee: leg ? pressure * struckSide : 0
  };
}
