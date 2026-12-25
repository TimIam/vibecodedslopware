// Metres per second for thrown status effects. The simulation owns impact time,
// including the minimum readable flight and the half-second cap at long range.
export const STATUS_SPEED = Object.freeze({
  wet_floor: 24, sticky_floor: 20, hold_music: 18,
  frostbolt: 24, slow_spit: 22, web: 20, net_throw: 20, lullaby: 16,
});
export const flightTime = (distance, speed) => Math.max(0.09, Math.min(0.5, distance / speed));
