// Characters: the ten heroes, the store staff and the customers (assets/blockout/{hero,staff,customer}_*.glb,
// built by tools/art/characters.py). Each is a skinned model on a shared humanoid rig with no baked clips:
// this file poses the bones every frame from what the character is doing, so legs follow the real ground speed
// (no foot slide), swings land with the combat timer and every state blends with every other.
//
// models.js calls attachChar() for these models. A character animates on its own (idle, walk and run come from
// how its group moves); when main.js also hands it a fighter (group.userData.ent = the combat.js entity) it
// attacks on e.swing, channels while e.casting, crouches in stealth, reels under stun / mez and falls over when
// dead. main.js also feeds the fight's events (events()): which ability was used picks the attack, and only a
// direct blow makes the target flinch (DoT ticks and burning ground do not).
//
// Round 2:
//   gear      group.userData.look = the equip map ({ slot: item }) shows what is worn: the class's signature
//             weapon parts or a plain weapon from the kit (char_gear.glb) by weapon type, the helmet and shoulder
//             parts when those slots are filled, and every slot's trim in the rarity colour of its item (LOOK).
//             With no look (allies, rivals, other players) a hero wears its full class kit.
//   races     a hero of another race is its own model (hero_<class>__<race>.glb, models.js picks the file):
//             proportions and skin are baked; the wings, the wind-up key and the cap are animated here.
//   springs   cheap spring bones (sp_*): balloon, hair, hood, cape, packs, tails; skirt_F / skirt_B keep coats and
//             robes clear of the legs and let them trail at a run.
//   hands     handAttach(group, 'R') is a node in the fist; carry(group, object) puts an object in both hands.
//
// Round 3:
//   looks     everyone shows what they wear: main.js hands other players' looks (sent over the wire by online.js),
//             group members' real kits and classLook() for the duel bot; staff and customers come in every race.
//   trim      wider trim on the models and a stronger LOOK: rarities read at the default zoom.
//   skill props   the auditor's stamp and bill, the mender's lunchbox, apple, jam jar, spray bottle and family
//             pack are parts of the model (p_skill_*), in the hand only while that skill plays (ATTACKS.prop).
//   height()  measured from the model's own head (per race, with its hat or helmet): name labels sit on it.
//
// Bone axes (all rest rotations are identity under the root): X = the character's left, Y = behind, Z = up.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applySurface, surfaceKey } from './surfaces.js';
import { loadLegends, legendModel } from './legend-models.js';
import { SIEGE_GEAR, lookId } from './siege/art/gear/index.js';
import { wearSiege, crowdWear } from './siege/art/gear/wear.js';
import { isOut } from './cull.js';
import { chopFrame, createChopAct } from './chop-act.js';
import { buildAxe } from './tree-models.js';
import * as Swim from './swim-pose.js';
import { outfit, OUTFITS } from './townsfolk.js';
import * as Jump from './jump.js';
import { falling, fallPose, shade } from './leap-view.js';
import * as Strafe from './strafe.js';

export const isChar = name => /^(hero|staff|customer)_/.test(name);

const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'upperarm_L', 'forearm_L', 'hand_L', 'upperarm_R', 'forearm_R', 'hand_R',
  'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R'];
const IDX = Object.fromEntries(BONES.map((b, i) => [b, i * 3]));
const N = BONES.length * 3, DX = N, DY = N + 1, DZ = N + 2, SPIN = N + 3, SIZE = N + 4;   // + hips offset (metres, bone axes) + a whole-body turn (degrees)
const D2R = Math.PI / 180;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------------------------------------------------------------- pose helpers (degrees, written into a Float32Array)
const set = (P, b, x = 0, y = 0, z = 0) => { const i = IDX[b]; P[i] = x; P[i + 1] = y; P[i + 2] = z; };
const add = (P, b, x = 0, y = 0, z = 0) => { const i = IDX[b]; P[i] += x; P[i + 1] += y; P[i + 2] += z; };
// arm: fwd = raise forward, out = away from the body, twist = turn inward, elbow = bend, wrist = hand pitch
function arm(P, side, fwd = 0, out = 0, twist = 0, elbow = 0, wrist = 0) {
  const s = side === 'L' ? -1 : 1;
  set(P, 'upperarm_' + side, -fwd, out * s, twist * s);
  set(P, 'forearm_' + side, -elbow, 0, 0);
  set(P, 'hand_' + side, -wrist, 0, 0);
}
function leg(P, side, fwd = 0, out = 0, knee = 0, foot = 0) {
  const s = side === 'L' ? -1 : 1;
  set(P, 'thigh_' + side, -fwd, out * s, 0);
  set(P, 'shin_' + side, knee, 0, 0);
  set(P, 'foot_' + side, foot, 0, 0);
}
const lunge = (P, side, a) => { add(P, 'thigh_' + side, -a); add(P, 'shin_' + side, a); };
// The legs of the combat stance, w deep: left foot forward and right foot back, both knees bent, and the
// hips let down by just what the bent legs lost, so the feet stay on the floor whatever the weight. bob: -1..1.
function guardLegs(P, w, bob, k) {
  const l = [-36 * w, (42 + 3 * bob) * w], r = [-12 * w, (48 + 3 * bob) * w];
  add(P, 'thigh_L', l[0], -7 * w); add(P, 'shin_L', l[1]); add(P, 'foot_L', -(l[0] + l[1]), 0, -4 * w);
  add(P, 'thigh_R', r[0], 7 * w); add(P, 'shin_R', r[1]); add(P, 'foot_R', -(r[0] + r[1]) + 6 * w, 0, 16 * w);
  const reach = ([a, b]) => 0.39 * Math.cos(a * D2R) + 0.37 * Math.cos((a + b) * D2R);
  P[DZ] -= (0.76 - Math.max(reach(l), reach(r))) * k;
}

// How an arm rests while it holds something: [fwd, out, twist, elbow, wrist, how much it still swings on a walk]
const HOLD = {
  free: [3, 7, 6, 14, 0, 1],
  weapon: [10, 10, 10, 58, 0, 0.35],
  staff: [14, 10, 16, 74, 0, 0.12],
  shield: [14, 24, 16, 76, 0, 0.15],
  shoulder: [50, 10, -6, 98, 0, 0.1],
  carry: [38, 3, 18, 52, 0, 0.03],
  clipboard: [24, 6, 30, 76, 0, 0.1],
  megaphone: [16, 9, 8, 72, 0, 0.25],
  basket: [10, 12, 0, 84, 0, 0.08],
  bell: [28, 18, 0, 92, 0, 0.2],
  pen: [22, 7, 24, 96, 0, 0.2],
  light: [14, 9, 16, 70, 0, 0.3],
  wand: [12, 17, 2, 66, 0, 0.3],
  dagger: [14, 15, 12, 62, 0, 0.5],
  hang: [2, 9, 0, 10, 0, 0.8],
  hip: [-20, 40, 58, 96, 0, 0.2],
  bow: [30, 16, 4, 52, 0, 0.12],
  lute: [8, 12, 6, 40, 0, 0.3],
  lantern: [30, 16, 0, 80, 0, 0.15],
};
// Held things keep their own attitude whatever the arm does (a staff stays upright, a shield faces front):
// [tip the top forward, lean the top outward, turn outward, how firmly] in degrees, in the character's frame.
const LOCK = {
  weapon: [30, 10, 0, 0.85], staff: [5, 5, 0, 0.95], shield: [-6, 0, 30, 0.95], shoulder: [-58, 12, 0, 0.9],
  clipboard: [0, 0, -24, 0.9], megaphone: [-14, 0, -6, 0.9], basket: [0, 0, 0, 0.95], bell: [0, 0, 0, 0.5],
  pen: [24, 34, 0, 0.8], light: [10, 0, -10, 0.9], wand: [36, 30, 0, 0.85], dagger: [38, 12, 0, 0.8], bow: [8, 8, 20, 0.95], lute: [14, 12, 0, 0.9],
  lantern: [0, 0, 0, 0.95],
};
// Per model: what each hand holds, how it attacks and casts, and its idle business.
const STYLE = {
  hero_bouncer: { R: 'weapon', L: 'shield', attack: 'chop', cast: 'rally', wide: 7 },
  hero_hexer: { R: 'staff', L: 'free', attack: 'jab', cast: 'channel' },
  hero_stocker: { R: 'dagger', L: 'weapon', attack: 'throw', cast: 'hands' },
  hero_mender: { R: 'weapon', L: 'free', attack: 'lob', cast: 'stir' },
  hero_butcher: { R: 'shoulder', L: 'free', attack: 'cleave', cast: 'rally', wide: 8 },
  hero_shift_lead: { R: 'weapon', L: 'shield', attack: 'chop', cast: 'rally', wide: 4 },
  hero_shoplifter: { R: 'dagger', L: 'dagger', attack: 'stab', cast: 'hands', crouch: 0.1 },
  hero_auditor: { R: 'pen', L: 'clipboard', attack: 'redpen', cast: 'write' },
  hero_greeter: { R: 'megaphone', L: 'clipboard', attack: 'flick', cast: 'horn' },
  hero_wrangler: { R: 'staff', L: 'free', attack: 'jab', cast: 'channel', wide: 4 },
  staff_cashier: { R: 'light', L: 'free', attack: 'point', idle: 'scan' },
  staff_stocker: { R: 'carry', L: 'carry', attack: 'shove' },
  staff_janitor: { R: 'staff', L: 'free', attack: 'jab', idle: 'mop' },
  staff_guard: { R: 'light', L: 'hip', attack: 'chop', idle: 'look', wide: 5 },
  staff_barker: { R: 'bell', L: 'free', attack: 'chop', idle: 'ring' },
  customer_villager: { R: 'free', L: 'basket', attack: 'punch', idle: 'look' },
  customer_adventurer: { R: 'free', L: 'hip', attack: 'punch', wide: 4 },
  customer_disguised: { R: 'free', L: 'hang', attack: 'whip', idle: 'lurk', hunch: 12 },
};
const DEFAULT_STYLE = { R: 'free', L: 'free', attack: 'punch' };

// The combat stance: how a class stands while it is in a fight and its next swing is coming. Left foot forward, knees
// bent, the body turned side-on and the eyes on the enemy (guardLegs, guardBody); deep = how far down it sits, arms =
// where the hands wait. A class posture is for standing about; this one says the fight is on.
const GUARD = {
  hero_bouncer: { deep: 1, arms(P) { arm(P, 'L', 52, 14, 34, 66); arm(P, 'R', 26, 26, 4, 98); } },                // behind the shield, the club cocked
  hero_shift_lead: { deep: 0.9, arms(P) { arm(P, 'L', 50, 16, 32, 68); arm(P, 'R', 34, 24, 6, 92); } },
  hero_butcher: { deep: 1.1, turn: 24, arms(P) { arm(P, 'R', 72, 20, -4, 100); arm(P, 'L', 54, 6, 44, 74); } },      // the cleaver high, both hands to it
  hero_shoplifter: { deep: 1.35, turn: 26, lean: 1.4, arms(P) { arm(P, 'L', 60, 14, 26, 64); arm(P, 'R', 12, 26, 8, 104); } },      // low, one blade out, one held back
  hero_stocker: { deep: 0.95, arms(P) { arm(P, 'L', 64, 12, 18, 40); arm(P, 'R', 22, 22, 10, 92); } },               // the price gun levelled
  hero_mender: { deep: 0.75, arms(P) { arm(P, 'R', 34, 22, 6, 92); arm(P, 'L', 46, 14, 26, 66); } },
  hero_hexer: { deep: 0.75, arms(P) { arm(P, 'R', 38, 16, 14, 72); arm(P, 'L', 54, 18, 14, 58); } },
  hero_wrangler: { deep: 0.95, arms(P) { arm(P, 'R', 38, 14, 16, 70); arm(P, 'L', 48, 18, 18, 62); } },
  hero_auditor: { deep: 0.7, arms(P) { arm(P, 'R', 46, 16, 20, 92); arm(P, 'L', 40, 8, 34, 80); } },
  hero_greeter: { deep: 0.75, arms(P) { arm(P, 'R', 40, 18, 12, 92); arm(P, 'L', 38, 10, 32, 80); } },
  staff_guard: { deep: 0.8, arms(P) { arm(P, 'R', 34, 22, 8, 92); arm(P, 'L', 44, 14, 28, 72); } },
};
const GUARD_HOLD = 4;                                                    // seconds it stays up after the last blow given or taken

// Attacks: a wind-up pose and a strike pose; the controller blends base -> wind -> strike -> base.
// dur = seconds (default 0.46). P[SPIN] turns the whole body (a full 360 comes back to where it started).
const ATTACKS = {
  price: { // Stocker's price gun: lift the left wrist, punch forward, kick back.
    wind(P) { arm(P, 'L', 32, 19, 12, 78, -17); add(P, 'chest', -4, 0, 12); },
    strike(P, k, x) { arm(P, 'L', 70, 7, 12, 15, -10 * Math.sin(x * 16)); add(P, 'chest', 5, 0, -14); add(P, 'head', -3, 0, 10); },
    dur: .47,
  },
  ringBell: {
    wind(P) { arm(P, 'R', 48, 45, 0, 91, 24); add(P, 'chest', -8, 0, -12); },
    strike(P, k, x) { arm(P, 'R', 82, 21, 10, 21, 27 * Math.sin(21 * x)); add(P, 'chest', 8, 0, 9); },
    dur: .68, hold: .78,
  },
  chop: {
    wind(P) { arm(P, 'R', 150, 22, 0, 86, -20); add(P, 'chest', -8, 0, -20); add(P, 'spine', -4, 0, -8); add(P, 'head', 4, 0, 14); },
    strike(P) { arm(P, 'R', 58, 4, 26, 14, 20); add(P, 'chest', 18, 0, 24); add(P, 'spine', 8, 0, 8); add(P, 'head', -10, 0, -16); P[DY] -= 0.1; P[DZ] -= 0.05; lunge(P, 'L', 22); },
  },
  cleave: {
    wind(P) { arm(P, 'R', 165, 14, 10, 70, -10); arm(P, 'L', 150, 4, 40, 80); add(P, 'chest', -14, 0, -16); add(P, 'spine', -6); add(P, 'head', 8, 0, 10); },
    strike(P) { arm(P, 'R', 42, 2, 30, 8, 30); arm(P, 'L', 46, 2, 46, 30); add(P, 'chest', 26, 0, 22); add(P, 'spine', 12, 0, 8); add(P, 'head', -16, 0, -14); P[DY] -= 0.14; P[DZ] -= 0.09; add(P, 'thigh_L', -30); add(P, 'shin_L', 36); add(P, 'thigh_R', 14); },
  },
  jab: {
    wind(P) { arm(P, 'R', 40, 20, 0, 100); arm(P, 'L', 30, 10, 20, 80); add(P, 'chest', -6, 0, -14); },
    strike(P) { arm(P, 'R', 84, 8, 20, 22, 10); arm(P, 'L', 96, 12, 10, 10); add(P, 'chest', 12, 0, 12); add(P, 'head', -6); P[DY] -= 0.07; lunge(P, 'L', 14); },
  },
  stab: {
    wind(P, k) { const a = k ? 'L' : 'R', b = k ? 'R' : 'L', s = k ? -1 : 1; arm(P, a, -30, 16, 0, 110); arm(P, b, 40, 10, 30, 80); add(P, 'chest', 6, 0, -26 * s); },
    strike(P, k) { const a = k ? 'L' : 'R', b = k ? 'R' : 'L', s = k ? -1 : 1; arm(P, a, 88, 4, 34, 8, 14); arm(P, b, -10, 16, 0, 90); add(P, 'chest', 16, 0, 30 * s); add(P, 'head', -8, 0, -18 * s); P[DY] -= 0.16; P[DZ] -= 0.07; lunge(P, k ? 'R' : 'L', 30); },
  },
  throw: {
    wind(P) { arm(P, 'L', 170, 26, 0, 96); add(P, 'chest', -12, 0, 24); add(P, 'spine', -4, 0, 8); add(P, 'head', 4, 0, -14); },
    strike(P) { arm(P, 'L', 76, 4, 20, 6, 40); add(P, 'chest', 16, 0, -22); add(P, 'head', -6, 0, 14); P[DY] -= 0.08; lunge(P, 'R', 18); },
  },
  point: {
    wind(P) { arm(P, 'R', 60, 20, 0, 120); add(P, 'chest', -4, 0, -12); },
    strike(P) { arm(P, 'R', 92, 6, 14, 6, 10); add(P, 'chest', 8, 0, 14); add(P, 'head', -4); P[DY] -= 0.04; },
  },
  horn: {
    wind(P) { arm(P, 'R', 50, 20, 20, 120); add(P, 'chest', -10); add(P, 'head', -6); },
    strike(P) { arm(P, 'R', 74, 22, 34, 118, 0); arm(P, 'L', 30, 40, 0, 40); add(P, 'chest', 10); add(P, 'head', 6); P[DY] -= 0.04; },
  },
  shove: {
    wind(P) { arm(P, 'R', 30, 4, 22, 96); arm(P, 'L', 30, 4, 22, 96); add(P, 'chest', -8); },
    strike(P) { arm(P, 'R', 62, 3, 16, 30); arm(P, 'L', 62, 3, 16, 30); add(P, 'chest', 14); P[DY] -= 0.1; lunge(P, 'L', 18); },
  },
  punch: {
    wind(P) { arm(P, 'R', -24, 18, 0, 118); add(P, 'chest', 0, 0, -24); add(P, 'head', 0, 0, 16); },
    strike(P) { arm(P, 'R', 90, 4, 30, 8); add(P, 'chest', 12, 0, 26); add(P, 'head', -6, 0, -18); P[DY] -= 0.1; lunge(P, 'L', 20); },
  },
  whip: {
    wind(P) { arm(P, 'L', 150, 40, 0, 100, -40); add(P, 'chest', -14, 0, 26); add(P, 'head', 6, 0, -16); },
    strike(P) { arm(P, 'L', 80, 0, 30, 0, 50); add(P, 'chest', 22, 0, -26); add(P, 'head', -12, 0, 16); P[DY] -= 0.1; P[DZ] -= 0.05; },
  },
  // ---- round 2: one for each kind of class skill (ABILITY below says which skill uses which)
  bash: {      // the shield arm punches through
    wind(P) { arm(P, 'L', 24, 34, 30, 112); arm(P, 'R', 20, 24, 0, 70); add(P, 'chest', -6, 0, 30); add(P, 'spine', 0, 0, 10); add(P, 'head', 0, 0, -18); P[DY] += 0.05; },
    strike(P) { arm(P, 'L', 84, 2, 44, 34); arm(P, 'R', -10, 26, 0, 60); add(P, 'chest', 20, 0, -30); add(P, 'spine', 8, 0, -8); add(P, 'head', -10, 0, 20); P[DY] -= 0.22; P[DZ] -= 0.06; lunge(P, 'L', 34); add(P, 'thigh_R', 16); },
    dur: 0.5,
  },
  sweep: {     // a low hook, right to left
    wind(P) { arm(P, 'R', 30, 84, -20, 30, -10); arm(P, 'L', 60, 30, 40, 70); add(P, 'chest', 8, 0, -46); add(P, 'spine', 4, 0, -14); add(P, 'head', 0, 0, 34); },
    strike(P) { arm(P, 'R', 62, -34, 40, 12, 20); arm(P, 'L', 20, 30, 0, 60); add(P, 'chest', 22, 0, 44); add(P, 'spine', 10, 0, 12); add(P, 'head', -8, 0, -30); P[DZ] -= 0.14; P[DY] -= 0.08; add(P, 'thigh_L', -34); add(P, 'shin_L', 50); add(P, 'thigh_R', -20); add(P, 'shin_R', 44); },
    dur: 0.52,
  },
  pound: {     // both hands, straight down, twice the weight
    wind(P) { arm(P, 'R', 178, 10, 10, 44, -20); arm(P, 'L', 172, 6, 30, 50); add(P, 'chest', -22); add(P, 'spine', -10); add(P, 'head', 16); P[DZ] += 0.05; add(P, 'foot_L', -16); add(P, 'foot_R', -16); },
    strike(P) { arm(P, 'R', 30, 2, 30, 6, 40); arm(P, 'L', 34, 2, 44, 20); add(P, 'chest', 36); add(P, 'spine', 16); add(P, 'head', -22); P[DY] -= 0.1; P[DZ] -= 0.2; add(P, 'thigh_L', -46); add(P, 'shin_L', 70); add(P, 'thigh_R', -40); add(P, 'shin_R', 70); add(P, 'foot_L', -24); add(P, 'foot_R', -24); },
    dur: 0.62,
  },
  spin: {      // a full turn with the blade out
    wind(P) { arm(P, 'R', 60, 80, 0, 14); arm(P, 'L', 50, 70, 0, 30); add(P, 'chest', 6, 0, -30); P[DZ] -= 0.06; P[SPIN] = -40; },
    strike(P) { arm(P, 'R', 76, 84, 0, 4, 10); arm(P, 'L', 40, 80, 0, 20); add(P, 'chest', 12, 0, 20); P[DZ] -= 0.1; add(P, 'thigh_L', -20, 14); add(P, 'shin_L', 34); add(P, 'thigh_R', -20, 14); add(P, 'shin_R', 34); P[SPIN] = 360; },
    dur: 0.7, hold: 0.86,
  },
  charge: {    // shoulder down, through the line
    wind(P) { arm(P, 'L', 40, 16, 60, 120); arm(P, 'R', -30, 20, 0, 60); add(P, 'chest', -8, 0, 26); add(P, 'head', 0, 0, -20); P[DY] += 0.1; P[DZ] -= 0.08; add(P, 'thigh_R', -30); add(P, 'shin_R', 50); },
    strike(P) { arm(P, 'L', 56, 4, 70, 126); arm(P, 'R', -44, 24, 0, 40); add(P, 'chest', 34, 0, -34); add(P, 'spine', 14, 0, -10); add(P, 'head', -22, 0, 30); P[DY] -= 0.34; P[DZ] -= 0.12; add(P, 'thigh_L', -50); add(P, 'shin_L', 60); add(P, 'thigh_R', 30); add(P, 'shin_R', 20); },
    dur: 0.56,
  },
  roar: {      // arms wide, chest out
    wind(P) { arm(P, 'R', 30, 10, 20, 110); arm(P, 'L', 30, 10, 20, 110); add(P, 'chest', 18); add(P, 'head', 14); P[DZ] -= 0.1; add(P, 'thigh_L', -24); add(P, 'shin_L', 44); add(P, 'thigh_R', -24); add(P, 'shin_R', 44); },
    strike(P) { arm(P, 'R', 10, 64, -30, 46, -20); arm(P, 'L', 10, 64, -30, 46, -20); add(P, 'chest', -22); add(P, 'spine', -8); add(P, 'head', -26); P[DZ] += 0.03; add(P, 'thigh_L', 0, 10); add(P, 'thigh_R', 0, 10); },
    dur: 0.8, hold: 0.8,
  },
  slam: {      // overhead, into the floor in front
    wind(P) { arm(P, 'R', 170, 16, 0, 50, -30); arm(P, 'L', 60, 30, 0, 60); add(P, 'chest', -18, 0, -10); add(P, 'head', 12); P[DZ] += 0.04; },
    strike(P) { arm(P, 'R', 34, 0, 20, 2, 46); arm(P, 'L', -10, 30, 0, 50); add(P, 'chest', 34, 0, 16); add(P, 'spine', 12); add(P, 'head', -18); P[DY] -= 0.12; P[DZ] -= 0.16; add(P, 'thigh_L', -44); add(P, 'shin_L', 62); add(P, 'thigh_R', -10); add(P, 'shin_R', 40); },
    dur: 0.58,
  },
  uppercut: {
    wind(P) { arm(P, 'R', -24, 12, 0, 96); arm(P, 'L', 50, 10, 30, 110); add(P, 'chest', 16, 0, -22); P[DZ] -= 0.14; add(P, 'thigh_L', -30); add(P, 'shin_L', 56); add(P, 'thigh_R', -30); add(P, 'shin_R', 56); },
    strike(P) { arm(P, 'R', 128, 4, 30, 76, 10); arm(P, 'L', 10, 16, 0, 80); add(P, 'chest', -12, 0, 30); add(P, 'head', -14, 0, -20); P[DZ] += 0.06; P[DY] -= 0.1; add(P, 'foot_L', -20); add(P, 'foot_R', -20); },
    dur: 0.44,
  },
  toss: {      // underhand
    wind(P) { arm(P, 'R', -46, 12, 0, 20); add(P, 'chest', 10, 0, -14); P[DZ] -= 0.05; add(P, 'thigh_L', -14); add(P, 'shin_L', 24); },
    strike(P) { arm(P, 'R', 84, 6, 10, 8, -30); add(P, 'chest', -4, 0, 14); add(P, 'head', -8); P[DY] -= 0.05; },
  },
  flick: {     // a quick snap of the off hand
    wind(P) { arm(P, 'L', 60, 14, 50, 126); add(P, 'chest', 0, 0, 18); },
    strike(P) { arm(P, 'L', 86, 10, 20, 8, -30); add(P, 'chest', 6, 0, -16); add(P, 'head', -4, 0, 10); },
    dur: 0.36,
  },
  heave: {     // two hands, over the head
    wind(P) { arm(P, 'R', 172, 14, 0, 62); arm(P, 'L', 172, 14, 0, 62); add(P, 'chest', -20); add(P, 'spine', -8); add(P, 'head', 14); P[DY] += 0.06; },
    strike(P) { arm(P, 'R', 78, 6, 10, 6, 30); arm(P, 'L', 78, 6, 10, 6, 30); add(P, 'chest', 24); add(P, 'spine', 8); add(P, 'head', -12); P[DY] -= 0.14; P[DZ] -= 0.05; lunge(P, 'L', 26); },
    dur: 0.52,
  },
  curse: {     // the free hand claws at the target
    wind(P) { arm(P, 'L', 36, 34, 0, 118, -30); add(P, 'chest', -6, 0, 26); add(P, 'head', 0, 0, -16); },
    strike(P) { arm(P, 'L', 92, 14, 24, 14, -40); arm(P, 'R', 30, 16, 16, 80); add(P, 'chest', 14, 0, -24); add(P, 'head', -10, 0, 16); P[DY] -= 0.08; lunge(P, 'R', 16); },
    dur: 0.5,
  },
  squeeze: {   // both hands press something small
    wind(P) { arm(P, 'R', 70, 50, 0, 40); arm(P, 'L', 70, 50, 0, 40); add(P, 'chest', -8); add(P, 'head', -6); },
    strike(P) { arm(P, 'R', 74, -8, 40, 62); arm(P, 'L', 74, -8, 40, 62); add(P, 'chest', 14); add(P, 'head', 8); P[DZ] -= 0.05; },
    dur: 0.56, hold: 0.78,
  },
  ward: {      // the staff planted, a palm up
    wind(P) { arm(P, 'L', 40, 20, 0, 100); add(P, 'chest', -4); },
    strike(P) { arm(P, 'L', 96, 30, -40, 40, -70); arm(P, 'R', 30, 14, 16, 60); add(P, 'chest', -8); add(P, 'head', -10); P[DZ] += 0.02; },
    dur: 0.6, hold: 0.8,
  },
  objection: { // the whole arm, and the whole body behind it
    wind(P) { arm(P, 'R', 160, 24, 0, 70, 0); arm(P, 'L', -14, 34, -40, 96); add(P, 'chest', -16, 0, -24); add(P, 'head', 6, 0, 20); P[DY] += 0.08; },
    strike(P) { arm(P, 'R', 90, -4, 10, 0, 0); arm(P, 'L', -14, 34, -40, 96); add(P, 'chest', 20, 0, 26); add(P, 'spine', 8, 0, 8); add(P, 'head', -12, 0, -22); P[DY] -= 0.2; P[DZ] -= 0.05; lunge(P, 'R', 34); add(P, 'thigh_L', 16); },
    dur: 0.56, hold: 0.76,
  },
  stamp: {     // a rubber stamp, hard
    wind(P) { arm(P, 'R', 128, 12, 20, 110); add(P, 'chest', -10, 0, -8); add(P, 'head', 10); },
    strike(P) { arm(P, 'R', 44, 2, 36, 40, 40); add(P, 'chest', 20, 0, 10); add(P, 'head', -6); P[DZ] -= 0.08; add(P, 'thigh_L', -16); add(P, 'shin_L', 30); add(P, 'thigh_R', -16); add(P, 'shin_R', 30); },
    dur: 0.42,
  },
  present: {   // thrust the paperwork out at arm's length and tap it
    wind(P) { arm(P, 'L', 20, 14, 50, 126); arm(P, 'R', 40, 20, 20, 110); add(P, 'chest', -8, 0, 26); add(P, 'head', 4, 0, -16); P[DY] += 0.05; },
    strike(P, k, x) { arm(P, 'L', 98, -4, 30, 6, -50); arm(P, 'R', 84, -22, 40, 40 + Math.sin(x * 40) * 14, 10); add(P, 'chest', 18, 0, -30); add(P, 'spine', 6, 0, -8); add(P, 'head', -10, 0, 24); P[DY] -= 0.16; P[DZ] -= 0.04; lunge(P, 'L', 28); add(P, 'thigh_R', 12); },
    dur: 0.64, hold: 0.8,
  },
  slash: {     // a long stroke of the pen, corner to corner
    wind(P) { arm(P, 'R', 150, 34, 0, 70, -20); add(P, 'chest', -10, 0, -30); add(P, 'spine', -4, 0, -10); add(P, 'head', 6, 0, 24); },
    strike(P) { arm(P, 'R', 46, -30, 40, 6, 30); add(P, 'chest', 16, 0, 34); add(P, 'spine', 6, 0, 10); add(P, 'head', -8, 0, -26); P[DY] -= 0.1; P[DZ] -= 0.04; lunge(P, 'L', 20); },
    dur: 0.44,
  },
  wave: {      // a big friendly one
    wind(P) { arm(P, 'L', 150, 46, 0, 60); add(P, 'chest', -6, -6); add(P, 'head', -6, 0, -10); },
    strike(P, k, x) { arm(P, 'L', 158, 20 + Math.sin(x * 26) * 22, 0, 30 + Math.sin(x * 26) * 20); add(P, 'chest', -8, 6); add(P, 'head', -8, 0, 10); P[DZ] += 0.03; add(P, 'foot_L', -14); add(P, 'foot_R', -14); },
    dur: 0.7, hold: 0.82,
  },
  lasso: {     // round the head, then out
    wind(P, k, x) { arm(P, 'R', 170, 30 + Math.sin(x * 40) * 24, 0, 50 + Math.cos(x * 40) * 20, Math.sin(x * 40) * 30); add(P, 'chest', -10, 0, -24); add(P, 'head', 6, 0, 16); },
    strike(P) { arm(P, 'R', 86, 6, 14, 4, 30); arm(P, 'L', 40, 20, 0, 60); add(P, 'chest', 18, 0, 26); add(P, 'head', -8, 0, -18); P[DY] -= 0.12; lunge(P, 'L', 26); },
    dur: 0.7, at: 0.5,
  },
  scatter: {   // both arms fling it all in the air
    wind(P) { arm(P, 'R', 30, 4, 34, 118); arm(P, 'L', 30, 4, 34, 118); add(P, 'chest', 14); add(P, 'head', 10); P[DZ] -= 0.08; add(P, 'thigh_L', -20); add(P, 'shin_L', 36); add(P, 'thigh_R', -20); add(P, 'shin_R', 36); },
    strike(P) { arm(P, 'R', 150, 50, 0, 10, -20); arm(P, 'L', 150, 50, 0, 10, -20); add(P, 'chest', -16); add(P, 'head', -20); P[DZ] += 0.05; add(P, 'foot_L', -18); add(P, 'foot_R', -18); },
    dur: 0.6, hold: 0.78,
  },
  dodge: {     // a quick sidestep and back
    wind(P) { add(P, 'chest', 6, 14, 20); add(P, 'hips', 0, 10); P[DX] += 0.12; P[DZ] -= 0.1; add(P, 'thigh_L', -30, 10); add(P, 'shin_L', 50); },
    strike(P) { arm(P, 'L', 40, 40, 0, 80); arm(P, 'R', 30, 30, 0, 90); add(P, 'chest', 10, -20, -30); add(P, 'hips', 0, -14); add(P, 'head', 0, 10, 30); P[DX] -= 0.34; P[DZ] -= 0.16; add(P, 'thigh_R', -40, 24); add(P, 'shin_R', 60); add(P, 'thigh_L', 10, -10); },
    dur: 0.5,
  },
  plant: {     // down on one knee to set something on the floor
    wind(P) { arm(P, 'R', 60, 6, 20, 80); arm(P, 'L', 60, 6, 20, 80); add(P, 'chest', 10); },
    strike(P) { arm(P, 'R', 46, 6, 10, 20, 30); arm(P, 'L', 46, 6, 10, 20, 30); add(P, 'chest', 34); add(P, 'spine', 14); add(P, 'head', -14); P[DZ] -= 0.4; P[DY] -= 0.06; leg(P, 'L', 82, 6, 96, -10); leg(P, 'R', -8, 6, 104, 50); },
    dur: 0.7, hold: 0.8,
  },
  whistle: {   // two fingers to the mouth
    wind(P) { arm(P, 'R', 60, 24, 40, 128); add(P, 'chest', -4); },
    strike(P) { arm(P, 'R', 84, 30, 62, 146); add(P, 'chest', -10); add(P, 'head', -10, 0, -6); P[DZ] += 0.02; },
    dur: 0.6, hold: 0.8,
  },
  snatch: {    // a quick hand, in and out
    wind(P) { arm(P, 'L', 20, 12, 0, 104); add(P, 'chest', 6, 0, 22); P[DZ] -= 0.06; },
    strike(P) { arm(P, 'L', 88, -6, 20, 6, 10); add(P, 'chest', 14, 0, -28); add(P, 'head', -6, 0, 16); P[DY] -= 0.14; P[DZ] -= 0.08; lunge(P, 'R', 26); },
    dur: 0.34,
  },
  vanish: {    // an arm across the face, low
    wind(P) { arm(P, 'L', 40, 30, 0, 90); P[DZ] -= 0.06; },
    strike(P) { arm(P, 'L', 84, -14, 76, 128); arm(P, 'R', -10, 20, 0, 70); add(P, 'chest', 18, 0, -14); add(P, 'head', 14); P[DZ] -= 0.26; add(P, 'thigh_L', -50); add(P, 'shin_L', 86); add(P, 'thigh_R', -50); add(P, 'shin_R', 86); add(P, 'foot_L', -30); add(P, 'foot_R', -30); },
    dur: 0.6, hold: 0.8,
  },
  quickjab: {  // Express Jab: straight from the shoulder, gone before the clerk looks up
    wind(P) { arm(P, 'L', 58, 14, 0, 128); arm(P, 'R', 40, 10, 0, 110); add(P, 'chest', 4, 0, 24); P[DZ] -= 0.04; },
    strike(P) { arm(P, 'L', 92, -8, 10, 2); arm(P, 'R', 34, 8, 0, 120); add(P, 'chest', 10, 0, -30); add(P, 'head', -6, 0, 22); P[DY] -= 0.14; lunge(P, 'R', 24); },
    dur: 0.3,
  },
  sandbag: { // Sweet Dreams: up on the toes, a heavy little sack swung over the shoulder and down on the back of a head
    wind(P) { arm(P, 'R', 168, 14, 0, 62); arm(P, 'L', 26, 12, 0, 80); add(P, 'chest', -14, 0, 24); add(P, 'head', 6, 0, -14); P[DZ] += 0.05; add(P, 'foot_L', 18); add(P, 'foot_R', 18); },
    strike(P) { arm(P, 'R', 66, -10, 0, 12, -20); arm(P, 'L', 10, 16, 0, 60); add(P, 'chest', 26, 0, -20); add(P, 'head', -10, 0, 10); P[DZ] -= 0.1; P[DY] -= 0.12; lunge(P, 'R', 18); },
    dur: 0.46, hold: 0.35,
  },
  browse: {    // Just Looking: hands behind the back, an innocent look one way and the other
    wind(P) { arm(P, 'L', -28, 12, 0, 58); arm(P, 'R', -28, 12, 0, 58); add(P, 'chest', -6); add(P, 'head', -12, 0, 40); },
    strike(P) { arm(P, 'L', -34, 10, 0, 66); arm(P, 'R', -34, 10, 0, 66); add(P, 'chest', -8, 0, -6); add(P, 'head', -14, 0, -44); P[DZ] += 0.02; },
    dur: 0.8, hold: 0.8,
  },
  queuejump: { // Cut in Line: shoulder first through a gap that was not there
    wind(P) { arm(P, 'L', 30, 6, 0, 96); arm(P, 'R', 20, 6, 0, 100); add(P, 'chest', 20, 0, 50); add(P, 'head', -10, 0, -44); P[DZ] -= 0.18; add(P, 'thigh_L', -46); add(P, 'shin_L', 60); add(P, 'thigh_R', -20); add(P, 'shin_R', 60); },
    strike(P) { arm(P, 'L', 10, 16, 0, 60); arm(P, 'R', 10, 16, 0, 60); add(P, 'chest', 12, 0, -18); add(P, 'head', -6, 0, 12); P[DZ] -= 0.14; add(P, 'thigh_L', -30); add(P, 'shin_L', 56); add(P, 'thigh_R', -34); add(P, 'shin_R', 60); add(P, 'foot_L', -24); add(P, 'foot_R', -24); },
    dur: 0.44, hold: 0.75,
  },
  shoot: {     // draw and loose (the bow is in the left hand)
    wind(P) { arm(P, 'L', 86, 14, 0, 6); arm(P, 'R', 84, 6, 50, 126); add(P, 'chest', -2, 0, 40); add(P, 'spine', 0, 0, 14); add(P, 'head', 0, 0, -44); add(P, 'thigh_L', 0, 8); },
    strike(P) { arm(P, 'L', 88, 14, 0, 2); arm(P, 'R', 70, 40, 20, 150); add(P, 'chest', -6, 0, 50); add(P, 'spine', 0, 0, 14); add(P, 'head', -4, 0, -52); P[DY] += 0.03; },
    dur: 0.5, at: 0.5,
  },
  spray: {     // a wide sweep of the hand, cleaning the air
    wind(P) { arm(P, 'R', 90, 50, 0, 30); add(P, 'chest', 0, 0, -30); add(P, 'head', 0, 0, 20); },
    strike(P) { arm(P, 'R', 96, -26, 20, 16, 10); add(P, 'chest', 6, 0, 34); add(P, 'head', -6, 0, -22); P[DY] -= 0.05; },
    dur: 0.56,
  },
  bow: {       // roll out the welcome: a deep bow, one arm sweeping low
    wind(P) { arm(P, 'R', 120, 40, 0, 30); add(P, 'chest', -8); add(P, 'head', -8); },
    strike(P) { arm(P, 'R', 40, 30, 10, 10, 30); arm(P, 'L', -30, 20, 0, 70); add(P, 'chest', 40); add(P, 'spine', 20); add(P, 'head', -10); P[DZ] -= 0.1; P[DY] -= 0.06; add(P, 'thigh_L', -30); add(P, 'shin_L', 30); },
    dur: 0.7, hold: 0.8,
  },
  // ---- round 3: the auditor and the mender, one of their own for every skill. prop: a part of the model
  // (p_skill_<prop>) that is in the hand while the attack plays (until: the moment it is let go), hide: the weapon
  // slot it takes the place of.
  redpen: {    // the Red Pen: a flourish by the ear, then a long tick drawn at the target
    wind(P, k, x) { arm(P, 'R', 100, 36, -10, 126, -30 + Math.sin(x * 50) * 28); arm(P, 'L', 30, 10, 36, 96); add(P, 'chest', -8, 0, -24); add(P, 'head', 4, 0, 18); P[DZ] += 0.02; },
    strike(P) { arm(P, 'R', 98, -8, 12, 2, 34); arm(P, 'L', 4, 26, 20, 70); add(P, 'chest', 12, 0, 26); add(P, 'spine', 4, 0, 8); add(P, 'head', -6, 0, -20); P[DY] -= 0.12; lunge(P, 'L', 22); },
    dur: 0.5,
  },
  itemize: {   // Itemized Bill: the clipboard thrust out and the list unrolls off it, all the way to them
    wind(P) { arm(P, 'L', 40, 0, 50, 128); arm(P, 'R', 50, 10, 50, 110); add(P, 'chest', 14, 0, 12); add(P, 'head', 18); P[DZ] -= 0.06; add(P, 'thigh_L', -14); add(P, 'shin_L', 26); add(P, 'thigh_R', -14); add(P, 'shin_R', 26); },
    strike(P) { arm(P, 'L', 92, 0, 10, 10, 6); arm(P, 'R', 150, 40, 0, 30, -30); add(P, 'chest', 10, 0, -30); add(P, 'spine', 4, 0, -8); add(P, 'head', -12, 0, 26); P[DY] -= 0.16; lunge(P, 'L', 30); add(P, 'thigh_R', 12); },
    dur: 0.78, hold: 0.82, prop: 'bill',
  },
  recite: {    // Glazed Over: reads them the terms and conditions, the board up at the nose, the pen wagging
    wind(P) { arm(P, 'L', 50, 6, 30, 110); arm(P, 'R', 30, 20, 0, 100); add(P, 'chest', -4); add(P, 'head', 10); },
    strike(P, k, x) { const w = Math.sin(x * 34); arm(P, 'L', 86, 2, 34, 86, -20); arm(P, 'R', 70, 46 + w * 18, 0, 122, w * 34); add(P, 'chest', -12, 0, Math.sin(x * 17) * 7); add(P, 'spine', -5); add(P, 'head', -6, Math.sin(x * 17) * 9, 0); P[DZ] += 0.03; add(P, 'foot_L', -12); add(P, 'foot_R', -12); },
    dur: 0.95, hold: 0.86,
  },
  rubber: {    // Compound Interest: the big rubber stamp, from over the head down onto the clipboard
    wind(P) { arm(P, 'R', 172, 14, 0, 40, -30); arm(P, 'L', 44, 0, 36, 70); add(P, 'chest', -16, 0, -10); add(P, 'spine', -6); add(P, 'head', -10); P[DZ] += 0.05; add(P, 'foot_L', -16); add(P, 'foot_R', -16); },
    strike(P) { arm(P, 'R', 54, -16, 30, 46, 4); arm(P, 'L', 22, -6, 40, 30); add(P, 'chest', 26, 0, 8); add(P, 'spine', 10); add(P, 'head', 12); P[DZ] -= 0.16; P[DY] -= 0.05; add(P, 'thigh_L', -34); add(P, 'shin_L', 56); add(P, 'thigh_R', -34); add(P, 'shin_R', 56); },
    dur: 0.58, hold: 0.76, prop: 'stamp', hide: 'main_hand',
  },
  lob: {       // Lunchbox Toss: swung by its handle and let go
    wind(P) { arm(P, 'L', -58, 14, 0, 14); arm(P, 'R', 30, 16, 10, 70); add(P, 'chest', 12, 0, 28); add(P, 'spine', 4, 0, 8); add(P, 'head', 0, 0, -22); P[DZ] -= 0.08; add(P, 'thigh_R', -20); add(P, 'shin_R', 34); add(P, 'thigh_L', 10); },
    strike(P) { arm(P, 'L', 126, 8, 10, 6, -20); arm(P, 'R', -10, 22, 0, 50); add(P, 'chest', -8, 0, -28); add(P, 'head', -10, 0, 20); P[DY] -= 0.1; P[DZ] += 0.02; lunge(P, 'R', 20); add(P, 'foot_L', -12); },
    dur: 0.52, prop: 'lunchbox', hide: 'off_hand', until: 0.44,
  },
  serve: {     // Snack Break: a ladleful, flung from behind the shoulder
    wind(P) { arm(P, 'R', 152, 20, 0, 112, -40); arm(P, 'L', 70, 10, 20, 40); add(P, 'chest', -14, 0, -20); add(P, 'spine', -6); add(P, 'head', 6, 0, 14); P[DY] += 0.05; },
    strike(P) { arm(P, 'R', 106, 0, 10, 4, 40); arm(P, 'L', 10, 30, 0, 50); add(P, 'chest', 18, 0, 22); add(P, 'spine', 6, 0, 6); add(P, 'head', -10, 0, -16); P[DY] -= 0.14; P[DZ] += 0.02; lunge(P, 'L', 26); add(P, 'foot_R', -16); },
    dur: 0.54,
  },
  pour: {      // Sticky Floor: a jar of jam, upended on the floor in front
    wind(P) { arm(P, 'L', 124, 10, 20, 60); arm(P, 'R', 60, 20, 10, 60); add(P, 'chest', -10); add(P, 'head', -8); P[DZ] += 0.03; },
    strike(P, k, x) { arm(P, 'L', 76, -6, 30, 16, -112 + Math.sin(x * 40) * 9); arm(P, 'R', 50, 26, 0, 70); add(P, 'chest', 26); add(P, 'spine', 10); add(P, 'head', 8); P[DZ] -= 0.12; P[DY] -= 0.06; add(P, 'thigh_L', -30); add(P, 'shin_L', 48); add(P, 'thigh_R', -24); add(P, 'shin_R', 44); },
    dur: 0.84, hold: 0.84, prop: 'jar', hide: 'off_hand',
  },
  snack: {     // Quick Bite: out of the satchel and over the top
    wind(P) { arm(P, 'L', -6, 16, -30, 64, 20); add(P, 'chest', 6, 8, 16); add(P, 'head', 12, 0, -24); P[DZ] -= 0.04; },
    strike(P) { arm(P, 'L', 152, 16, 0, 20, -30); arm(P, 'R', 20, 20, 10, 60); add(P, 'chest', -10, 0, -18); add(P, 'head', -14, 0, 12); P[DZ] += 0.04; add(P, 'foot_L', -16); add(P, 'foot_R', -16); },
    dur: 0.52, at: 0.4, prop: 'snack', hide: 'off_hand', until: 0.56,
  },
  rise: {      // Second Shift: "up you get", from one knee: both hands haul them to their feet
    wind(P) { arm(P, 'R', 40, 10, 20, 20); arm(P, 'L', 40, 10, 20, 20); add(P, 'chest', 30); add(P, 'spine', 12); add(P, 'head', 6); P[DZ] -= 0.3; leg(P, 'L', 80, 8, 100, -10); leg(P, 'R', -10, 8, 104, 50); },
    strike(P) { arm(P, 'R', 58, 14, 30, 128, -30); arm(P, 'L', 58, 14, 30, 128, -30); add(P, 'chest', -20); add(P, 'spine', -10); add(P, 'head', -12); P[DZ] -= 0.04; P[DY] += 0.1; add(P, 'thigh_L', -24, 10); add(P, 'shin_L', 30); add(P, 'thigh_R', 10, 10); add(P, 'shin_R', 14); },
    dur: 0.8, hold: 0.8,
  },
  spritz: {    // Sanitize: the spray bottle at arm's length, squirted across
    wind(P) { arm(P, 'L', 60, 30, 0, 100); add(P, 'chest', -4, 0, 20); add(P, 'head', 0, 0, -12); },
    strike(P, k, x) { const sw = (x - 0.3) * 150, q = Math.abs(Math.sin(x * 30)); arm(P, 'L', 94 + q * 6, 26 - sw * 0.5, 0, 10 + q * 14, 10); arm(P, 'R', 20, 20, 10, 70); add(P, 'chest', 4, 0, 14 - sw * 0.4); add(P, 'head', -6, 0, -10 + sw * 0.3); P[DY] -= 0.05; lunge(P, 'R', 12); },
    dur: 0.84, hold: 0.86, prop: 'spray', hide: 'off_hand',
  },
  dishup: {    // Family Pack: the big box goes up and everyone gets some
    wind(P) { arm(P, 'L', 124, 20, 0, 100); arm(P, 'R', 124, 30, 0, 100); add(P, 'chest', 12); add(P, 'head', 8); P[DZ] -= 0.1; add(P, 'thigh_L', -24); add(P, 'shin_L', 42); add(P, 'thigh_R', -24); add(P, 'shin_R', 42); },
    strike(P) { arm(P, 'L', 170, 24, 0, 8, -20); arm(P, 'R', 168, 34, 0, 8, -20); add(P, 'chest', -18); add(P, 'head', -22); P[DZ] += 0.06; add(P, 'foot_L', -20); add(P, 'foot_R', -20); },
    dur: 0.66, hold: 0.78, prop: 'pack', hide: 'off_hand', until: 0.5,
  },
};
// Channelled casts: a held pose with a little life in it (t = seconds).
const CASTS = {
  channel(P, t) { arm(P, 'R', 74 + Math.sin(t * 5) * 4, 18, 6, 34); arm(P, 'L', 88 + Math.sin(t * 7) * 6, 24, 10, 22 + Math.sin(t * 9) * 8); add(P, 'chest', -4, 0, Math.sin(t * 5) * 5); add(P, 'head', -6); P[DZ] += Math.sin(t * 5) * 0.012; },
  bless(P, t) { arm(P, 'R', 152, 14, 0, 26 + Math.sin(t * 6) * 10, Math.sin(t * 6) * 20); arm(P, 'L', 64, 34, 0, 44); add(P, 'chest', -8, 0, Math.sin(t * 3) * 4); add(P, 'head', -14); P[DZ] += Math.sin(t * 6) * 0.015; },
  rally(P, t) { arm(P, 'R', 162, 10, 0, 16 + Math.sin(t * 8) * 6); add(P, 'chest', -10); add(P, 'head', -12); P[DZ] += Math.abs(Math.sin(t * 4)) * 0.02; },
  write(P, t) { arm(P, 'L', 52, 2, 40, 92); arm(P, 'R', 44 + Math.sin(t * 23) * 5, 2, 62, 100 + Math.sin(t * 19) * 12, Math.sin(t * 23) * 22); add(P, 'chest', 12, 0, Math.sin(t * 6) * 3); add(P, 'spine', 4); add(P, 'head', 26, 0, 6 + Math.sin(t * 11.5) * 5); P[DZ] -= 0.03; add(P, 'thigh_L', -8); add(P, 'shin_L', 14); add(P, 'thigh_R', -8); add(P, 'shin_R', 14); },
  horn(P, t) { arm(P, 'R', 74, 22, 34, 118); arm(P, 'L', 40 + Math.sin(t * 6) * 10, 50, 0, 40); add(P, 'chest', -6 + Math.sin(t * 6) * 3); add(P, 'head', -4); P[DZ] += Math.abs(Math.sin(t * 6)) * 0.02; },
  hands(P, t) { arm(P, 'R', 78, 16, 10, 28 + Math.sin(t * 7) * 6); arm(P, 'L', 78, 16, 10, 28 + Math.cos(t * 7) * 6); add(P, 'chest', -4); P[DZ] += Math.sin(t * 5) * 0.012; },
  // ---- round 2
  heave(P, t) { arm(P, 'R', 150 + Math.sin(t * 5) * 6, 14, 0, 70); arm(P, 'L', 150 + Math.sin(t * 5) * 6, 14, 0, 70); add(P, 'chest', -14 + Math.sin(t * 5) * 3); add(P, 'head', 8); P[DY] += 0.04; P[DZ] -= 0.04 + Math.sin(t * 5) * 0.012; add(P, 'thigh_L', -12); add(P, 'shin_L', 22); add(P, 'thigh_R', -12); add(P, 'shin_R', 22); },
  whistle(P, t) { arm(P, 'R', 84, 30, 62, 146); arm(P, 'L', 20 + Math.sin(t * 3) * 6, 30, 0, 40); add(P, 'chest', -8 + Math.sin(t * 8) * 2); add(P, 'head', -10, 0, Math.sin(t * 2) * 14); },
  revive(P, t) { arm(P, 'R', 60 + Math.sin(t * 2.4) * 30, 16, 20, 30); arm(P, 'L', 60 - Math.sin(t * 2.4) * 30, 16, 20, 30); add(P, 'chest', 30); add(P, 'spine', 12); add(P, 'head', 4); P[DZ] -= 0.34; leg(P, 'L', 80, 8, 100, -10); leg(P, 'R', -10, 8, 104, 50); },
  feast(P, t) { const k = Math.abs(Math.sin(t * 3)); arm(P, 'R', 110 + k * 50, 40, 0, 30); arm(P, 'L', 110 + k * 50, 40, 0, 30); add(P, 'chest', -10 - k * 6); add(P, 'head', -12 - k * 8); P[DZ] += k * 0.03; },
  strum(P, t) { arm(P, 'R', 46, 22, 0, 60); arm(P, 'L', 30 + Math.sin(t * 16) * 5, -8, 50, 86 + Math.sin(t * 16) * 12, Math.sin(t * 16) * 20); add(P, 'chest', -4, 0, Math.sin(t * 4) * 8); add(P, 'head', -6, Math.sin(t * 4) * 6); P[DZ] += Math.abs(Math.sin(t * 4)) * 0.02; },
  drum(P, t) { arm(P, 'R', 50, 16, 20, 80); arm(P, 'L', 60 + Math.abs(Math.sin(t * 10)) * 26, 10, 40, 70, Math.sin(t * 10) * 30); add(P, 'chest', -2 + Math.abs(Math.sin(t * 10)) * 3); add(P, 'head', -4, 0, Math.sin(t * 5) * 8); P[DZ] += Math.abs(Math.sin(t * 5)) * 0.02; },
  // ---- round 3 (the auditor and the mender)
  review(P, t) { const a = t * 8; arm(P, 'R', 166 + Math.sin(a) * 10, 14 + Math.cos(a) * 13, 0, 14, Math.sin(a) * 22); arm(P, 'L', 62, 0, 44, 98); add(P, 'chest', -8, 0, Math.sin(t * 2.2) * 10); add(P, 'head', -16, 0, Math.sin(t * 2.2) * 22); P[DZ] += Math.abs(Math.sin(t * 4)) * 0.02; },   // Quarterly Review: the pen circles overhead, calling the meeting
  stir(P, t) { const a = t * 6.5; arm(P, 'R', 150 + Math.sin(a) * 12, 16 + Math.cos(a) * 16, 0, 30 + Math.cos(a) * 10, Math.sin(a) * 26); arm(P, 'L', 58, 10, 40, 86, -70); add(P, 'chest', -8, 0, Math.sin(a) * 6); add(P, 'head', -14, 0, Math.sin(a) * 5); P[DX] += Math.sin(a) * 0.02; P[DZ] += Math.sin(a * 2) * 0.012; },   // Snack Break: the ladle stirs the air overhead, a plate held ready
  potluck(P, t) { const k = Math.abs(Math.sin(t * 3)); arm(P, 'L', 168, 6, 0, 12 + k * 10, -10); arm(P, 'R', 96, 40 + Math.sin(t * 6) * 16, 0, 70 + Math.sin(t * 6) * 20, Math.sin(t * 6) * 30); add(P, 'chest', -8 - k * 4, 0, Math.sin(t * 3) * 8); add(P, 'head', -14 - k * 6); P[DZ] += k * 0.04; },
  gather(P, t) { arm(P, 'R', 96, 34 - Math.sin(t * 4) * 20, 0, 40 + Math.sin(t * 4) * 20, -30); arm(P, 'L', 96, 34 + Math.sin(t * 4) * 20, 0, 40 - Math.sin(t * 4) * 20, -30); add(P, 'chest', -6, 0, Math.sin(t * 4) * 6); add(P, 'head', -10); P[DZ] += Math.sin(t * 8) * 0.012; },
};
// Which attack a class skill plays when it goes off (classes.js ids), and how its cast is channelled.
const ABILITY = {
  guest_list: 'bash', override: 'ward',
  // bouncer
  shield_bash: 'bash', velvet_rope: 'lasso', not_on_the_list: 'objection', escort_out: 'shove', bum_rush: 'charge', hold_the_line: 'roar',
  // butcher
  prime_cut: 'cleave', hamstring_hook: 'sweep', tenderize: 'pound', grind: 'spin', rush_the_counter: 'charge', overtime_frenzy: 'roar',
  // shift lead
  lead_by_example: 'slam', write_up: 'stamp', chant_pep_talk: 'wave', pep_rally: 'scatter', chant_safety_first: 'ward', mandatory_meeting: 'objection',
  // shoplifter
  backstab: 'stab', five_finger_discount: 'snatch', sucker_punch: 'uppercut', expired_goods: 'toss', dodge_the_clerk: 'dodge', lost_in_the_crowd: 'vanish',
  express_jab: 'quickjab', sweet_dreams: 'sandbag', just_looking: 'browse', cut_in_line: 'queuejump',
  // stocker
  case_throw: 'heave', wet_floor: 'toss', back_stock: 'squeeze', crate_turret: 'plant', pallet_drop: 'slam', restock: 'scatter',
  // hexer
  final_notice: 'jab', late_fee: 'curse', shrinkflation: 'squeeze', fine_print: 'point', return_policy: 'ward', price_gouge: 'slam',
  // auditor
  itemized_bill: 'itemize', glazed_over: 'recite', compound_interest: 'rubber', objection: 'objection', paper_trail: 'scatter', quarterly_review: 'present',
  // mender
  snack_break: 'serve', sticky_floor: 'pour', quick_bite: 'snack', slow_cooker: 'serve', second_shift: 'rise', welcome_back: 'rise', sanitize: 'spritz', family_pack: 'dishup',
  // greeter
  have_a_nice_day: 'wave', song_free_samples: 'horn', welcome_mat: 'bow', song_express_lane: 'point', hold_music: 'ward', store_credit: 'scatter',
  // wrangler
  call_the_cart: 'whistle', lasso: 'lasso', oil_the_wheels: 'toss', sic_em: 'objection', buddy_system: 'wave', cart_frenzy: 'roar',
};
const CASTING = {
  pep_rally: 'rally', case_throw: 'heave', final_notice: 'channel', itemized_bill: 'write', quarterly_review: 'review', snack_break: 'stir',
  second_shift: 'revive', welcome_back: 'revive', family_pack: 'potluck', call_the_cart: 'whistle', oil_the_wheels: 'hands',
};
// A cast that holds a skill prop while it is channelled (same fields as an attack's prop / hide).
const CAST_PROP = { potluck: { prop: 'pack', hide: 'off_hand' } };

// ---------------------------------------------------------------- gear: what an equip map looks like
// Per class: which hand (or mount) shows each weapon slot, and which weapon type is the class's signature piece
// for it (a part of the hero model, p_prop_<slot>); any other type comes from the kit as a plain weapon.
const GEAR = {
  bouncer: { main_hand: { hand: 'R', sig: 'mace' }, off_hand: { hand: 'L', sig: 'shield' } },
  butcher: { main_hand: { hand: 'R', sig: 'great_weapon' } },
  shift_lead: { main_hand: { hand: 'R', sig: 'mace' }, off_hand: { hand: 'L', sig: 'shield' } },
  shoplifter: { main_hand: { hand: 'R', sig: 'dagger' }, off_hand: { hand: 'L', sig: 'dagger' } },
  stocker: { main_hand: { hand: 'R', sig: 'dagger' }, ranged: { hand: 'L', sig: 'thrown' } },
  greeter: { instrument: { hand: 'R', sig: 'horn' }, main_hand: { mount: 'hip', plain: 'dagger' } },
  mender: { main_hand: { hand: 'R', sig: 'mace' }, off_hand: { hand: 'L', plain: 'relic' } },
  wrangler: { main_hand: { hand: 'R', sig: 'great_weapon' }, ranged: { mount: 'back', plain: 'bow' } },
  hexer: { main_hand: { hand: 'R', sig: 'staff' }, off_hand: { hand: 'L', plain: 'tome' } },
  auditor: { main_hand: { hand: 'R', sig: 'wand' }, off_hand: { hand: 'L', sig: 'tome' } },
};
const WORN = ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet', 'neck', 'ring_1', 'ring_2', 'trinket'];
const PART_OF = { main_hand: 'p_prop_main', off_hand: 'p_prop_off', ranged: 'p_prop_ranged', instrument: 'p_prop_instrument' };
// The plate classes are their shoulders: with nothing equipped there they still wear the class's own plates (plain
// and worn, like any empty slot); a piece in the slot brightens them and colours the rims.
const OWN_SHOULDERS = new Set(['bouncer', 'butcher', 'shift_lead']);
const TWO_HANDED = new Set(['great_weapon', 'staff', 'bow']);
// How a hand holds a plain kit weapon, and the attack / cast that goes with it when it differs from the class's own.
// (great_weapon has no entry: the butcher shoulders it and the wrangler leans on it, so the class's own hold stays.)
const KIT_HOLD = { staff: 'staff', shield: 'shield', horn: 'megaphone', sword: 'weapon', mace: 'weapon', dagger: 'dagger', wand: 'wand', tome: 'clipboard', relic: 'lantern', bow: 'bow', thrown: 'weapon', lute: 'lute', drum: 'megaphone' };
const KIT_ATTACK = { bow: 'shoot' };
const KIT_CAST = { lute: 'strum', drum: 'drum' };
// Where a weapon that is not in a hand hangs: bone, position (m, at scale 1, from the bone), attitude (degrees, X Y Z).
const MOUNT = {
  hip: { bone: 'hips', pos: [0.235, 0.02, 0.0], rot: [-168, 0, 6],       // grip up at the belt, the blade down along the thigh
    by: { mace: { pos: [0.245, 0.02, -0.44], rot: [-10, 0, 6] } } },      // a mace hangs by its head from a belt loop, the haft down
  back: { bone: 'chest', pos: [-0.02, 0.24, 0.0], rot: [0, 40, 90],      // flat across the back, clear of the coat, its top below a hat brim
    by: { thrown: { bone: 'hips', pos: [0.245, -0.03, -0.02], rot: [-168, 0, 8] } } },      // small things hang at the belt, where they show from the front
};
const REGIONS = ['none', 'chest', 'legs', 'feet', 'hands', 'waist', 'head', 'shoulders', 'main_hand', 'off_hand', 'ranged', 'instrument', 'glow'];      // glow: no slot, the parts of a model that shine (charlib.py economise)
const GLOW = 12;
const SLOT_REGION = Object.fromEntries(REGIONS.map((r, i) => [r, i]));
// What a slot looks like by the rarity of what is in it: [base brightness, base saturation, trim colour (null = as
// painted), how much of the trim it takes, glow]. An empty slot is plain, worn cloth.
// Round 3: an empty slot is only a little duller than a common one (a new hero keeps its class colours), and the
// trim (now wide bands on the models) is brighter and lit from uncommon up, so the rarities read at the default zoom.
const LOOK = {
  empty: [0.93, 0.86, null, 0, 0],
  poor: [0.9, 0.72, 0x8d8d92, 0.8, 0],
  common: [1, 1, null, 0, 0],
  uncommon: [1.03, 1.08, 0x35e04a, 1, 0.15],   // still legible at the dimmest point of the glow pulse
  rare: [1.05, 1.12, 0x3d8cff, 1, 0.3],
  epic: [1.07, 1.18, 0xb858ff, 1, 0.5],
  legendary: [1.1, 1.22, 0xff8a1a, 1, 0.85],
  masterwork: [1.1, 1.2, 0xffd83a, 1, 0.6],
};
const _c = new THREE.Color();

// ---------------------------------------------------------------- materials: a rim light, and the gear styling
// Every character material gets (a) a soft rim that lifts the silhouette off the ground under the high camera and
// (b) the gear style: geometry carries its gear slot in uv.x and "is trim" in uv.y (charlib.py); per material two
// small uniform arrays say how each slot is drawn. Shared materials (staff, customers) use the neutral defaults.
const NEUTRAL = { a: { value: REGIONS.map(() => new THREE.Vector4(1, 1, 1, 0)) }, b: { value: REGIONS.map((r, i) => new THREE.Vector4(1, 1, i === GLOW ? 1 : 0, 0)) } };
// Characters wear the shared surfaces (js/surfaces.js), projected from the rest pose so nothing swims when a limb
// bends. Tiles are made for walls: a hero is 110 px tall, so each surface gets its own scale (tiles per metre
// multiplied: under 1 = coarser), bump strength and share of the tile's colour here; the slow drift of tone across a wall would crawl over someone who walks, so it is off,
// and what shows where a tile wears through is a darker metal, not rust.
const WEAR = { cloth: [1.7, 0.45, 0.5], leather: [1.5, 0.55, 0.45], skin: [1, 0.35, 0.6], fur: [1.3, 0.6, 0.6], iron: [1.1, 0.7, 0.8], brass: [1.1, 0.7, 0.8] };
function wearSurface(sh, name) {
  if (!applySurface(sh, name, true)) return;
  const [k, bump, col] = WEAR[name.replace(/^srfw_/, '')] || [1, 1, 1], a = sh.uniforms.uSrfA.value, b = sh.uniforms.uSrfB.value;
  sh.uniforms.uSrfA = { value: new THREE.Vector4(a.x, a.y * k, a.z * k, a.w * bump) };
  sh.uniforms.uSrfB = { value: new THREE.Vector4(0, b.y, 0.6, b.y) };
  sh.uniforms.uSrfU = { value: new THREE.Color('#54443a') };
  sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb = mix(diffuseColor.rgb * srfCol.rgb', `srfCol = mix( vec4( 1.0, 1.0, 1.0, 0.0 ), srfCol, ${col.toFixed(2)} ); diffuseColor.rgb = mix(diffuseColor.rgb * srfCol.rgb`);
}
const gearU = new WeakMap();      // material -> { a: { value: [vec4 trim rgb + mix] }, b: { value: [vec4 brightness, saturation, glow, 0] } }
const rimmed = new WeakSet();
function onCompile(sh) {
  const u = gearU.get(this) || NEUTRAL;
  sh.uniforms.uGearA = u.a; sh.uniforms.uGearB = u.b;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    uniform vec4 uGearA[ ${REGIONS.length} ]; uniform vec4 uGearB[ ${REGIONS.length} ]; varying vec3 vGearGlow;`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    vGearGlow = vec3( 0.0 );
    #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    { int gi = int( clamp( floor( uv.x * 16.0 ), 0.0, ${REGIONS.length - 1}.0 ) );
      vec4 ga = uGearA[ gi ]; vec4 gb = uGearB[ gi ];
      float gl = dot( vColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      if ( gb.w != 0.0 ) vColor.rgb = max( vec3( 0.0 ), mix( vec3( dot( vColor.rgb, vec3( 0.3333 ) ) ), vColor.rgb, cos( gb.w ) ) + cross( vec3( 0.57735 ), vColor.rgb ) * sin( gb.w ) );      // dyed cloth (townsfolk)
      vColor.rgb = max( vec3( 0.0 ), mix( vec3( gl ), vColor.rgb, gb.y ) * gb.x );
      float gt = step( uv.y, 0.5 ) * ga.a;      // trim: v = 0.75 in Blender, 0.25 here (glTF flips v)
      vColor.rgb = mix( vColor.rgb, ga.rgb * clamp( gl * 2.0 + 0.45, 0.58, 1.2 ), gt );
      vGearGlow = gi == ${GLOW} ? vColor.rgb * gb.z : ga.rgb * ( gt * gb.z ); }
    #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vGearGlow;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 rimV = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
        float rimF = pow( 1.0 - clamp( dot( normal, rimV ), 0.0, 1.0 ), 2.6 ) * ( 0.3 + 0.7 * clamp( normal.y * 0.6 + 0.5, 0.0, 1.0 ) );
        totalEmissiveRadiance += ( diffuseColor.rgb * 0.6 + vec3( 0.05, 0.06, 0.08 ) ) * rimF * ( 0.8 - 0.5 * metalnessFactor ) + vGearGlow
          + diffuseColor.rgb * vec3( 0.085, 0.075, 0.065 ); }      // a little warm fill: in tree shade or a dark cellar a character keeps its own colours`);
  // skin: light goes a little way in and comes out red, so the shadow side stays warm and the cheeks and ears glow
  if (/skin$/.test(this.name)) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.12, 0.045, 0.025 ) * ( 0.6 + 0.8 * pow( 1.0 - clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ), 1.5 ) );`);
  wearSurface(sh, this.name);
}
function rim(mat) {
  if (rimmed.has(mat) || !mat.isMeshStandardMaterial) return mat;
  rimmed.add(mat);
  mat.onBeforeCompile = onCompile;
  mat.customProgramCacheKey = () => 'aotd-char-rim7' + surfaceKey(mat.name, true) + '|' + mat.name;
  return mat;
}
// A material of its own for one character (so it can carry that character's gear style, skin tint, stealth fade).
function ownMat(mat, uni) {
  const c = mat.clone();
  gearU.set(c, uni);
  return rim(c);
}
// A see-through part with two sides (wings) is drawn back faces first, then front faces. Left to itself three does that by
// changing the material twice for every draw, and works the whole shader choice out again each time; two meshes with a
// material each draw the very same thing for nothing.
const halves = new WeakMap();
function twoSided(inst, c) {
  const list = [];
  inst.traverse(m => { if (m.isMesh && m.material.transparent && m.material.side === THREE.DoubleSide && !m.material.forceSinglePass) list.push(m); });
  for (const m of list) {
    const mat = m.material;
    if (!halves.has(mat)) halves.set(mat, [THREE.BackSide, THREE.FrontSide].map(side => { const h = mat.clone(); if (gearU.has(mat)) gearU.set(h, gearU.get(mat)); rim(h); h.side = side; h.shadowSide = THREE.DoubleSide; return h; }));
    const [back, front] = halves.get(mat), f = m.clone(false);
    m.material = back; f.material = front; f.castShadow = false; m.parent.add(f);
    if (m.isSkinnedMesh && m.boundingSphere) f.boundingSphere = m.boundingSphere;
    for (const p of Object.values(c.parts)) if (p.includes(m)) p.push(f);
    for (const p of [c.glow]) if (p.includes(mat)) p.push(back, front);
  }
}
const newUni = () => ({ a: { value: REGIONS.map(() => new THREE.Vector4(1, 1, 1, 0)) }, b: { value: REGIONS.map((r, i) => new THREE.Vector4(1, 1, i === GLOW ? 1 : 0, 0)) } });
function styleSlot(uni, region, rarity) {
  const L = LOOK[rarity] || LOOK.common, a = uni.a.value[region], b = uni.b.value[region];
  if (L[2] != null) { _c.setHex(L[2]); a.set(_c.r, _c.g, _c.b, L[3]); } else a.set(1, 1, 1, 0);
  b.set(L[0], L[1], L[4], 0);
}
// Townsfolk: one model, many wardrobes. An outfit (js/townsfolk.js) turns the hue of what is worn on the chest and legs
// and of the headgear (cloth), and lightens, darkens or greys the hair. Walkers bring their own; somebody who stands
// about gets one by where they stand (so the woman by the well keeps her dress), or the next that nobody like them wears.
const CLOTHES = [[0, 1, 1], [-68, 0.8, 0.9], [142, 0.78, 0.95], [172, 0.72, 1.05], [84, 0.62, 0.8], [-30, 0.45, 1.2], [112, 0.85, 1.05], [-110, 0.7, 0.85], [40, 0.75, 0.7], [205, 0.9, 1.1], [20, 0.12, 1.25], [160, 0.3, 0.55]];      // [hue turn (degrees), saturation, brightness]
const HATS = [[0, 1, 1], [170, 0.66, 0.86], [-140, 0.66, 0.86], [40, 0.66, 0.86], [100, 0.7, 0.9], [-60, 0.6, 1.05], [0, 0.1, 1.2], [200, 0.3, 0.6]];
const HAIR = [[1, 1], [1.9, 1.1], [0.5, 0.8], [2.4, 0.1], [1.2, 1.5], [0.75, 0.9]];      // [brightness, saturation]
const DYED = new Set(['customer_villager', 'customer_adventurer']), lots = new Map();
function dyeLot(mat, n) {
  const fur = /fur$/.test(mat.name), o = outfit(n), id = fur ? 'h' + o.hair : `c${o.clothes}.${o.hat}`;
  if (id === 'h0' || id === 'c0.0' || !(fur || /cloth$/.test(mat.name))) return mat;
  const key = mat.uuid + id;
  if (!lots.has(key)) {
    const uni = newUni(), set = (k, [h, s, b]) => uni.b.value[k].set(b, s, 0, h * D2R);
    REGIONS.forEach((r, k) => { if (fur) uni.b.value[k].set(...HAIR[o.hair], 0, 0); else if (r === 'chest' || r === 'legs') set(k, CLOTHES[o.clothes]); else if (r === 'head') set(k, HATS[o.hat]); });
    lots.set(key, ownMat(mat, uni));
  }
  return lots.get(key);
}
// The one material of a character's simpler figure (js/simple.js): what sort of stuff a corner is made of comes with the corner
// (`stuff`: roughness, metal, skin), and there are two slots more than REGIONS: 13 the hair and 14 what is never dyed, of
// townsfolk. No tiles: at the size it is seen they average out to the paint.
function onSimple(sh) {
  onCompile.call(this, sh);
  sh.uniforms.uSkin = this.userData.skin;
  sh.vertexShader = sh.vertexShader.replaceAll(`[ ${REGIONS.length} ]`, `[ ${REGIONS.length + 2} ]`).replace(`${REGIONS.length - 1}.0 ) );`, `${REGIONS.length + 1}.0 ) );`)
    .replace('varying vec3 vGearGlow;', 'varying vec3 vGearGlow; attribute vec4 stuff; varying vec3 vStuff; uniform vec3 uSkin;')
    .replace('vGearGlow = vec3( 0.0 );', 'vGearGlow = vec3( 0.0 ); vStuff = stuff.xyz; vColor.rgb *= mix( vec3( 1.0 ), uSkin, stuff.z );');
  sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vGearGlow;', 'varying vec3 vGearGlow; varying vec3 vStuff;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStuff.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.y;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.12, 0.045, 0.025 ) * vStuff.z * ( 0.6 + 0.8 * pow( 1.0 - clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ), 1.5 ) );`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * irradiance * RECIPROCAL_PI * metalnessFactor * 0.85;');      // (surfaces.js `hollow`)
}
export function simpleMat(c, skin) {
  const own = c.unis[0] || newUni(), spare = () => new THREE.Vector4(1, 1, 0, 0), uni = { a: { value: [...own.a.value, new THREE.Vector4(1, 1, 1, 0), new THREE.Vector4(1, 1, 1, 0)] }, b: { value: [...own.b.value, spare(), spare()] } };      // a hero's own slots: dress() and the glow pulse write into them
  const m = new THREE.MeshStandardMaterial({ name: 'simple', vertexColors: true });
  m.userData.skin = { value: skin || new THREE.Color('#ffffff') }; gearU.set(m, uni); rimmed.add(m);
  m.onBeforeCompile = onSimple; m.customProgramCacheKey = () => 'aotd-char-simple1';
  if (c.dyed) { let was = -1; m.userData.dye = n => { if (n === was) return; was = n; const o = n == null ? { clothes: 0, hat: 0, hair: 0 } : outfit(n), b = uni.b.value, set = (r, [h, s, l]) => b[SLOT_REGION[r]].set(l, s, 0, h * D2R); set('chest', CLOTHES[o.clothes]); set('legs', CLOTHES[o.clothes]); set('head', HATS[o.hat]); b[13].set(...HAIR[o.hair], 0, 0); }; }
  return m;
}
const skinOf = tint => new THREE.Color(tint || '#e0b080').lerp(new THREE.Color('#ffffff'), 0.22);

// ---------------------------------------------------------------- life: what a body does by itself (art pass 2)
// Kept apart from the poses above: small layers added to P. k = how much (0..1), x = how far through (0..1).
// WEIGHT: how heavy somebody moves (1 = average): a big one bobs less often but deeper and leans later.
const WEIGHT = { hero_bouncer: 1.5, hero_butcher: 1.55, hero_shift_lead: 1.25, hero_shoplifter: 0.6, hero_hexer: 0.85, hero_auditor: 0.9, hero_mender: 1.05, hero_greeter: 0.85, staff_guard: 1.3, customer_adventurer: 1.2 };
const FIDGET = {
  roll: { dur: 2.2, f(P, k, x) { const a = Math.sin(x * Math.PI * 2); add(P, 'head', 8 * k, 16 * a * k, 10 * a * k); add(P, 'chest', -5 * k, -4 * a * k); add(P, 'upperarm_L', 0, -5 * k); add(P, 'upperarm_R', 0, 5 * k); } },       // rolls the neck
  heft: { dur: 1.5, f(P, k, x) { const b = Math.sin(x * Math.PI * 3) * k; add(P, 'upperarm_R', -9 * b); add(P, 'forearm_R', -7 * b); add(P, 'chest', -2 * b); add(P, 'head', 0, 0, -14 * k); P[DZ] -= 0.012 * k * Math.abs(b); } },        // bounces the weapon in the grip and looks at it
  study: { dur: 2.6, f(P, k) { add(P, 'head', 12 * k, 0, -20 * k); add(P, 'neck', 4 * k); add(P, 'forearm_R', -14 * k); add(P, 'chest', 3 * k, 0, -6 * k); } },                       // reads what the staff says
  glance: { dur: 1.7, f(P, k, x) { const s = x < 0.5 ? 1 : -1, q = Math.min(1, Math.abs(Math.sin(x * Math.PI * 2)) * 2.2); add(P, 'head', -2 * k, 0, 48 * s * q * k); add(P, 'chest', 5 * k, 0, 12 * s * q * k); P[DZ] -= 0.02 * k; } },   // over one shoulder, then the other
  tick: { dur: 2.0, f(P, k, x) { add(P, 'head', 13 * k); add(P, 'forearm_R', Math.sin(x * 44) * 7 * k); add(P, 'hand_R', Math.sin(x * 44 + 1) * 14 * k); add(P, 'upperarm_R', -8 * k, 0, 16 * k); add(P, 'forearm_L', -10 * k); } },      // writes somebody up
  wave: { dur: 1.9, f(P, k, x) { const w = Math.sin(x * 30); add(P, 'upperarm_L', -112 * k, 24 * k); add(P, 'forearm_L', (34 + 16 * w) * k, 0, 16 * w * k); add(P, 'head', -5 * k, -6 * k); add(P, 'chest', -3 * k, 4 * k); P[DZ] += 0.008 * k * Math.abs(w); } },
  stretch: { dur: 2.2, f(P, k) { add(P, 'chest', -13 * k); add(P, 'spine', -6 * k); add(P, 'head', -7 * k); add(P, 'upperarm_L', 22 * k, -16 * k); add(P, 'upperarm_R', 10 * k, 12 * k); add(P, 'forearm_L', -24 * k); } },                // a hand to the small of the back
  shrug: { dur: 1.3, f(P, k) { add(P, 'chest', -3 * k); add(P, 'head', 5 * k, 10 * k); add(P, 'upperarm_L', -8 * k, -18 * k); add(P, 'upperarm_R', -4 * k, 12 * k); add(P, 'forearm_L', -26 * k, 0, -20 * k); P[DZ] += 0.006 * k; } },
};
const FIDGETS = {
  hero_bouncer: ['roll', 'heft'], hero_butcher: ['heft', 'roll'], hero_shift_lead: ['glance', 'heft'], hero_shoplifter: ['glance', 'glance', 'shrug'], hero_stocker: ['stretch', 'heft'],
  hero_hexer: ['study', 'roll'], hero_auditor: ['tick', 'tick', 'glance'], hero_mender: ['heft', 'stretch'], hero_greeter: ['wave', 'shrug'], hero_wrangler: ['study', 'stretch'],
  staff_guard: ['roll', 'glance'], staff_janitor: ['stretch'], customer_villager: ['shrug', 'wave'], customer_adventurer: ['stretch', 'roll'], customer_disguised: ['glance'],
};
// Emotes (js/commands.js): what a body does when its player types /wave, /dance ... f gets a copy of the pose and the
// seconds it has run; free: with empty hands; hold: until it moves, else dur seconds. Moving, a blow, a cast or a fall ends one.
const legsDown = (P, down, h) => { P[DZ] -= down * h; };
const EMOTES = {
  wave: { free: true, dur: 2.4, f(P, t) { const w = Math.sin(t * 11); arm(P, 'L', 158, 22 + 12 * w, 0, 26 + 22 * w); add(P, 'head', -4, -6); add(P, 'chest', -4, 4); } },
  bow: { free: true, dur: 2.2, f(P, t) { const k = sstep(0.1, 0.7, t) * (1 - sstep(1.5, 2.1, t)); arm(P, 'L', 34, -6, 40, 84); add(P, 'hips', 16 * k); add(P, 'spine', 22 * k); add(P, 'chest', 24 * k); add(P, 'head', 14 * k); add(P, 'thigh_L', -16 * k); add(P, 'thigh_R', -16 * k); P[DY] += 0.1 * k; } },
  salute: { free: true, dur: 2.2, f(P) { arm(P, 'L', 104, 44, 26, 136, -12); add(P, 'chest', -7); add(P, 'head', -3); leg(P, 'L', 0, 0, 0); leg(P, 'R', 0, 0, 0); } },
  dance: { free: true, dur: 9, f(P, t, h) { const b = t * 7.4, s = Math.sin(b / 2), u = Math.abs(Math.sin(b / 2)); arm(P, 'L', 96 + 42 * s, 26, 0, 74 + 20 * s); arm(P, 'R', 96 - 42 * s, 26, 0, 74 - 20 * s); add(P, 'hips', 0, 9 * s, 20 * s); add(P, 'spine', 0, -8 * s, -12 * s); add(P, 'chest', 0, -6 * s, -14 * s); add(P, 'head', 6 * Math.cos(b), 8 * s);
    const k = 14 + 14 * u; add(P, 'thigh_L', -k - 14 * Math.max(0, s), -5); add(P, 'shin_L', 2 * k + 22 * Math.max(0, s)); add(P, 'foot_L', -k); add(P, 'thigh_R', -k - 14 * Math.max(0, -s), 5); add(P, 'shin_R', 2 * k + 22 * Math.max(0, -s)); add(P, 'foot_R', -k); legsDown(P, 0.02 + 0.07 * u, h); P[DX] += 0.07 * s; } },
  cheer: { free: true, dur: 2.6, f(P, t, h) { const j = Math.abs(Math.sin(t * 6)); arm(P, 'L', 164, 26, 0, 14 + 26 * j); arm(P, 'R', 164, 26, 0, 14 + 26 * j); add(P, 'chest', -9); add(P, 'head', -14); add(P, 'foot_L', 24 * j); add(P, 'foot_R', 24 * j); P[DZ] += 0.09 * j * h; } },
  clap: { free: true, dur: 2.6, f(P, t) { const c = 0.5 + 0.5 * Math.sin(t * 17); arm(P, 'L', 58, -2 + 20 * c, 34, 62); arm(P, 'R', 58, -2 + 20 * c, 34, 62); add(P, 'head', -3, 0, 5 * Math.sin(t * 3)); } },
  laugh: { free: true, dur: 2.8, f(P, t) { const j = Math.sin(t * 19); arm(P, 'L', 30, -4, 44, 92); arm(P, 'R', 30, -4, 44, 92); add(P, 'spine', -5 + 2 * j); add(P, 'chest', -10 + 4 * j); add(P, 'head', -16 + 4 * j); P[DZ] += 0.006 * j; } },
  cry: { free: true, dur: 3.4, f(P, t) { const j = Math.sin(t * 9); arm(P, 'L', 92, -4, 40, 134); arm(P, 'R', 92, -4, 40, 134); add(P, 'spine', 10 + j); add(P, 'chest', 16 + 3 * j); add(P, 'head', 26 + 3 * j, 0, 6 * Math.sin(t * 2.4)); } },
  point: { free: true, dur: 2.0, f(P) { arm(P, 'L', 90, 2, 0, 2); add(P, 'chest', 2, 0, -12); add(P, 'head', -3, 0, 10); } },
  yes: { dur: 1.7, f(P, t) { add(P, 'head', 7 + 17 * Math.sin(t * 9)); add(P, 'neck', 5 * Math.sin(t * 9)); } },
  no: { dur: 1.9, f(P, t) { add(P, 'head', 2, 0, 32 * Math.sin(t * 8.5)); add(P, 'chest', 0, 0, 4 * Math.sin(t * 8.5)); } },
  shrug: { free: true, dur: 1.7, f(P, t) { const k = sstep(0, 0.25, t); arm(P, 'L', 22, 26, -46, 88, -40); arm(P, 'R', 22, 26, -46, 88, -40); add(P, 'chest', -4 * k); add(P, 'head', 4, 14 * k); P[DZ] += 0.012 * k; } },
  flex: { free: true, dur: 3.0, f(P, t) { const p = 6 * Math.sin(t * 6); arm(P, 'L', 88, 82, 0, 116 + p); arm(P, 'R', 88, 82, 0, 116 + p); add(P, 'chest', -10, 0, 12 * Math.sin(t * 1.9)); add(P, 'head', -4, 0, 28 * Math.sin(t * 1.9)); leg(P, 'L', 4, 12, 6); leg(P, 'R', 4, 12, 6); } },
  stretch: { free: true, dur: 3.0, f(P, t) { const k = Math.sin(Math.PI * Math.min(1, t / 3)); arm(P, 'L', 172, 12, 0, 20 * (1 - k)); arm(P, 'R', 172, 12, 0, 20 * (1 - k)); add(P, 'chest', -16 * k, 6 * Math.sin(t * 2)); add(P, 'head', -14 * k); add(P, 'foot_L', 14 * k); add(P, 'foot_R', 14 * k); P[DZ] += 0.03 * k; } },
  sit: { free: true, hold: true, f(P, t, h) { leg(P, 'L', 128, 10, 104, 14); leg(P, 'R', 128, 10, 104, 14); arm(P, 'L', 58, 2, 14, 34); arm(P, 'R', 58, 2, 14, 34); add(P, 'hips', 6); add(P, 'spine', 12); add(P, 'chest', 10); add(P, 'head', -10); legsDown(P, 0.74, h); } },
};
// Standing: the weight goes over to one leg, the other knee gives; now and then a bit of business.
function lifeIdle(c, P, dt, t, still, busy) {
  const L = c.life ||= { next: 2 + (c.seed % 1) * 6, f: null, x: 0, i: Math.floor(c.seed * 7) }, w = c.weight;
  const q = Math.sin(t * 0.31 + c.seed * 5), shift = Math.sign(q) * Math.min(1, Math.abs(q) * 2.4) * still, on = Math.max(0, shift), off = Math.max(0, -shift);
  P[DX] += 0.020 * shift; P[DZ] -= 0.006 * Math.abs(shift);
  add(P, 'hips', 0, 2.6 * shift, 3 * shift); add(P, 'spine', 0, -2.0 * shift); add(P, 'chest', 0, -1.4 * shift, -3 * shift); add(P, 'head', 0, 1.6 * shift);
  add(P, 'thigh_L', -7 * on, -2.6 * shift); add(P, 'shin_L', 13 * on); add(P, 'foot_L', -6 * on); add(P, 'thigh_R', -7 * off, -2.6 * shift); add(P, 'shin_R', 13 * off); add(P, 'foot_R', -6 * off);
  if (busy || still < 0.6) { L.f = null; L.next = Math.max(L.next, 1.5); return; }
  if (!L.f) { if ((L.next -= dt) < 0) { const set_ = FIDGETS[c.name] || ['shrug', 'stretch']; L.f = FIDGET[set_[L.i++ % set_.length]]; L.x = 0; } return; }
  L.x += dt / (L.f.dur * (0.85 + 0.15 * w));
  if (L.x >= 1) { L.f = null; L.next = 6 + ((L.i * 0.618 + c.seed) % 1) * 8; return; }
  L.f.f(P, sstep(0, 0.22, L.x) * (1 - sstep(0.72, 1, L.x)) * still, L.x);
}
// Moving: lean into a start, sit back into a stop, bank into a turn, and land each step with the weight one has.
function lifeMove(c, P, dt, walk, run, ph) {
  const w = c.weight, acc = clamp((c.vF - (c.vSlow ?? c.vF)) * 3.2, -13, 13);
  c.vSlow = (c.vSlow ?? c.vF) + (c.vF - (c.vSlow ?? c.vF)) * Math.min(1, dt * (5.5 / Math.sqrt(w)));
  c.bank = (c.bank || 0) + (clamp(c.yawV * 2.4, -12, 12) * run - (c.bank || 0)) * Math.min(1, dt * 8);
  add(P, 'hips', acc * 0.55, -c.bank * 0.5); add(P, 'chest', acc * 0.45, -c.bank * 0.5); add(P, 'head', -acc * 0.6, c.bank * 0.6);
  if (walk < 0.01) return;
  const land = Math.pow(Math.max(0, -Math.cos(ph * 2 + 0.5)), 3) * walk * w;             // just after each foot comes down
  P[DZ] -= (0.010 + 0.014 * run) * land; add(P, 'chest', 2.4 * land); add(P, 'head', -2.0 * land);
  add(P, 'hips', 0, 2.2 * Math.sin(ph) * walk * w); add(P, 'spine', 0, -2.4 * Math.sin(ph) * walk * w);
  add(P, 'upperarm_L', 0, -3 * run); add(P, 'upperarm_R', 0, 3 * run);
}
// Sliding on ice: f and s are the slide in the body's own frame (forward, to its left), k how much of a slide it is.
function skate(P, t, k, f, s, h) {
  const wob = Math.sin(t * 13) * 5 + Math.sin(t * 7.7) * 4;
  add(P, 'thigh_L', (-20 - 16 * f) * k, -11 * k); add(P, 'thigh_R', (-20 + 10 * f) * k, 11 * k); add(P, 'shin_L', (34 + 4 * f) * k); add(P, 'shin_R', (38 + 6 * f) * k); add(P, 'foot_L', -16 * k); add(P, 'foot_R', -18 * k);
  add(P, 'hips', -11 * f * k, (14 * s + wob * 0.25) * k); add(P, 'spine', 5 * f * k, 5 * s * k); add(P, 'chest', (7 + 5 * f) * k, (-7 * s - wob * 0.4) * k); add(P, 'head', -6 * k, (-9 * s - wob * 0.3) * k);
  add(P, 'upperarm_L', (-14 + wob) * k, (-46 + wob * 1.4) * k); add(P, 'upperarm_R', (-14 - wob) * k, (46 + wob * 1.4) * k); add(P, 'forearm_L', -16 * k); add(P, 'forearm_R', -16 * k);
  P[DZ] -= 0.085 * k * h;
}
// The strike: a last dip back before it goes, a little too far when it lands, then it settles.
function strikeCurve(x, at) {
  const s = sstep(at - 0.08, at + 0.06, x);
  return s - 0.10 * Math.exp(-(((x - at + 0.11) / 0.045) ** 2)) + (x > at + 0.02 ? 0.13 * Math.exp(-(x - at - 0.02) * 13) * Math.sin((x - at - 0.02) * 24 + 0.3) : 0);
}

// ---------------------------------------------------------------- the gear kit (plain weapons), loaded on first use
// Five looks per type, one per item tier: char_gear.glb holds tier 1 (gear_sword), char_gear_2.glb .. _5.glb the others
// (gear_sword_2 ...). A tier's file is fetched when somebody first wears it; until it is here, or if it is missing,
// the tier 1 look (or the class's signature piece) stands in.
const kits = {}, kitFiles = {};                     // tier -> { type: [meshes] }, tier -> 'wait' | 'done'
export const gearTier = it => Math.min(5, Math.max(1, Math.ceil((it?.level || 1) / 5)));
const kitWaiters = new Set();
function loadKit(tier) {
  if (kitFiles[tier]) return;
  kitFiles[tier] = 'wait';
  const done = () => { kitFiles[tier] = 'done'; for (const c of kitWaiters) c.lookSig = null; kitWaiters.clear(); };      // re-dress everyone who was waiting
  new GLTFLoader().load(new URL(`../assets/blockout/char_gear${tier > 1 ? '_' + tier : ''}.glb`, import.meta.url).href, g => {
    g.scene.traverse(m => {
      if (!m.isMesh) return;
      const name = /^gear_/.test(m.parent?.name || '') ? m.parent.name : m.name, id = /^gear_([a-z_]+?)(?:_(\d))?$/.exec(name);
      if (!id) return;
      m.castShadow = true;
      const set = kits[+id[2] || tier] ||= {}; (set[id[1]] ||= []).push(m);
    });
    done();
  }, undefined, done);
}
// The meshes for a weapon type at a tier: { src } to draw now, wait: a better one is on its way.
function kitLook(type, tier) {
  const best = kits[tier]?.[type];
  if (best) return { src: best, own: true, wait: false };
  loadKit(tier);
  if (tier > 1 && !kits[1]) loadKit(1);
  return { src: kits[1]?.[type], own: false, wait: kitFiles[tier] === 'wait' || kitFiles[1] === 'wait' };
}
export const kitState = () => ({ ...kitFiles, waiting: Object.values(kitFiles).includes('wait') });

// ---------------------------------------------------------------- spring bones
// [stiffness, damping, drag (rad per m/s of travel), hang (0..1: stay vertical when the parent leans), pitch limits
// lo / hi (degrees; + swings behind for a hanging thing), roll limit, stands up (1: a balloon), walk bounce, idle sway]
const SPRING = {
  balloon: [12, 1.9, 0.09, 0.9, -64, 64, 50, 1, 0, 5],
  hair: [70, 7, 0.075, 0.6, -14, 60, 34, 0, 5, 0],
  hood: [90, 8, 0.045, 0.3, -6, 34, 16, 0, 4, 0],
  cape: [34, 4.4, 0.034, 0.6, -5, 46, 22, 0, 3, 3],
  pack: [170, 11, 0.012, 0, -8, 8, 6, 0, 3.5, 0],
  links: [46, 4.5, 0.06, 0.7, -40, 40, 30, 0, 7, 0],
  tie: [60, 5, 0.06, 0.85, -60, 3, 30, 0, 4, 0],
  tail: [32, 4.2, 0.07, 0.2, -12, 44, 40, 0, 5, 6],
  cap: [130, 7, 0.018, 0, -9, 9, 9, 1, 5, 0],
  board: [44, 3.6, 0.05, 0.8, -30, 30, 6, 0, 6, 0],
};

// ---------------------------------------------------------------- how tall a model stands
// The top of everything that rides the head (the head itself, hair, a hat or helmet, a mosskin's cap, a hood): the
// highest vertex skinned to those bones in the bind pose, in metres. The greeter's balloon, raised weapons and
// wings do not count. Cached per geometry (every instance of a model shares it).
const HEAD_BONES = /^(head|neck|sp_cap|sp_hood|sp_hair)$/, headTops = new Map();
function headTop(m) {
  const geo = m.geometry, sk = m.skeleton;
  if (!geo || !sk || !geo.attributes.skinIndex) return 0;
  let top = headTops.get(geo.uuid);
  if (top !== undefined) return top;
  const ok = sk.bones.map(b => HEAD_BONES.test(b.name)), pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  top = 0;
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    if (ok[si.getX(i)]) w += sw.getX(i); if (ok[si.getY(i)]) w += sw.getY(i); if (ok[si.getZ(i)]) w += sw.getZ(i); if (ok[si.getW(i)]) w += sw.getW(i);
    if (w > 0.5) { const y = pos.getY(i); if (y > top) top = y; }
  }
  headTops.set(geo.uuid, top);
  return top;
}

// The sole under each foot bone: the toe end and the heel end of what is lowest there in the bind pose, in the foot
// bone's own frame, so a jump can put the feet on the ground to the centimetre whatever boots a race wears.
const soles = new Map();
function soleOf(inst, bone) {
  let mesh = null; inst.traverse(m => { if (m.isSkinnedMesh && m.skeleton.bones.includes(bone) && (!mesh || m.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = m; });
  if (!mesh) return [];
  const key = mesh.geometry.uuid + bone.name; let out = soles.get(key); if (out) return out;
  const pts = []; let low = 1e9;
  inst.traverse(m => {
    const at = m.isSkinnedMesh ? m.skeleton.bones.indexOf(bone) : -1; if (at < 0) return;
    const { position: pos, skinIndex: si, skinWeight: sw } = m.geometry.attributes, inv = m.skeleton.boneInverses[at];
    for (let i = 0; i < pos.count; i++) {
      let w = 0; if (si.getX(i) === at) w += sw.getX(i); if (si.getY(i) === at) w += sw.getY(i); if (si.getZ(i) === at) w += sw.getZ(i); if (si.getW(i) === at) w += sw.getW(i);
      if (w < 0.6) continue;
      _v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); const y = _v.y, z = _v.z; low = Math.min(low, y); pts.push([y, z, _v.applyMatrix4(inv).clone()]);
    }
  });
  let toe = null, heel = null;                                  // (the mesh looks along +z)
  for (const p of pts) if (p[0] < low + 0.02) { if (!toe || p[1] > toe[1]) toe = p; if (!heel || p[1] < heel[1]) heel = p; }
  soles.set(key, out = toe ? [toe[2], heel[2]] : []); return out;
}

// ---------------------------------------------------------------- a look for someone with no gear of their own
// What a hero of that class would be wearing at a tier (0 common .. 4 legendary), as a look ({ slot: { base, rarity } }):
// the class's signature weapons and every armour slot, most at the tier and a few a step below (by the seed) so it
// reads as a real mixed kit. Tier 0 is a starter: weapons and a chest piece only. main.js gives it to the duel bot.
const TIERS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export function classLook(cls, tier = 1, seed = 0) {
  const gear = GEAR[cls];
  if (!gear) return null;
  const look = {}, t = clamp(Math.round(tier), 0, 4);
  let h = (seed >>> 0) || 1;
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9 >>> 0; return (h >>> 8) / 16777216; };
  for (const s of ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet']) {
    if (t === 0 && s !== 'chest') continue;
    look[s] = { base: 'armor', rarity: TIERS[Math.max(0, t - (rnd() < 0.35 ? 1 : 0))] };
  }
  for (const [slot, cfg] of Object.entries(gear)) {
    const type = cfg.sig || cfg.plain;
    if (!type || (slot === 'off_hand' && TWO_HANDED.has(look.main_hand?.base))) continue;
    look[slot] = { base: type, rarity: TIERS[t] };
  }
  return look;
}

// ---------------------------------------------------------------- which race a townsperson is
// Staff, customers and townsfolk come in every race (staff_guard__tuskling.glb ...). In a race's capital or store
// most of them are that race (home; share = how many), anywhere else it is an even mix. Stable for a key (an NPC
// id, a customer number), so the same baker is the same race every visit.
const NPC_RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
export function npcRace(key, home, share = 0.72) {
  const s = String(key);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
  if (home && NPC_RACES.includes(home) && (h & 0xffff) / 65536 < share) return home;
  return NPC_RACES[(h >>> 16) % NPC_RACES.length];
}

// ---------------------------------------------------------------- the controller
const live = new Set();
export const alive = live;      // every character there is (js/simple.js)
let ticking = false, lastTick = 0, sweep = 0, wired = false;
const _vs = new THREE.Vector3(), _qs = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'XYZ'), _s = new THREE.Vector3();
const HOLD_FRAME = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));   // kit mesh (y-up file) -> the fist's hold frame
const LEGEND_HOLD = {
  leg_final_cut: { turn: -90 }, leg_override_key: { turn: -34 },
  leg_tagwell_price_gun: { turn: -90, grip: 'megaphone', attack: 'price' },
  leg_first_morning_chime: { attack: 'ringBell' },
  leg_lost_and_found: { grip: 'lantern' }, leg_ledger_abridged: { tilt: -22 },
};
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.5, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

class Char {
  constructor(g, inst, name, opts) {
    this.owe = 0;
    this.g = g; this.inst = inst; this.name = name;
    this.cls = name.startsWith('hero_') ? name.slice(5) : null;
    this.base = STYLE[name] || DEFAULT_STYLE;
    this.style = this.base; this.dyed = DYED.has(name);
    this.bones = BONES.map(b => inst.getObjectByName(b) || null);
    this.rest = this.bones.map(b => b ? b.quaternion.clone() : null);
    this.hips = this.bones[0];
    this.hipRest = this.hips ? this.hips.position.clone() : new THREE.Vector3();
    this.legLen = this.hipRest.z || 0.88;
    const fa = this.bones[IDX.forearm_R / 3];
    this.h = fa ? Math.abs(fa.position.z) / 0.27 || 1 : 1;                 // the model's build scale (arms are 0.27 m at scale 1)
    this.tall = [0, 1, 2, 3, 4].reduce((a, i) => a + (this.bones[i]?.position.z || 0), 0) + 0.34 * this.h;   // floor to the top of the head
    this.Q = BONES.map(() => new THREE.Quaternion());
    this.P = new Float32Array(SIZE); this.A = new Float32Array(SIZE); this.B = new Float32Array(SIZE);
    this.seed = Math.random() * 100; this.t = this.seed; this.weight = WEIGHT[name] || 1;
    this.phase = Math.random() * 6.28; this.speed = 0; this.walk = 0; this.run = 0;
    this.stf = Strafe.fresh(); this.yaw0 = inst.rotation.y;                // running another way than he faces (js/strafe.js)
    this.last = null; this.lastYaw = null; this.vF = 0; this.vS = 0; this.yawV = 0;
    this.atk = 1; this.atkAlt = 0; this.atkStyle = null; this.atkDur = 0.46; this.lastSwing = 0; this.useAt = -9;
    this.castW = 0; this.castT = 0; this.castStyle = null;
    this.hit = 1; this.hitSide = 1; this.hitAmp = 1; this.lastHp = null; this.deadW = 0; this.deadT = 0; this.deadDir = Math.random() < 0.5 ? -1 : 1;
    this.guardW = 0; this.fightT = -1e9; this.carryW = 0; this.stealthW = 0; this.chopW = 0; this.stunW = 0; this.mezW = 0; this.explicit = 0; this.force = null;
    this.glow = []; this.kitGlow = []; this.parts = {}; this.unis = []; this.kitOn = {}; this.lookSig = null; this.glowSlots = [];
    this.skF = 0; this.skB = 0; this.carried = null; this.em = null; this.emT = 0; this.emW = 0;
    this.sw = null;                                                        // set while it is in the water (js/swim-pose.js)
    this.partVis = {}; this.skillOn = null; this.tops = {}; this.outfit = null; this.undyed = new Map();
    this.lift = 0; this.jump = { n: 0, t: 0, run: 0, v: 0, air: false, down: 0, high: 1, arms: null, fall: 0, fallT: 0 }; this.solePts = {};      // lift: metres off the ground right now
    const hero = !!this.cls;
    const uni = hero ? newUni() : null;
    if (uni) this.unis.push(uni);
    inst.traverse(m => {
      if (!m.isMesh || m.name === 'shadow') return;      // (models.js oneShadow)
      m.frustumCulled = false;
      const mat = m.material;
      if (hero) {                                  // heroes get their own materials: gear style, race skin, stealth fade, glow pulse
        const c = m.material = ownMat(mat, uni);
        if (/skin$/.test(mat.name) && !opts?.raced) c.color.copy(skinOf(opts?.tint));
        else c.color.set('#ffffff');
        if (/^glow/.test(mat.name)) this.glow.push(c);
      } else rim(m.material);
      const pn = m.name.replace(/_\d+$/, '');
      if (/^p_/.test(pn)) (this.parts[pn] ||= []).push(m);
      if (/^p_skill_/.test(pn)) m.visible = false;            // a skill's own prop: shown only while that skill plays
      else { const top = headTop(m), k = /^p_(hat|helm)$/.test(pn) ? pn : 'body'; if (top > (this.tops[k] || 0)) this.tops[k] = top; }
    });
    twoSided(inst, this);
    // extra bones: the skirt pair, springs, wings, the wind-up key
    this.skirtF = inst.getObjectByName('skirt_F') || null; this.skirtB = inst.getObjectByName('skirt_B') || null;
    this.longHem = name === 'customer_disguised';
    this.hemRest = this.skirtB?.position.y;
    this.skK = name === 'hero_mender' || name === 'hero_hexer' ? 0.92 : 0.66;             // a closed robe must go with the knee; an open coat or an apron lags
    this.wings = ['wing_L', 'wing_R'].map(n => inst.getObjectByName(n)).filter(Boolean);
    this.key = inst.getObjectByName('key') || null;
    this.springs = [];
    inst.traverse(b => {
      if (!b.isBone || !/^sp_/.test(b.name)) return;
      const kind = b.name.split('_')[1], k = SPRING[kind] || SPRING.hair, pn = b.parent?.name || '';
      let chain = [];
      for (let p = b.parent; p && p.isBone; p = p.parent) { if (IDX[p.name] != null) chain.unshift(IDX[p.name] / 3); }
      this.springs.push({ b, k, depth: /^sp_/.test(pn) ? 1 : 0, chain: chain.filter(i => i <= 4), x: 0, y: 0, vx: 0, vy: 0, sign: b.name === 'sp_board_b' ? -1 : 1, seed: Math.random() * 9 });
    });
    for (const s of this.springs) if (s.b.name === 'sp_board_b') { s.k = SPRING.board.slice(); s.k[4] = -3; s.k[5] = 30; } else if (s.b.name === 'sp_board_f') { s.k = SPRING.board.slice(); s.k[4] = -30; s.k[5] = 3; }
    // a soft contact shadow under the feet (hidden if the renderer turns real shadow maps on)
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.8 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.035; blob.renderOrder = 2; blob.name = 'char_blob';      // over the paving, which is 1
    blob.onBeforeRender = r => { if (r.shadowMap?.enabled) blob.visible = false; };
    blob.userData.noFlash = true;
    inst.parent.add(blob); this.blob = blob;
    if (hero) this.dress(null);
  }

  // ---- what it wears. equip: { slot: item } (the game's equip map), or null for the full class kit.
  wearLegend(id, slot, boneName, pos, hold) {
    const bone = this.inst.getObjectByName(boneName);
    if (!bone) return false;
    const piece = legendModel(id);
    if (!piece) {
      if (!this.legendRequest) this.legendRequest = loadLegends().then(ok => { if (ok) this.lookSig = null; });
      return false;
    }
    const node = piece.node;
    node.position.fromArray(pos).multiplyScalar(this.h);
    node.scale.setScalar(this.h);
    if (hold) {
      node.quaternion.copy(HOLD_FRAME);
      node.rotateY((hold.turn || 0) * D2R);
      node.rotateX((hold.tilt || 0) * D2R);
    } else {
      node.rotation.x = Math.PI / 2;
      if (slot === 'bag') node.rotateY(Math.PI);
      else node.rotateY(.65);
    }
    bone.add(node);
    this.kitOn[slot] = piece;
    this.legends.push(piece);
    return true;
  }
  dress(equip, bag) {
    const gear = GEAR[this.cls] || {}, uni = this.unis[0];
    const show = (p, on) => { this.partVis[p] = on; for (const m of this.parts[p] || []) m.visible = on; };
    const rar = s => equip ? (equip[s] ? equip[s].rarity || 'common' : 'empty') : 'common';
    if (this.skillOn) this.setSkillProp(null);
    this.stowed = false;
    for (const r of REGIONS) if (r !== 'none' && r !== 'glow') styleSlot(uni, SLOT_REGION[r], rar(r));
    show('p_hat', !(equip && equip.head)); show('p_helm', !!(equip && equip.head)); show('p_shoulders', equip ? !!equip.shoulders || OWN_SHOULDERS.has(this.cls) : true);
    // weapons: the signature part, or a plain one from the kit in the hand / on the hip / on the back
    for (const k of Object.keys(this.kitOn)) { this.kitOn[k].node.parent?.remove(this.kitOn[k].node); delete this.kitOn[k]; }
    this.kitGlow.length = 0;
    this.legends = [];
    // siege armour and jewellery: parts on the bones, in place of the model's own helmet or shoulders (js/siege/art/gear/wear.js)
    for (const w of this.worn || []) w.node.parent?.remove(w.node);
    this.wornFar?.drop(); this.wornFar = null;
    this.worn = [];
    if (equip) for (const slot of WORN) {
      const piece = SIEGE_GEAR[lookId(equip[slot])]; if (!piece?.wear) continue;
      this.worn.push(...wearSiege(this.inst, piece, { h: this.h, slot }));
      if (slot === 'head') { show('p_helm', false); show('p_hat', false); } else if (slot === 'shoulders') { show('p_shoulders', false); if (this.cls === 'shift_lead') for (const m of this.parts.p_shoulders || []) if (/cloth/.test(m.material.name)) m.visible = true; }      // the plates go, the shift lead's cape stays
    }
    this.legends.push(...this.worn);
    const tie = this.inst.getObjectByName('sp_tie'); if (tie) tie.scale.setScalar(equip && SIEGE_GEAR[lookId(equip.chest)]?.wear ? 0.001 : 1);      // the auditor's tie swings through a chest piece
    if (bag) this.wearLegend('leg_bag_holding_on', 'bag', 'chest', [0,.32,-.08]);
    if (equip?.trinket?.legendary === 'leg_pocket_rocks') this.wearLegend('leg_pocket_rocks', 'trinket', 'hips', [.2,-.18,.04]);
    const st = this.style = { ...this.base };
    const main = equip?.main_hand ? equip.main_hand.base : null;
    let needKit = false;
    for (const slot of ['main_hand', 'off_hand', 'ranged', 'instrument']) {
      const cfg = gear[slot], part = PART_OF[slot];
      if (!cfg) { show(part, !equip); continue; }
      const it = equip ? equip[slot] : null, type = it ? it.base : null;
      const hidden = equip && (!it || (slot === 'off_hand' && TWO_HANDED.has(main)));
      const own = hidden ? null : lookId(it);
      if (own && !cfg.hand && SIEGE_GEAR[own]) {      // on the hip or the back, where the plain weapon would hang
        const at = { ...MOUNT[cfg.mount], ...MOUNT[cfg.mount].by?.[type] };
        if (this.wearLegend(own, slot, at.bone, type === 'bow' ? [at.pos[0], at.pos[1], at.pos[2] - .08] : at.pos)) {      // (a bow lower: clear of the hat)
          _e.set(at.rot[0] * D2R, at.rot[1] * D2R, at.rot[2] * D2R, 'XYZ'); this.kitOn[slot].node.quaternion.setFromEuler(_e).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), Math.PI / 2)); show(part, false); continue; }
      }
      if (own && cfg.hand) {
        const siege = SIEGE_GEAR[own], hold = LEGEND_HOLD[own] || siege?.hold || {};
        if (this.wearLegend(own, slot, 'hand_' + cfg.hand, [0,0,-.05], hold)) {
          show(part, false);
          if (hold.grip) st[cfg.hand] = hold.grip;
          else if (siege && type !== cfg.sig && KIT_HOLD[type]) st[cfg.hand] = KIT_HOLD[type];      // a class whose usual weapon this is not
          if (hold.attack || siege && KIT_ATTACK[type]) st.attack = hold.attack || KIT_ATTACK[type];
          if (siege && KIT_CAST[type]) st.cast = KIT_CAST[type];
          continue;
        }
      }
      // the signature piece is a new character's; from tier 2 on the kit's look for that tier takes its place
      const tier = it ? gearTier(it) : 1, better = !hidden && it && tier > 1 && type === cfg.sig ? kitLook(type, tier) : null;
      if (better?.wait) needKit = true;
      const sig = !equip || (!hidden && type === cfg.sig && !better?.own);
      show(part, sig);
      if (cfg.hand && equip && !sig) st[cfg.hand] = hidden ? 'free' : KIT_HOLD[type] || (type === cfg.sig ? this.base[cfg.hand] : 'weapon');
      if (hidden || sig) continue;
      const { src, wait } = better || kitLook(type, tier);
      if (wait) needKit = true;
      if (!src) continue;
      const node = new THREE.Group(), ku = newUni();
      styleSlot(ku, SLOT_REGION.main_hand, it.rarity || 'common');      // the kit is all region "main_hand"
      for (const m of src) { const c = m.clone(); c.material = ownMat(m.material, ku); c.frustumCulled = false; if (/^glow/.test(m.material.name)) this.kitGlow.push(c.material); node.add(c); }
      const mount = cfg.hand ? null : { ...MOUNT[cfg.mount], ...MOUNT[cfg.mount].by?.[type] };
      const bone = this.inst.getObjectByName(cfg.hand ? 'hand_' + cfg.hand : mount.bone);
      if (!bone) continue;
      if (cfg.hand) { node.position.set(0, 0, -0.05 * this.h); node.quaternion.copy(HOLD_FRAME); }
      else { node.position.set(mount.pos[0] * this.h, mount.pos[1] * this.h, mount.pos[2] * this.h); _e.set(mount.rot[0] * D2R, mount.rot[1] * D2R, mount.rot[2] * D2R, 'XYZ'); node.quaternion.setFromEuler(_e).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), Math.PI / 2)); }
      node.scale.setScalar(this.h);
      bone.add(node);
      this.kitOn[slot] = { node, uni: ku, rarity: it.rarity };
      if (cfg.hand) { if (KIT_ATTACK[type]) st.attack = KIT_ATTACK[type]; if (KIT_CAST[type]) st.cast = KIT_CAST[type]; }
    }
    if (needKit) kitWaiters.add(this);
    if (this.g.userData.ghost) this.g.userData.ghost = undefined;      // main.js re-applies the stealth fade to the new materials
    // slots whose trim glows (pulsed in update)
    this.glowSlots = [];
    if (equip) for (const r of REGIONS) { const L = LOOK[rar(r)]; if (r !== 'none' && r !== 'glow' && L && L[4] > 0) this.glowSlots.push([uni.b.value[SLOT_REGION[r]], L[4]]); }
    for (const k of Object.values(this.kitOn)) { const L = LOOK[k.rarity]; if (L && L[4] > 0) this.glowSlots.push([k.uni.b.value[SLOT_REGION.main_hand], L[4]]); }
  }

  // A skill's own prop (sp: an attack or a CAST_PROP entry with .prop / .hide, or null): show its part in the hand
  // and put away the weapon whose place it takes; null puts things back as dress() left them.
  setSkillProp(sp) {
    const set = (cur, on) => {
      for (const m of this.parts['p_skill_' + cur.prop] || []) m.visible = on;
      if (!cur.hide) return;
      for (const m of this.parts[PART_OF[cur.hide]] || []) m.visible = on ? false : !!this.partVis[PART_OF[cur.hide]];
      const k = this.kitOn[cur.hide]; if (k) k.node.visible = !on;
    };
    if (this.skillOn) set(this.skillOn, false);
    this.skillOn = sp && this.parts['p_skill_' + sp.prop] ? sp : null;
    if (this.skillOn) set(this.skillOn, true);
  }

  // The fight said this character used a skill: play that skill's attack now.
  onUse(ability) {
    const s = this.style.attack === 'ringBell' && ability === 'song_free_samples' ? 'ringBell' : ABILITY[ability];
    if (!s || !ATTACKS[s]) return;
    this.startAttack(s); this.useAt = this.t;
  }
  onCast(ability) { this.castStyle = CASTING[ability] || null; }
  startAttack(s) { this.fightT = this.t; const a = ATTACKS[s] || ATTACKS[this.style.attack] || ATTACKS.punch; this.atk = 0; this.atkAlt ^= 1; this.atkStyle = a; this.atkDur = a.dur || 0.46; this.kick(0.5); }
  // A blow landed (not a DoT tick). side: -1 / 1 where it came from, amp: 1 normal, more for a crit.
  flinch(side, amp = 1) { this.fightT = this.t; if (this.hit > 0.4 || amp > this.hitAmp) { this.hit = 0; this.hitSide = side || (Math.random() < 0.5 ? -1 : 1); this.hitAmp = amp; this.kick(0.8 * amp); } }
  /** /wave, /dance ...: false for one this body does not know. */
  emote(name) { if (!Object.hasOwn(EMOTES, name)) return false; this.em = EMOTES[name]; this.emT = 0; this.emOn = true; return true; }
  // empty hands for an emote: what is held is put away and comes back after (dress() shows it all again, update() then sees to it)
  stow(on) {
    this.stowed = on; if (!this.cls) return;
    const gear = GEAR[this.cls] || {};
    for (const [slot, part] of Object.entries(PART_OF)) if (gear[slot]?.hand) {
      for (const m of this.parts[part] || []) m.visible = !on && !!this.partVis[part];
      const k = this.kitOn[slot]; if (k) k.node.visible = !on;
    }
  }
  // give every spring a shove (a swing, a hit)
  kick(a) { for (const s of this.springs) { s.vx += (Math.random() - 0.3) * a * 3 * (s.k[7] ? -1 : 1); s.vy += (Math.random() - 0.5) * a * 3; } }

  // dt seconds. byGame = called from the game's own entity loop (the self-ticker then leaves this one alone).
  update(dt, byGame) {
    if (byGame) { this.explicit = 3; if (!live.has(this)) { this.orphan = 0; live.add(this); startTicking(); } }
    if (!this.hips || dt <= 0) return;
    if (isOut(this.g) && !this.force) { this.owe += dt; if (this.owe < 0.066) return; dt = 0; }      // out of the picture: a few times a second will do (js/cull.js)
    else if (this.simple?.on && dt > 0) { this.owe += dt; if (this.owe < 0.024) return; dt = 0; }      // one of a crowd (js/simple.js): forty times a second
    dt = Math.min(dt + this.owe, 0.1); this.owe = 0;
    const g = this.g, P = this.P, f = this.force;
    const e = g.userData.ent || null;
    this.t += dt;
    const t = this.t;

    const fly = this.parts.p_flyers;      // the greeter's flyers go away with the megaphone (js/fishing-view.js needs both hands)
    if (fly) { const horn = this.parts.p_prop_instrument?.[0], out = this.partVis.p_prop_instrument && horn && !horn.visible; for (const m of fly) m.visible = !out; }
    const own = g.userData.outfit;      // a walker's, given when it is taken out of the pool; else (once it stands where it belongs) by the place
    if (own != null ? own !== this.outfit : DYED.has(this.name) && this.outfit == null && t > this.seed + 0.12) {
      let n = own;
      if (n == null) {
        n = Math.abs(Math.round(g.position.x * 7) * 31 + Math.round(g.position.z * 7) * 17) % OUTFITS;
        const worn = new Set(); for (const o of live) if (o !== this && o.name === this.name && o.g.userData.race === g.userData.race && o.outfit != null) worn.add(o.outfit % CLOTHES.length);
        for (let i = 0; i < CLOTHES.length && worn.has(n % CLOTHES.length); i++) n = (n + 1) % OUTFITS;
      }
      this.outfit = n;
      this.inst.traverse(m => { if (m.isMesh && m.name !== 'shadow') m.material = dyeLot(this.undyed.get(m) || (this.undyed.set(m, m.material), m.material), n); });
    }

    // ---- what it wears (a hero only; the equip map is edited in place, so compare what is in it)
    if (this.cls) {
      const look = f && f.look !== undefined ? f.look : g.userData.look || null;
      let sig = 'kit';
      const bag = !!(g.userData.legendBag || look?.legendBag);
      if (look) { sig = ''; for (const s of REGIONS) { const it = look[s]; sig += it ? it.base + ':' + (it.rarity || '') + ':' + gearTier(it) + (lookId(it) || '') + ';' : ';'; } }
      if (look) for (const s of ['neck', 'ring_1', 'ring_2', 'trinket']) sig += (lookId(look[s]) || '') + ';';
      sig += bag ? '+bag' : '';
      if (sig !== this.lookSig) { this.lookSig = sig; this.dress(look, bag); }
      if (this.glowSlots.length) { const p = 0.75 + 0.25 * Math.sin(t * 3.2); for (const [v, a] of this.glowSlots) v.z = a * p; }
    }
    const st = this.style;

    // ---- running another way than it faces (the hero and other players only): the body turns under it. In a blow or a cast the chest stays where it was
    const sf = this.stf;
    if (g.userData.strafe != null || sf.on) {
      const E = g.userData.ent, still = !!E?.dead || !!g.userData.ride || !!this.riding;
      if (!E?.dead) Strafe.step(sf, dt, still ? 0 : (g.userData.strafe || 0) * (1 - (this.skidW || 0)), this.sw?.on ? 0 : Math.max(this.atk < 1 ? 1 : 0, this.castW, 0.3 * this.guardW));
    }

    // ---- how fast is it really moving (and which way, in its own frame: the springs trail behind)
    g.getWorldPosition(_v); g.getWorldScale(_s);
    const sc = _s.x || 1;
    let sp = 0, vf = 0, vs = 0;
    if (this.last) {
      const dx = (_v.x - this.last.x) / sc, dz = (_v.z - this.last.z) / sc, d = Math.hypot(dx, dz);
      if (d <= 2.5) { sp = d / dt; const ry = g.rotation.y + sf.hips, fx = Math.sin(ry), fz = Math.cos(ry); vf = (dx * fx + dz * fz) / dt; vs = (dx * fz - dz * fx) / dt; }
      this.last.copy(_v);
    } else this.last = _v.clone();
    let yawV = 0;
    if (this.lastYaw != null) { let dy = g.rotation.y + sf.hips - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yawV = dy / dt; }
    this.lastYaw = g.rotation.y + sf.hips;
    if (f && f.speed != null) { sp = f.speed; vf = f.speed; vs = 0; }
    const ride = g.userData.ride || null; if (ride) { sp = vf = vs = 0; this.walk = this.run = 0; }      // in a saddle (js/ui-travel.js): the horse does the walking
    this.speed += (sp - this.speed) * Math.min(1, dt * 12);
    this.vF += (vf - this.vF) * Math.min(1, dt * 10); this.vS += (vs - this.vS) * Math.min(1, dt * 10); this.yawV += (yawV - this.yawV) * Math.min(1, dt * 10);
    const dead = f?.dead ?? (e ? !!e.dead : g.rotation.z > 0.02);
    const sw = Swim.feel(this, dt, f?.swim || g.userData.swim, dead), dry = sw ? 1 - sw.W : 1;      // in the water no foot walks
    const skid = this.skidW = (this.skidW || 0) + ((dead ? 0 : e?.skid || 0) - (this.skidW || 0)) * Math.min(1, dt * 12);     // sliding on ice (js/hazards.js): the feet stop walking
    const walk = this.walk += ((dead ? 0 : sstep(0.25, 1.4, this.speed) * (1 - 0.88 * skid) * (sw?.on ? 0 : 1)) - this.walk) * Math.min(1, dt * 10);
    const run = this.run += ((dead || sw?.on ? 0 : sstep(2.6, 5.6, this.speed)) - this.run) * Math.min(1, dt * 8);
    const back = sf.back;                                     // stepping backward: shorter, quicker steps, and the stride runs the other way
    const stride = (1.25 + 0.27 * Math.min(this.speed, 8)) * (this.legLen / 0.88) * (1 - 0.2 * back);
    this.phase += this.speed * dt / stride * Math.PI * 2 * (1 - 2 * back);
    if (f && f.phase != null) this.phase = f.phase;
    const air = g.userData.air || null;                        // over the edge of a cliff (main.js syncAir): { h, vy, rim }
    this.stand = air ? 0 : g.userData.stand || 0;                       // up on a rock (js/perch.js): metres, part of lift
    const hop = this.hopping(f && f.hop !== undefined ? f.hop : g.userData.hop, dt, dead, air);      // in a jump the stride goes to its next footfall and waits there
    const ph = this.phase;

    // ---- state from the fighter
    const swing = f?.swing ?? (e ? e.swing || 0 : (g.children[0]?.position.y > 0.001 ? 1 : 0));
    if (swing > this.lastSwing + 0.04 && this.atk > 0.45 && t - this.useAt > 0.25) this.startAttack(st.attack);     // a plain swing (a skill started its own in onUse)
    this.lastSwing = swing;
    if (this.atk < 1) this.atk = Math.min(1, this.atk + dt / this.atkDur);
    if (f && f.atk != null) { this.atk = f.atk; this.atkStyle = ATTACKS[f.style || ABILITY[f.ability] || st.attack] || ATTACKS.punch; }
    const casting = f?.cast ?? !!(e && e.casting);
    this.castW += ((casting ? 1 : 0) - this.castW) * Math.min(1, dt * 12);
    if (casting) { this.castT += dt; if (e?.casting?.ab && !this.castStyle) this.castStyle = CASTING[e.casting.ab.id] || null; } else if (this.castW < 0.02) { this.castT = 0; this.castStyle = null; }
    if (e && typeof e.hp === 'number') {      // with no event feed (the viewer), any drop in health is a blow
      if (!wired && this.lastHp != null && e.hp < this.lastHp - 0.5 && !dead) this.flinch(0);
      this.lastHp = e.hp;
    }
    if (this.hit < 1) this.hit = Math.min(1, this.hit + dt / 0.3);
    if (f && f.hit != null) this.hit = f.hit;
    const stun = f?.stun ?? !!(e?.cc?.stun), mez = f?.mez ?? !!(e?.cc?.mez);
    this.stunW += ((stun && !dead ? 1 : 0) - this.stunW) * Math.min(1, dt * 10);
    this.mezW += ((mez && !dead ? 1 : 0) - this.mezW) * Math.min(1, dt * 6);
    const stealth = f?.stealth ?? (e ? !!e.stealthed : !!g.userData.ghost);
    this.stealthW += ((stealth && !dead ? 1 : 0) - this.stealthW) * Math.min(1, dt * 8);
    // on guard: main.js says so for a fighter (userData.guard), and anyone who struck or was struck just now is
    const guard = GUARD[this.name], up = !!guard && !dead && !stealth && !g.userData.eyes && (f?.guard ?? (!!g.userData.guard || t - this.fightT < GUARD_HOLD));
    this.guardW += ((up ? 1 : 0) - this.guardW) * Math.min(1, dt * (up ? 9 : 3.5));
    if (this.guardW < 0.002) this.guardW = 0;
    if (f && f.guard != null) this.guardW = +f.guard;
    if (dead) { this.deadT += dt; this.deadW = 1; } else { this.deadT = 0; this.deadW = Math.max(0, this.deadW - dt * 3); }
    if (f && f.deadT != null) { this.deadT = f.deadT; this.deadW = 1; }

    // ---- base stance: what the hands hold, a class posture
    P.fill(0);
    const hr = HOLD[st.R] || HOLD.free, hl = HOLD[st.L] || HOLD.free;
    arm(P, 'R', hr[0], hr[1], hr[2], hr[3], hr[4]); arm(P, 'L', hl[0], hl[1], hl[2], hl[3], hl[4]);
    const wide = st.wide || 2;
    leg(P, 'L', 0, wide); leg(P, 'R', 0, wide);
    set(P, 'foot_L', 0, 0, -6); set(P, 'foot_R', 0, 0, 6);
    add(P, 'head', -7);                       // chins up: the camera looks down on everyone
    if (st.hunch) { add(P, 'chest', st.hunch); add(P, 'head', -st.hunch * 0.6); }

    // ---- idle: breathing, weight shifts, a wandering look
    const still = (1 - walk) * dry;
    const br = Math.sin(t * 1.7);
    add(P, 'chest', br * 1.6 * still - 1); add(P, 'spine', br * 0.8 * still);
    add(P, 'upperarm_L', 0, -br * 1.2 * still); add(P, 'upperarm_R', 0, br * 1.2 * still);
    P[DZ] += br * 0.004 * still;
    const sway = Math.sin(t * 0.63 + this.seed);
    add(P, 'hips', 0, sway * 1.6 * still, sway * 2 * still); add(P, 'spine', 0, -sway * 1.4 * still);
    P[DX] += sway * 0.012 * still;
    const look = Math.sin(t * 0.37 + this.seed * 3) * Math.sin(t * 0.21 + this.seed);
    add(P, 'head', Math.sin(t * 0.9) * 1.5, 0, look * (st.idle === 'look' ? 38 : 16) * still); add(P, 'neck', 0, 0, look * 6 * still);
    this.idle(P, t, still, e);
    lifeIdle(this, P, f?.speed != null || f?.atk != null ? 0 : dt, f && !f.life ? 0 : t, still * (1 - this.deadW) * (1 - this.guardW), casting || this.atk < 1 || this.carried || g.userData.sv || this.em || hop);
    lifeMove(this, P, dt, walk, run, ph);

    // ---- walk / run
    if (walk > 0.01) {
      const A = (24 + 20 * run) * walk * (1 - 0.1 * back), up = 1 - 1.25 * back, s = Math.sin(ph), c = Math.cos(ph);
      const lift = (x, pw) => Math.pow(Math.max(0, x), pw);
      add(P, 'thigh_L', -A * s - 6 * run * walk); add(P, 'thigh_R', A * s - 6 * run * walk);
      add(P, 'shin_L', (6 + (46 + 34 * run) * lift(c, 1.4)) * walk); add(P, 'shin_R', (6 + (46 + 34 * run) * lift(-c, 1.4)) * walk);
      add(P, 'foot_L', (-10 * s + 14 * lift(c, 2)) * walk); add(P, 'foot_R', (10 * s + 14 * lift(-c, 2)) * walk);
      add(P, 'hips', (3 + 7 * run) * walk * up, 0, 7 * s * walk); add(P, 'spine', (2 + 4 * run) * walk * up, 0, -5 * s * walk);
      add(P, 'chest', (2 + 5 * run) * walk * up, 0, -8 * s * walk); add(P, 'head', -(4 + 8 * run) * walk * up, 0, 6 * s * walk);
      P[DZ] += (-0.02 - 0.02 * run + (0.022 + 0.028 * run) * Math.cos(ph * 2)) * walk;
      P[DX] += 0.012 * s * walk;
      const sw = (26 + 26 * run) * walk * (1 - 0.35 * back);
      add(P, 'upperarm_L', -sw * s * hl[5]); add(P, 'forearm_L', -(10 + 22 * run + 14 * s) * walk * hl[5]);
      add(P, 'upperarm_R', sw * s * hr[5]); add(P, 'forearm_R', -(10 + 22 * run - 14 * s) * walk * hr[5]);
      // held things bounce a touch even when the arm does not swing
      add(P, 'forearm_L', Math.cos(ph * 2) * 2.5 * walk * (1 - hl[5])); add(P, 'forearm_R', Math.cos(ph * 2 + 1) * 2.5 * walk * (1 - hr[5]));
    }

    // ---- skating: knees bent, feet apart, arms out, the weight against the slide
    if (skid > 0.02) skate(P, t, skid, clamp(this.vF / 6, -1, 1), clamp(this.vS / 6, -1, 1), this.legLen / 0.88);

    // ---- a shop customer: both hands under what it picked, a reach while it looks at a shelf (state from shop-view.js)
    const sv = g.userData.sv;
    if (sv || this.carried) {
      this.carryW += ((sv?.carry || this.carried ? 1 : 0) - this.carryW) * Math.min(1, dt * 8);
      if (this.carryW > 0.01) this.pose(P, S => { arm(S, 'R', 30, 0, 30, 70, -10); arm(S, 'L', 30, 0, 30, 70, -10); add(S, 'chest', -3); }, t, this.carryW);
      const reach = (sv?.lean || 0) * (1 - this.carryW);
      if (reach > 0.01) this.pose(P, S => { arm(S, 'R', 62 + Math.sin(t * 2.1) * 8, 6, 14, 30 + Math.sin(t * 3.3) * 10); add(S, 'head', 6, 0, -8); }, t, reach);
    }

    // ---- stealth / a sneaky class posture
    const gw = guard ? this.guardW * (1 - this.stealthW) * (1 - this.carryW) * (1 - skid) : 0, planted = gw * still;
    const cr = Math.max(this.stealthW, (st.crouch || 0) * (1 - 0.5 * run) * (1 - planted), gw * walk * 0.42 * guard?.deep * (1 - 0.35 * run) || 0) * dry;
    if (cr > 0.01) {
      add(P, 'thigh_L', -34 * cr); add(P, 'thigh_R', -34 * cr); add(P, 'shin_L', 62 * cr); add(P, 'shin_R', 62 * cr);
      add(P, 'foot_L', -28 * cr); add(P, 'foot_R', -28 * cr);
      add(P, 'hips', 14 * cr); add(P, 'chest', 14 * cr); add(P, 'head', -22 * cr);
      P[DZ] -= 0.13 * cr * (this.legLen / 0.88);
    }

    // ---- on guard: the split feet only while it stands, the hands and the turned body on the move too
    if (gw > 0.002) {
      const bob = Math.sin(t * 4.6 + this.seed), striking = this.atk < 1 ? sstep(0, 0.14, this.atk) * (1 - sstep(0.62, 1, this.atk)) : 0;
      guardLegs(P, guard.deep * planted * (1 - 0.45 * striking), bob, this.legLen / 0.88);
      const lean = (guard.lean || 1) * gw * (1 - 0.6 * run), turn = (guard.turn || 17) * gw * (1 - 0.75 * walk);
      add(P, 'spine', 6 * lean, 0, -turn * 0.35); add(P, 'chest', (7 + bob * 0.9) * lean, 0, -turn * 0.65);
      add(P, 'neck', -3 * lean, 0, turn * 0.35); add(P, 'head', -8 * lean, 0, turn * 0.6);
      this.pose(P, S => { guard.arms(S); add(S, 'forearm_L', bob * 2.5); add(S, 'forearm_R', bob * -2.5); }, t, gw * (1 - 0.45 * run));
    }

    // ---- an emote (/wave, /sit)
    if (this.em) {
      this.emT += dt;
      if (walk > 0.3 || this.atk < 1 || casting || dead || stun || mez || this.hit < 1 || (!this.em.hold && this.emT > this.em.dur - 0.25)) this.emOn = false;
      this.emW += ((this.emOn ? 1 : 0) - this.emW) * Math.min(1, dt * (walk > 0.3 ? 16 : 9));
      if (this.stowed !== (this.emOn && !!this.em.free)) this.stow(!this.stowed);
      if (!this.emOn && this.emW < 0.02) { this.em = null; this.emW = 0; }
      else { const h = this.legLen / 0.88, f = this.em.f; this.pose(P, (S, tt) => { if (this.stowed) { const q = HOLD.free; arm(S, 'L', ...q); arm(S, 'R', ...q); } f(S, tt, h); }, this.emT, this.emW); }
    }

    // ---- on a horse: astride, the reins in both hands, giving with its back; short legs go out wider
    if (ride || this.riding) {
      if (!!ride !== this.riding) { this.riding = !!ride; this.stow(!!ride); }
      if (ride) this.pose(P, S => {
        const give = (ride.y - ride.rest) * 60, k = clamp(this.legLen / 0.88, 0.5, 1.1), out = 40 + (1 - k) * 34;
        leg(S, 'L', 66 + give, out, 74 + give, -14); leg(S, 'R', 66 + give, out, 74 + give, -14);
        arm(S, 'L', 40 - give, 4, 26, 58, 12); arm(S, 'R', 40 - give, 4, 26, 58, 12);
        add(S, 'hips', ride.pitch * 40); add(S, 'spine', 5 + ride.go * 7 - ride.pitch * 25); add(S, 'chest', 3 + ride.go * 5); add(S, 'head', -4 - ride.go * 8);
      }, t, 1);
    }

    // ---- channelled cast
    let castName = f?.castStyle || CASTING[f?.castAbility] || this.castStyle;
    if (!CASTS[castName]) castName = CASTS[st.cast] ? st.cast : 'hands';
    if (this.castW > 0.01) this.pose(P, CASTS[castName], this.castT, this.castW);

    // ---- attack: base -> wind-up -> strike -> base
    let loose = 0;
    if (this.atk < 1) {
      const a = this.atkStyle || ATTACKS[st.attack] || ATTACKS.punch, x = this.atk, at = a.at || 0.34, hold = a.hold || 0.62;
      const env = sstep(0, 0.14, x) * (1 - sstep(hold, 1, x)), s = strikeCurve(x, at);
      const A = this.A, B = this.B;
      A.set(P); a.wind(A, this.atkAlt, x); B.set(P); a.strike(B, this.atkAlt, x);
      const spin = (1 - s) * A[SPIN] + s * B[SPIN];
      for (let i = 0; i < SPIN; i++) P[i] += env * ((1 - s) * A[i] + s * B[i] - P[i]);
      P[SPIN] = Math.abs(B[SPIN]) >= 359 ? (x < at ? A[SPIN] * sstep(0, at, x) : A[SPIN] + (B[SPIN] - A[SPIN]) * sstep(at, 0.9, x)) : spin * env;
      loose = env * 0.92;
    }
    // ---- felling a tree: the axe in both hands (js/chop-act.js puts them there once the bones are written)
    const chop = dead ? null : f?.chopping ?? e?.chopping ?? g.userData.chopping;
    if (chop) { this.chopAct ||= createChopAct(this); this.chopK = chopFrame(chop.t, chop.hits); }
    this.chopW = clamp(this.chopW + (chop ? dt * 7 : dt * -5), 0, 1);
    if (this.chopW > 0) this.pose(P, S => this.chopAct.body(S, this.chopK, add, guardLegs, DZ, this.legLen / 0.88), t, sstep(0, 1, this.chopW));

    // ---- a skill's own prop: in the hand from the wind-up until the attack lets go of it (or while its cast is held)
    if (this.cls) {
      const a = this.atk < 1 ? this.atkStyle : null;
      const sp = a && a.prop ? (this.atk > 0.03 && this.atk < (a.until || (a.hold || 0.62) + 0.2) ? a : null) : this.castW > 0.3 && !a ? CAST_PROP[castName] || null : null;
      if (sp !== this.skillOn && (sp || this.skillOn)) this.setSkillProp(sp);
    }

    // ---- flinch
    if (this.hit < 1) {
      const k = Math.sin(Math.PI * Math.pow(this.hit, 0.6)) * Math.min(1.6, this.hitAmp);
      add(P, 'chest', -14 * k, 0, 10 * k * this.hitSide); add(P, 'spine', -6 * k); add(P, 'head', -16 * k, 8 * k * this.hitSide);
      add(P, 'upperarm_L', 0, -10 * k); add(P, 'upperarm_R', 0, 10 * k);
      P[DZ] -= 0.03 * k; P[DY] += 0.05 * k;
    }
    // ---- stunned (reeling) / mezzed (asleep on its feet)
    if (this.stunW > 0.01) this.pose(P, (S, tt) => {
      arm(S, 'R', 14, 12, 0, 30); arm(S, 'L', 14, 12, 0, 30);
      add(S, 'chest', 8 + Math.sin(tt * 4) * 6, Math.cos(tt * 4) * 6); set(S, 'head', Math.sin(tt * 5) * 14, Math.cos(tt * 5) * 16, 0);
      S[DX] += Math.sin(tt * 4) * 0.04; S[DY] += Math.cos(tt * 4) * 0.03;
    }, t, this.stunW);
    if (this.mezW > 0.01) this.pose(P, (S, tt) => {
      arm(S, 'R', 6, 6, 0, 12); arm(S, 'L', 6, 6, 0, 12);
      add(S, 'chest', 20 + Math.sin(tt * 1.4) * 3); add(S, 'spine', 8); set(S, 'head', 34 + Math.sin(tt * 1.4) * 4, 8, 0); S[DZ] -= 0.02;
    }, t, this.mezW);

    // ---- a jump goes over all of it: the legs are its own, the arms only as far as a blow or a cast leaves them
    if (hop) this.jumpPose(P, hop, (1 - loose) * (1 - 0.8 * this.castW) * (1 - this.carryW) * (1 - Math.max(this.stunW, this.mezW)));
    if (sw) Swim.body(this, P);
    // ---- death: knees go, then the whole body tips over and settles
    if (this.deadW > 0.001) {
      const T = this.deadT, dir = this.deadDir, H = this.legLen;
      const fall = Math.min(1, T / 0.62), th = (fall * fall * (3 - 2 * fall)) * fall;       // slow start, fast finish
      const bounce = T > 0.62 ? Math.exp(-(T - 0.62) * 9) * Math.sin((T - 0.62) * 22) * 0.06 : 0;
      const ang = (th - bounce) * 88, rad = ang * D2R;
      const buckle = Math.sin(Math.PI * Math.min(1, T / 0.5)) * 34;
      this.pose(P, S => {
        S.fill(0);
        set(S, 'hips', dir * ang, 0, 0);
        S[DY] = -dir * H * Math.sin(rad) * 0.96; S[DZ] = H * (Math.cos(rad) - 1) + 0.15 * (H / 0.88) * Math.sin(rad) - buckle * 0.0016;
        const settle = th;
        if (dir < 0) {         // on its back
          arm(S, 'R', -8 * settle, 20 + 42 * settle, 0, 24, LOCK[st.R] ? -86 * settle : 0); arm(S, 'L', -6 * settle, 20 + 30 * settle, 0, 36, LOCK[st.L] ? -86 * settle : 0);
          set(S, 'head', -12 * settle, 10 * settle, 14 * settle); set(S, 'chest', -4 * settle, 0, 0);
          leg(S, 'L', buckle + 4 * settle, 8 * settle, buckle * 1.4 + 6 * settle); leg(S, 'R', buckle * 0.6 - 2 * settle, 12 * settle, buckle);
        } else {               // on its face
          arm(S, 'R', 150 * settle, 24, 10, 40, LOCK[st.R] ? -86 * settle : 0); arm(S, 'L', 40 * settle, 30, 0, 70, LOCK[st.L] ? -86 * settle : 0);
          set(S, 'head', -24 * settle, 0, 50 * settle); set(S, 'chest', 2 * settle, 0, 8 * settle);
          leg(S, 'L', buckle - 4 * settle, 8, buckle * 1.5 + 8 * settle, 30 * settle); leg(S, 'R', buckle * 0.5, 12, buckle + 26 * settle, 40 * settle);
        }
      }, T, this.deadW);
      if (sw) Swim.dead(this, P);
    }

    // ---- turned to the way it runs: the head looks after where it faces, and in a blow the chest stays square to it
    const tw = sf.on ? (1 - this.deadW) / D2R : 0;
    if (tw) {
      const dryW = sw ? 1 - sw.W : 1;
      add(P, 'spine', 0, 0, sf.chest * 0.42 * tw * dryW); add(P, 'chest', 0, 0, sf.chest * 0.58 * tw * dryW);
      add(P, 'neck', 0, 0, sf.head * 0.35 * tw * dryW); add(P, 'head', 0, 0, sf.head * 0.65 * tw * dryW);
    }

    // ---- write the bones
    const bones = this.bones, rest = this.rest, Q = this.Q;
    for (let i = 0; i < bones.length; i++) {
      const j = i * 3;
      _e.set(P[j] * D2R, P[j + 1] * D2R, P[j + 2] * D2R);
      Q[i].setFromEuler(_e);
    }
    if (P[SPIN]) Q[0].premultiply(_q.setFromAxisAngle(_v2.set(0, 0, 1), P[SPIN] * D2R));     // a whole-body turn (spin attacks)
    if (sf.legs) { _q.setFromAxisAngle(_v2.set(0, 0, 1), sf.legs); Q[IDX.thigh_L / 3].premultiply(_q); Q[IDX.thigh_R / 3].premultiply(_q); }      // the legs stride where he runs, however little the hips turn
    // held things keep their attitude: aim the hand in the character's frame, not the forearm's
    const slack = (1 - loose) * (1 - this.deadW) * (1 - this.carryW) * (1 - 0.55 * this.castW) * (1 - 0.6 * Math.max(this.stunW, this.mezW)) * (this.stowed ? 0 : 1) * (1 - this.chopW);
    for (let k = 0; k < 2; k++) {
      const side = k ? 'R' : 'L', lk = LOCK[st[side]];
      if (!lk || slack < 0.01) continue;
      const s = k ? 1 : -1, ua = IDX['upperarm_' + side] / 3;
      _qp.copy(Q[0]).multiply(Q[1]).multiply(Q[2]).multiply(Q[ua]).multiply(Q[ua + 1]);      // hips .. forearm
      _e.set((lk[0] - 90) * D2R, -lk[1] * s * D2R, -lk[2] * s * D2R, 'ZYX');
      _qt.setFromEuler(_e); _e.order = 'XYZ';
      if (tw) _qt.premultiply(_q.setFromAxisAngle(_v2.set(0, 0, 1), sf.chest));
      Q[ua + 2].slerp(_qp.invert().multiply(_qt), lk[3] * slack);
    }
    if (sw) Swim.arms(this, Q);
    for (let i = 0; i < bones.length; i++) if (bones[i]) bones[i].quaternion.copy(rest[i]).multiply(Q[i]);
    if (sw) Swim.stow(this);
    this.hips.position.set(this.hipRest.x + P[DX], this.hipRest.y + P[DY], this.hipRest.z + P[DZ]);
    if (this.chopW > 0) this.chopAct.hands(this.chopK, sstep(0, 1, this.chopW), buildAxe); else if (this.chopAct) this.chopAct.off();
    this.secondary(dt, P, t, walk, run, ph);
    // the game bobs / tips the whole group for models with no animation: undo that, we animate it ourselves
    const holder = this.inst.parent;
    if (ride) this.lift = (ride.y / sc + 0.07 * this.h - this.hipRest.z) * (holder?.scale.y || 1) * sc;      // the saddle carries him: metres, like a jump
    this.inst.position.y = -(holder?.position.y || 0) / (holder?.scale.y || 1) + this.lift / ((holder?.scale.y || 1) * sc);
    this.inst.rotation.z = -g.rotation.z; this.inst.rotation.y = this.yaw0 + sf.hips;
    if (this.blob) { const lie = sstep(0.2, 0.9, Math.abs(P[DY])); this.blob.position.set(P[DX], 0.035 + this.stand / ((holder?.scale.y || 1) * sc), -P[DY]); const over = Math.max(0, this.lift - this.stand), up = Math.min(1, over); this.rim = (this.rim || 0) + ((air?.rim ? 1 : 0) - (this.rim || 0)) * Math.min(1, dt * 22);      // (half of it would hang over the edge)
       this.blob.scale.set(1 + 0.25 * lie - 0.36 * up, 1 + 0.7 * lie - 0.36 * up, 1); this.blob.material.opacity = ride ? 0 : 0.75 * (1 - 0.6 * this.stealthW) * shade(over) * (1 - this.rim) * (sw ? dry * (1 - Math.min(1, sw.wet * 2)) : 1); }
    const gi = 1 + 0.25 * Math.sin(t * 3) + 1.6 * this.castW + (this.atk < 1 ? 1.2 * (1 - this.atk) : 0);
    for (const m of this.glow) m.emissiveIntensity = gi;
    for (const u of this.unis) u.b.value[GLOW].z = gi;
    for (const m of this.kitGlow) m.emissiveIntensity = gi;
    if (this.legends?.length) {
      const far = !!(this.simple?.on || this.plainGear && this.legends.length > 3);      // one of a crowd (js/simple.js): what it holds and wears is simpler too, and keeps still
      if (this.worn.length && (far || this.wornFar)) {      // the armour as one mesh; the parts stay till that is made
        if (far && !this.wornFar) { const all = this.wornFar = crowdWear(this.inst, this.worn); if (all) for (const w of this.worn) w.node.visible = false; }
        if (far) this.wornFar?.follow(); else { this.wornFar.drop(); this.wornFar = null; for (const w of this.worn) w.node.visible = true; }
      }
      for (const l of this.legends) { if (l.lod && (far || l.isFar)) { l.lod(far); l.isFar = far; } if (!far || l.node.visible && !l.isFar) l.animate(t, walk, this.atk, this.castW); }
    }
    if (this.carried) this.holdCarried();
  }

  // radians the chest is turned from where the group faces (js/strafe.js): 0 but for somebody running another way than he faces
  get twist() { return this.stf.hips + this.stf.chest; }

  // ---- jumping (js/jump.js has the curves). hop: { n, t, high } from main.js, or null. air: off an edge, how high he is and how fast he rises
  hopping(hop, dt, dead, air) {
    const J = this.jump, was = J.air; J.v = 0;
    const w = air && hop?.n && !dead ? falling(air.vy, air.h) : 0; J.fall += (w - J.fall) * Math.min(1, dt * (w > J.fall ? 7 : 16)); if (J.fall < 1e-3) J.fall = 0; J.fallT = J.fall ? J.fallT + dt : 0;
    if (!hop || !hop.n) { this.lift = air ? air.h : this.stand; J.v = air ? air.vy : 0; J.n = 0; J.air = false; return null; }
    if (J.n !== hop.n) {
      const again = J.n && J.t > Jump.DOWN;                       // straight off the last landing: from however low that had him, arms and all
      J.old = again ? J.arms : null; J.from = again ? J.down : 0; J.n = hop.n; J.run = this.walk * (1 - 0.7 * this.stf.back); J.p0 = this.phase; J.p1 = this.stf.back > 0.5 ? -Jump.nextContact(-this.phase) : Jump.nextContact(this.phase); this.kick(0.35);
    }
    J.t = hop.t; J.high = hop.high ?? 1; J.air = Jump.inAir(hop.t);
    J.run += (this.walk * (1 - 0.7 * this.stf.back) - J.run) * Math.min(1, dt * 5);
    if (hop.t < Jump.DOWN) this.phase = Jump.strideAt(hop.t, J.p0, J.p1); else if (was) this.phase = J.p1;
    J.lead = Math.sin(J.p1) > 0 ? 'L' : 'R';
    this.lift = air ? air.h : this.stand + Jump.height(hop.t, J.high); J.v = air ? air.vy : Jump.rising(hop.t, J.high);
    if (was && !J.air && !dead) for (const s of this.springs) s.vx -= 2.2 * (s.k[7] ? -1 : 1);      // what hung in the air drops
    return hop;
  }
  jumpPose(P, hop, free) {
    const J = this.jump, S = Jump.pose(hop.t, J.run, J.from, J.high), size = this.legLen / 0.88, alive = 1 - this.deadW, lead = J.lead, rear = lead === 'L' ? 'R' : 'L';
    const low = this.sole(P), st = this.style;
    // the legs: the jump's own in the air, and on the ground the stance (or the stride) with the knees given
    const lean = Math.min(20, S.down * 105), F = J.fall > 0 ? fallPose(J.fallT + this.seed) : null, fw = J.fall;      // F: a long fall, its own legs and arms
    for (const [side, [fwd, knee, toes]] of [[lead, S.lead], [rear, S.rear]]) {
      const T = IDX['thigh_' + side], K = IDX['shin_' + side], A = IDX['foot_' + side], h = P[IDX.hips];
      P[T] += (-fwd - h * 0.6 - P[T]) * S.legs; P[K] += (knee - P[K]) * S.legs; P[A] += (fwd - knee + toes - P[A]) * S.legs;
      if (F) { const [a, b, c] = side === lead ? F.lead : F.rear; P[T] += (-a - h * 0.6 - P[T]) * fw; P[K] += (b - P[K]) * fw; P[A] += (a - b + c - P[A]) * fw; }
      P[T] -= lean; P[A] += S.toes;
    }
    add(P, 'hips', lean); add(P, 'spine', S.lean * 0.4); add(P, 'chest', S.lean * 0.6 + lean * 0.5); add(P, 'neck', -(S.lean + lean) * 0.4); add(P, 'head', -(S.lean + lean * 1.5) * 0.5);
    if (F) { add(P, 'spine', F.lean * 0.4 * fw, F.sway * fw); add(P, 'chest', F.lean * 0.6 * fw); add(P, 'head', F.lean * fw); }
    // the arms: free ones swing wide, held things go along a little
    const arms = J.arms = { L: lead === 'L' ? S.back : S.fwd, R: lead === 'L' ? S.fwd : S.back }, fade = J.old ? 1 - sstep(0, 0.1, hop.t) : 0;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? -1 : 1, hold = HOLD[st[side]] || HOLD.free, w = free * (0.34 + 0.66 * hold[5]);
      if (fade) arms[side] = arms[side].map((v, i) => v + ((J.old[side]?.[i] ?? v) - v) * fade);
      if (F) arms[side] = arms[side].map((v, i) => v + (F[side][i] - v) * fw);
      const [fwd, out, elbow] = arms[side];
      add(P, 'upperarm_' + side, -fwd * w, out * w * s); add(P, 'forearm_' + side, -elbow * w * (0.4 + 0.6 * hold[5]));
    }
    // the hips: on the ground just so high that the lower sole stays where it was; in the air they fly, and the feet follow
    // (a stride may dip a boot into the grass: not where he comes down)
    const due = low + (Math.max(low, 0) - low) * sstep(Jump.DOWN * 0.4, Jump.DOWN * 0.7, hop.t) * (1 - sstep(Jump.DOWN + 0.1, Jump.END, hop.t));
    // the knees give just as far as lets him down by S.down, however bent the stance has them already
    const up = this.sole(P), give = S.down * size; let a = 0, step = 0;
    for (let i = 0; give > 0.001 && i < 7; i++) {
      const more = a - step; for (const s of ['L', 'R']) { P[IDX['thigh_' + s]] -= more; P[IDX['shin_' + s]] += 2 * more; P[IDX['foot_' + s]] -= more; } step = a;
      const got = this.sole(P) - up; if (i && Math.abs(got - give) < 0.002) break;
      if (!i) { J.lo = 0; J.hi = 62; } else if (got < give) J.lo = a; else J.hi = a;
      a = i ? (J.lo + J.hi) / 2 : Math.min(60, Math.acos(clamp(1 - give / (0.76 * size), 0, 1)) / D2R);
    }
    const drop = due - this.sole(P); J.down = S.down;
    P[DZ] += (drop * S.grip + 0.02 * size * (1 - S.grip)) * alive;
  }
  // how high the lower of the two soles would be with this pose (metres, bone axes)
  sole(P) {
    let low = 1e9;
    for (const side of ['L', 'R']) {
      const foot = this.bones[IDX['foot_' + side] / 3], pts = this.solePts[side] ||= foot ? soleOf(this.inst, foot) : [];
      _qs.identity(); _vs.set(this.hipRest.x + P[DX], this.hipRest.y + P[DY], this.hipRest.z + P[DZ]);
      for (const n of ['hips', 'thigh_' + side, 'shin_' + side, 'foot_' + side]) {
        const j = IDX[n], b = this.bones[j / 3]; if (!b) return 0;
        if (n !== 'hips') _vs.add(_v2.copy(b.position).applyQuaternion(_qs));
        _e.set(P[j] * D2R, P[j + 1] * D2R, P[j + 2] * D2R); _qs.multiply(this.rest[j / 3]).multiply(_q.setFromEuler(_e));
      }
      for (const p of pts) low = Math.min(low, _vs.z + _v2.copy(p).applyQuaternion(_qs).z);
    }
    return low < 1e8 ? low : 0;
  }

  // ---- everything that is not the skeleton proper: the skirt pair, spring bones, wings, the wind-up key
  secondary(dt, P, t, walk, run, ph) {
    const alive = 1 - this.deadW;
    // skirt: the front panel stays ahead of whichever knee / shin is furthest forward, the back panel behind the
    // rearmost heel; both trail a little at a run and hang straight when the hips tip
    if (this.skirtF) {
      let F = 0, B = 0, rear = 0;
      for (const n of ['L', 'R']) {
        const a = -P[IDX['thigh_' + n]], kb = P[IDX['shin_' + n]];
        const ar = a * D2R, sr = (a - kb) * D2R;
        const ky = 0.39 * Math.sin(ar), kz = 0.39 * Math.cos(ar), ay = ky + 0.34 * Math.sin(sr), az = kz + 0.34 * Math.cos(sr);
        const ank = Math.atan2(ay, Math.max(0.05, az)) / D2R;
        // A bent knee can put the heel well behind the thigh. Follow the
        // whole ankle angle immediately on the backswing, then ease back.
        rear = Math.max(rear, -a, -ank);
        F = Math.max(F, a, ank * 0.55); B = Math.min(B, a, ank * 0.5);
      }
      // (the cloth gives way: it follows about two thirds of the leg, so a long stride shows a boot rather than a bell)
      const hang = P[IDX.hips] * 0.7, k = Math.min(1, dt * 16), drag = clamp(this.vF * 1.5, -5, 8) * alive, puff = clamp(-this.jump.v * 2.6, -4, 13) * alive;      // (a skirt fills as he comes down)
      this.skF += (clamp(F * this.skK - hang - drag * 0.4 + puff + Math.sin(t * 9.1) * 1.2 * run, -9, this.skK > 0.7 ? 46 : 30) * alive - this.skF) * k;
      this.skB += (clamp(B * 0.6 - hang - drag - puff - Math.sin(t * 8.3) * 1.6 * run, -27, 9) * alive - this.skB) * k;
      if (this.longHem) {
        this.skF = Math.max(this.skF, Math.min(82, F * 1.04));
        this.skB = Math.min(this.skB, -clamp(rear * 1.06, 0, 78) * alive);
        // Clear the outer corners of both boots as the feet spread. Widen only
        // the rear panel; the waistband and the front stay at their rest width.
        const stride = clamp(-this.skB / 32, 0, 1) * alive;
        this.skirtB.scale.x = 1 + .35 * stride;
        this.skirtB.position.y = this.hemRest + this.h * .055 * stride;
      }
      const roll = this.longHem ? 0 : -P[IDX.hips + 1] * 0.6 * D2R;
      _e.set(-this.skF * D2R, roll, 0); this.skirtF.quaternion.setFromEuler(_e);
      _e.set(-this.skB * D2R, roll, 0); this.skirtB.quaternion.setFromEuler(_e);
    }
    // springs
    if (this.springs.length) {
      const h = Math.min(dt, 0.034), n = dt > 0.034 ? 2 : 1;
      const bounce = Math.cos(ph * 2) * walk, vF = this.vF + clamp(-this.jump.v * 1.1, -3, 6);      // coming down, hair and capes stream up behind as they do at a run
      for (const s of this.springs) {
        const k = s.k;
        let tiltX = 0, tiltY = 0;
        for (const i of s.chain) { tiltX += P[i * 3]; tiltY += P[i * 3 + 1]; }
        const up = k[7] ? -1 : 1, dr = k[2] * (1 + 0.35 * s.depth);
        const tx = clamp((-k[3] * tiltX * D2R * (s.depth ? 0.25 : 1) + up * dr * vF) * alive + (k[8] * bounce + k[9] * Math.sin(t * 1.3 + s.seed)) * D2R, k[4] * D2R, k[5] * D2R);
        const ty = clamp((-k[3] * tiltY * D2R * (s.depth ? 0.25 : 1) + up * dr * this.vS - up * this.yawV * 0.05) * alive + k[9] * Math.sin(t * 0.9 + s.seed * 2) * D2R, -k[6] * D2R, k[6] * D2R);
        for (let i = 0; i < n; i++) {
          s.vx += (k[0] * (tx - s.x) - k[1] * s.vx) * h; s.x += s.vx * h;
          s.vy += (k[0] * (ty - s.y) - k[1] * s.vy) * h; s.y += s.vy * h;
        }
        if (s.x < k[4] * D2R) { s.x = k[4] * D2R; if (s.vx < 0) s.vx *= -0.3; } else if (s.x > k[5] * D2R) { s.x = k[5] * D2R; if (s.vx > 0) s.vx *= -0.3; }
        s.y = clamp(s.y, -k[6] * D2R * 1.2, k[6] * D2R * 1.2);
        _e.set(s.x, s.y, 0); s.b.quaternion.setFromEuler(_e);
      }
    }
    // glimmerfae wings: a slow fan at rest, a blur when it moves or acts
    if (this.wings.length) {
      const act = Math.max(walk, this.castW, this.atk < 1 || this.lift > this.stand ? 1 : 0) * alive;
      const a = (Math.sin(t * 2.6) * 9 * (1 - act) + Math.sin(t * 34) * 20 * act + 8 - 30 * this.deadW) * D2R;
      for (const w of this.wings) { _e.set(0.1 * act, 0, w.name === 'wing_L' ? a : -a); w.quaternion.setFromEuler(_e); }
    }
    // brassborn key: it turns a tick at a time (faster when it works)
    if (this.key) {
      const k = t * (1.4 + 2.4 * Math.max(walk, this.castW, this.atk < 1 ? 1 : 0)) * alive + this.seed, fl = Math.floor(k);
      _e.set(0, (fl + sstep(0, 0.4, k - fl)) * Math.PI / 4, 0); this.key.quaternion.setFromEuler(_e);
    }
  }

  // blend a full pose function over P with weight w
  pose(P, fn, t, w) {
    const A = this.A; A.set(P); fn(A, t);
    for (let i = 0; i < SIZE; i++) P[i] += w * (A[i] - P[i]);
  }

  // little bits of business so a standing crowd is not a row of statues
  idle(P, t, still, e) {
    const st = this.style;
    if (still < 0.05 || (e && (e.swing > 0 || e.casting))) return;
    switch (st.idle) {
      case 'mop': { const m = Math.sin(t * 2.4); add(P, 'upperarm_R', -m * 12 * still, 0, 0); add(P, 'forearm_R', m * 8 * still); add(P, 'chest', 6 * still, 0, m * 7 * still); add(P, 'upperarm_L', -10 * still - m * 6 * still, 0, 0); add(P, 'forearm_L', -50 * still); add(P, 'head', 3 * still); break; }
      case 'ring': { const k = sstep(0, 0.2, (t % 3.4) / 3.4) * (1 - sstep(0.5, 0.62, (t % 3.4) / 3.4)) * still; add(P, 'upperarm_R', -30 * k, 14 * k, 0); add(P, 'forearm_R', Math.sin(t * 19) * 16 * k - 20 * k); add(P, 'hand_R', Math.sin(t * 19 + 1) * 24 * k); add(P, 'upperarm_L', -120 * k, -24 * k, 0); add(P, 'forearm_L', -20 * k + Math.sin(t * 9) * 16 * k); add(P, 'chest', -4 * k); break; }
      case 'scan': { const k = Math.pow(Math.max(0, Math.sin(t * 1.3)), 6) * still; add(P, 'upperarm_R', -34 * k, 0, 14 * k); add(P, 'forearm_R', 30 * k); add(P, 'chest', 5 * k, 0, 8 * k); add(P, 'head', 8 * k); break; }
      case 'lurk': { add(P, 'forearm_L', Math.sin(t * 2.2) * 14 * still, 0, Math.cos(t * 1.7) * 18 * still); add(P, 'hand_L', Math.sin(t * 3.1) * 30 * still, 0, Math.cos(t * 2.6) * 30 * still); add(P, 'head', 0, Math.sin(t * 5.3) * 2, Math.sign(Math.sin(t * 0.8)) * 10 * still); break; }
      default: break;
    }
    if (st.R === 'carry') { add(P, 'chest', -5 * still); add(P, 'hips', -2 * still); }
  }

  // ---- hands
  // A node in the fist (the hold frame: its +Y is up the held thing's length when the forearm is level, +Z forward).
  // Anything added to it rides the hand. Made once per side.
  grip(side = 'R') {
    const key = 'grip' + side;
    if (this[key]) return this[key];
    const bone = this.bones[IDX['hand_' + side] / 3];
    if (!bone) return null;
    const n = new THREE.Group(); n.name = 'grip_' + side;
    n.position.set(0, 0, -0.05 * this.h); n.quaternion.copy(HOLD_FRAME); n.scale.setScalar(this.h);
    bone.add(n);
    return this[key] = n;
  }
  // Carry an object in both hands (null to put it down): it sits between the palms, upright, and follows the walk.
  carry(obj, lift = 0.05) {
    if (this.carried && this.carried !== obj) this.carried.parent?.remove(this.carried);
    this.carried = obj || null; this.carryLift = lift;
    if (obj) { this.inst.parent.add(obj); this.holdCarried(); }
  }
  holdCarried() {
    const o = this.carried, holder = this.inst.parent, L = this.bones[IDX.hand_L / 3], R = this.bones[IDX.hand_R / 3];
    if (!o || !holder || !L || !R) return;
    L.updateWorldMatrix(true, false); R.updateWorldMatrix(true, false);
    _v.setFromMatrixPosition(L.matrixWorld); _v2.setFromMatrixPosition(R.matrixWorld);
    _v.add(_v2).multiplyScalar(0.5);
    holder.worldToLocal(_v);
    const a = this.stf.on || this.held ? this.twist : 0; this.held = a !== 0;                 // in front of the chest, whichever way that is turned
    o.position.set(_v.x + Math.sin(a) * 0.07 * this.h, _v.y + this.carryLift * this.h, _v.z + Math.cos(a) * 0.07 * this.h);
    if (this.held || o.userData.turned) { o.rotation.y = (o.userData.turn0 ??= o.rotation.y) + a; o.userData.turned = this.held; }
  }
  // Floor to the top of the head as it stands (its hat or helmet included), in metres at the group's scale: measured
  // from the model, so a glimmerfae's name sits lower than a tuskling's.
  height() {
    const t = this.tops, hat = this.parts.p_hat?.[0]?.visible ? t.p_hat || 0 : 0, helm = this.parts.p_helm?.[0]?.visible ? t.p_helm || 0 : 0;
    const top = Math.max(t.body || 0, Math.min(Math.max(hat, helm), (t.body || 0) + 0.12 * this.h)) || this.tall;      // a feather, a crest or a tall hat counts for 12 cm at most
    return top * (this.inst.parent?.scale.y || 1) * (this.g.scale.y || 1);
  }
}

function startTicking() { if (!ticking && typeof requestAnimationFrame === 'function') { ticking = true; lastTick = performance.now(); requestAnimationFrame(tick); } }
function attached(o) { while (o.parent) o = o.parent; return !!o.isScene; }
function tick(now) {
  if (!live.size) { ticking = false; return; }
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - lastTick) / 1000); lastTick = now;
  const check = ++sweep % 90 === 0;
  for (const c of live) {
    if (check && !attached(c.g)) { if (++c.orphan > 20) live.delete(c); continue; } else if (check) c.orphan = 0;      // gone for ~30 s: let it go
    if (c.orphan) continue;
    if (c.explicit > 0) { c.explicit--; continue; }      // the game is driving this one
    c.update(dt, false);
  }
}

// Called by models.js once a character model is in its group. opts: { tint } (a hearthfolk hero's skin colour),
// { raced: true } when the model is a race variant with its skin painted in.
export function attachChar(g, inst, name, opts) {
  const c = new Char(g, inst, name, opts);
  c.orphan = 0;
  g.userData.char = c;
  g.userData.update = dt => c.update(dt, true);
  c.update(1 / 60, false);
  live.add(c);
  startTicking();
  return c;
}

// ---------------------------------------------------------------- the fight's events (main.js, once a frame)
// fx: the game's event list (G.fx: { type, id, src, ability, amount, crit, direct, t }), objOf(entityId) -> its group.
// 'use' plays that skill's attack on the user, 'cast' picks how its cast is channelled, a direct 'dmg' makes the
// target flinch away from the attacker. DoT ticks and burning ground (direct === false) do not.
let seenT = -1;
export function events(fx, objOf) {
  wired = true;
  if (!fx || !fx.length) return;
  const lastT = fx[fx.length - 1].t;
  if (lastT < seenT - 0.5) seenT = -1;                      // a new game: its clock started again
  let i = fx.length;
  while (i > 0 && fx[i - 1].t > seenT) i--;
  for (; i < fx.length; i++) {
    const ev = fx[i];
    if (ev.type === 'use') objOf(ev.id)?.userData.char?.onUse(ev.look || ev.ability);
    else if (ev.type === 'cast') objOf(ev.id)?.userData.char?.onCast(ev.ability);
    else if (ev.type === 'dmg' && ev.direct !== false && ev.amount > 0) {
      const o = objOf(ev.id), c = o?.userData.char;
      if (!c) continue;
      let side = 0;
      const s = ev.src != null && ev.src !== ev.id ? objOf(ev.src) : null;
      if (s) { const ry = o.rotation.y, dx = s.position.x - o.position.x, dz = s.position.z - o.position.z; side = dx * Math.cos(ry) - dz * Math.sin(ry) > 0 ? -1 : 1; }
      c.flinch(side, ev.crit ? 1.5 : 1);
    }
  }
  seenT = Math.max(seenT, lastT);
}

// A node in a character's fist, to hang things on (null until its model has loaded). side: 'R' | 'L'.
export function handAttach(g, side = 'R') { return g?.userData.char?.grip(side) || null; }
// Put an object in a character's two hands (or null to take it away). False if the character is not rigged (yet).
export function carry(g, obj, lift) { const c = g?.userData.char; if (!c) return false; c.carry(obj, lift); return true; }
