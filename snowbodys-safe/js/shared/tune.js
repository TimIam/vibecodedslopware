// Every number the match is balanced on. Physical constants of snow and air live in physics.js.
export const TICK = 60;                 // simulation steps a second, everywhere
export const DT = 1 / TICK;
export const TEAM_SIZE = 8, MAX_PLAYERS = 16, MAX_ROOMS = 10;
export const TEAMS = [
  { id: 0, name: 'Ember', color: 0xe8542f, accent: 0xffc266, side: -1 },   // plays z < 0
  { id: 1, name: 'Frost', color: 0x2f86d6, accent: 0xa9ecff, side: +1 },   // plays z > 0
];
export const MATCH = {
  winRounds: 3,
  warmup: 6, prep: 22, fight: 70, whiteout: 60,      // seconds; whiteout = centre line opens, storm builds
  roundEnd: 6, matchEnd: 14,
  stormRise: 20, stormFade: 3,                       // seconds for the storm to build in whiteout / to clear after the round
};
export const MOVE = {
  run: 5.2, sprint: 6.7, crouch: 2.3, windup: 1.3, pack: 0, accel: 38, brake: 30, iceGrip: 0.14,
  stamina: 4.0, staminaRegen: 1.1, staminaBack: 1.4, // seconds of sprint; staminaBack = needed again after running dry
  radius: 0.34, height: 1.74, crouchHeight: 1.12, rollHeight: 0.74,
  hitRadius: 0.27,                                   // what a snowball can hit: a little slimmer than what bumps into walls
};
export const ROLL = {
  speed: 8.2, time: 0.56, recover: 0.16, cooldown: 1.15,   // speed = average over the roll; cooldown counts from its start
  burst: 1.28,                                       // first instant is this much faster than the average, the end slower
  tuck: 0.08,                                        // seconds to get down to rollHeight (and up again in the recovery)
  buffer: 0.18,                                      // a press this early still counts
};
export const THROW = {
  chargeTime: 0.75,        // hold this long for a full-strength throw
  minWind: 0.10,           // a quick tap still takes the arm back this long
  release: 0.10,           // arm swing between letting go and the ball leaving the hand: feet planted
  follow: 0.34,            // feet still planted after it leaves
  handY: 1.62, handSide: 0.30, handFwd: 0.42,
  zero: 10.5, maxArc: 0.105,   // loft: a full throw is back on the crosshair line about 12 m out; never more than maxArc rad
};
// The crosshair ray (aimRay in sim.js): it passes this far to the side of and above the feet, whatever the camera distance.
export const AIM = { side: 0.58, y: 1.80, crouchY: 1.42, firstY: 1.66, converge: 16, maxPitch: 1.35 };
export const PACK = { powder: 0.35, packed: 0.85, ice: 2.2, carry: 5, start: 1 };   // seconds held to reach each grade
// A built wall is { id, slot, team, x, y, z, ry, hp }: y = its foot, width along local X, thickness along local Z.
export const WALL = { build: 1.8, perPlayer: 1, width: 1.9, height: 1.15, thick: 0.45, hp: 4, ahead: 1.05, lineGap: 0.9 };
export const NEAR = { dist: 0.85, rollGrace: 0.3 };  // metres from the body that count as a near miss
export const NET = { snapHz: 20, inputHz: 30, keyframeSec: 2, interpMs: 110 };
